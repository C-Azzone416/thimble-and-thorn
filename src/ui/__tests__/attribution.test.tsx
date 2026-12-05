import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { botRun } from '../../game/bot';
import { endTurn } from '../../game/fight';
import { newRun } from '../../game/run';
import type { FightState, TurnEvent } from '../../game/types';
import { FightScreen, nudgeVector, NUDGE_PX, playbackClasses } from '../FightScreen';
import {
  attribution, BLOW_STEP_MS, LEGACY_STEP_MS, playbackDuration, playbackFrame, playbackNumber, QUIET_STEP_MS,
  startPlayback, stepDelay, turnSummary,
} from '../playback';
import { busyTurnRun } from './busyTurn';

const noop = () => {};
const ATTACKS = new Set<TurnEvent['kind']>(['strike', 'prickly', 'guard']);

/** Every board token's uid and class list, from server-rendered markup. */
function tokenClasses(html: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [, uid, cls] of html.matchAll(/<(?:button|div)[^>]*?data-uid="([^"]+)"[^>]*?class="([^"]*)"/g)) out.set(uid, cls.split(/\s+/));
  for (const [, cls, uid] of html.matchAll(/<div class="(den[^"]*)" data-uid="([^"]+)"/g)) out.set(uid, cls.split(/\s+/));
  return out;
}

function withClass(classes: Map<string, string[]>, name: string): string[] {
  return [...classes].filter(([, cls]) => cls.includes(name)).map(([uid]) => uid).sort();
}

/** End turns from bot-played seeded runs with the most events, plus the hand-built busy turn. */
function busyTurns(): { label: string; before: FightState; after: FightState }[] {
  const turns: { label: string; before: FightState; after: FightState }[] = [];
  for (const seed of [3, 21, 77]) {
    const seen: { before: FightState; after: FightState }[] = [];
    botRun(newRun(seed), 2000, (before, after) => seen.push({ before, after }));
    seen.sort((a, b) => (b.after.lastTurnEvents?.length ?? 0) - (a.after.lastTurnEvents?.length ?? 0));
    seen.slice(0, 2).forEach((turn, i) => turns.push({ label: `seed ${seed} #${i}`, ...turn }));
  }
  const busy = busyTurnRun().fight!;
  turns.push({ label: 'busy fixture', before: busy, after: endTurn(busy) });
  return turns;
}

describe('combat attribution', () => {
  const turns = busyTurns();

  it('the busy fixture covers every kind of blow and effect', () => {
    const { after } = turns[turns.length - 1];
    const events = after.lastTurnEvents!;
    const kinds = new Set(events.map(e => e.kind));
    for (const kind of ['strike', 'prickly', 'guard', 'knockout', 'drivenOff', 'snatch', 'hoard', 'growth', 'summon', 'turn'] as const) expect(kinds, kind).toContain(kind);
    expect(events.some(e => e.kind === 'strike' && e.target === 'burdock')).toBe(true);
    // Pierce: one attacker, two targets back to back. Volley: Tansy shoots past the front magpie.
    const fennick = events.filter(e => e.kind === 'strike' && e.source === 'ally-fennick').map(e => e.target);
    expect(fennick).toEqual(['foe-rat-1', 'foe-rat-2']);
    expect(events.find(e => e.kind === 'strike' && e.source === 'ally-tansy')?.target).toBe('foe-bindweed');
  });

  it.each(turns.map(t => [t.label, t] as const))('%s: each step names exactly the engine source and target', (_label, { before, after }) => {
    const events = after.lastTurnEvents!;
    expect(events.length).toBeGreaterThan(3);
    for (const event of events) {
      const attr = attribution(event);
      if (ATTACKS.has(event.kind)) {
        expect([attr.source, attr.target]).toEqual([event.source, event.target]);
      } else {
        // Never an invented attacker for growth, summon, snatch, snare, hoard, advance, emerge, KO.
        expect(attr.source).toBeNull();
        expect(attr.target).toBe(event.target);
      }
      expect(attr.motion).toBe(event.kind === 'strike');
    }
    // And the board shows the same: attacker outline only on the engine source, target outline
    // only on the engine target, the nudge only on strikes.
    const playback = startPlayback(before, after, false)!;
    events.forEach((event, i) => {
      const frame = playbackFrame({ ...playback, index: i + 1 });
      const classes = tokenClasses(renderToString(<FightScreen fight={frame} event={event} locked onAction={noop} />));
      const attacker = withClass(classes, 'playback-attacker');
      const target = withClass(classes, 'playback-target');
      const nudge = withClass(classes, 'playback-nudge');
      if (ATTACKS.has(event.kind)) {
        expect(attacker, event.text).toEqual(event.source && classes.has(event.source) ? [event.source] : []);
        expect(target, event.text).toEqual([event.target!]);
      } else {
        expect(attacker, event.text).toEqual([]);
        expect(target, event.text).toEqual([]);
      }
      expect(nudge, event.text).toEqual(event.kind === 'strike' && classes.has(event.source!) ? [event.source] : []);
    });
  });

  it.each(turns.map(t => [t.label, t] as const))('%s: presentation never changes the engine result', (_label, { before }) => {
    const snapshot = structuredClone(before);
    const plain = endTurn(structuredClone(before));
    const after = endTurn(before);
    for (const reduced of [false, true]) {
      const playback = startPlayback(before, after, reduced)!;
      for (let index = 0; index <= after.lastTurnEvents!.length; index++) {
        const step = { ...playback, index };
        const event = after.lastTurnEvents![index - 1];
        renderToString(<FightScreen fight={playbackFrame(step)} event={event} locked reducedMotion={reduced} summary={turnSummary(before, after).map(l => l.text)} onAction={noop} />);
        stepDelay(step);
        playbackNumber(event);
      }
      playbackDuration(playback);
    }
    expect(before).toEqual(snapshot);
    expect(after).toEqual(plain);
    expect(endTurn(before)).toEqual(plain);
  });

  it.each(turns.map(t => [t.label, t] as const))('%s: playback takes no longer than develop + 15%%', (_label, { before, after }) => {
    const playback = startPlayback(before, after, false)!;
    const develop = ((after.lastTurnEvents?.length ?? 0) + 1) * LEGACY_STEP_MS;
    expect(playbackDuration(playback)).toBeLessThanOrEqual(develop * 1.15);
  });

  it('times blows long enough to read and everything else briskly', () => {
    const { before, after } = turns[turns.length - 1];
    const playback = startPlayback(before, after, false)!;
    expect(stepDelay(playback)).toBe(QUIET_STEP_MS);
    after.lastTurnEvents!.forEach((event, i) => {
      expect(stepDelay({ ...playback, index: i + 1 })).toBe(event.kind === 'strike' || event.kind === 'prickly' ? BLOW_STEP_MS : QUIET_STEP_MS);
    });
  });

  it('labels guards, knock-outs and Prickly return damage', () => {
    const { before, after } = turns[turns.length - 1];
    const playback = startPlayback(before, after, false)!;
    const events = after.lastTurnEvents!;
    const html = (kind: TurnEvent['kind']) => {
      const i = events.findIndex(e => e.kind === kind);
      return renderToString(<FightScreen fight={playbackFrame({ ...playback, index: i + 1 })} event={events[i]} locked onAction={noop} />);
    };
    expect(html('guard')).toContain('playback-guarded">Guarded');
    expect(html('knockout')).toContain('playback-ko">Knocked out');
    expect(html('drivenOff')).toContain('playback-ko">Driven off');
    const prickly = html('prickly');
    expect(prickly).toContain('is-return');
    expect(prickly).toContain('playback-number is-damage">−1');
    // Damage on Burdock: outline on the den, number over the den portrait, no shake.
    const i = events.findIndex(e => e.kind === 'strike' && e.target === 'burdock');
    const den = renderToString(<FightScreen fight={playbackFrame({ ...playback, index: i + 1 })} event={events[i]} locked onAction={noop} />);
    expect(tokenClasses(den).get('burdock')).toContain('playback-target');
    expect(den).not.toContain('playback-hit');
    expect(den).toMatch(/playback-number den-cue is-damage">−2/);
  });

  it('summarises the turn for reduced motion', () => {
    const { before, after } = turns[turns.length - 1];
    const lines = turnSummary(before, after).map(l => l.text);
    expect(lines.filter(l => l === 'Fennick → Barn rat 2')).toHaveLength(2);
    expect(lines).toEqual(expect.arrayContaining([
      'Fennick → Barn rat 2', 'Tansy → Bindweed 3', 'Barn rat → Burdock 2', 'Bindweed → Burdock 2', 'Fennick knocked out',
      'Glint → Hob: guarded', 'Hob pricks Glint 1', 'Barn rat driven off', 'Tansy knocked out',
    ]));
    const html = renderToString(<FightScreen fight={after} locked={false} summary={lines} onAction={noop} />);
    expect(html).toContain('<b>This turn:</b>');
    expect(html).toContain('Barn rat → Burdock 2');
  });

  it('nudges at most a few px toward the target, and not at all on the spot', () => {
    const box = (left: number, top: number) => ({ left, top, width: 100, height: 80 }) as DOMRect;
    expect(nudgeVector(box(0, 0), box(300, 0))).toEqual([NUDGE_PX, 0]);
    expect(nudgeVector(box(300, 0), box(0, 0))).toEqual([-NUDGE_PX, 0]);
    const [x, y] = nudgeVector(box(400, 400), box(500, 0));
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(NUDGE_PX + 0.1);
    expect(y).toBeLessThan(0);
    expect(nudgeVector(box(0, 0), box(0, 0))).toEqual([0, 0]);
    expect(playbackClasses(attribution({ kind: 'growth', source: 'f', target: 'f', text: '' }), 'f', true)).toBe('');
    expect(playbackClasses(attribution({ kind: 'strike', source: 'a', target: 'f', text: '' }), 'a', false)).toBe(' playback-attacker');
  });
});
