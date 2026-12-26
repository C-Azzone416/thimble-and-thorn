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
const ATTACKS = new Set<TurnEvent['kind']>(['strike', 'prickly', 'guard', 'spores']);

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

  it('summarises the whole busy turn in event order, one wording throughout', () => {
    const { before, after } = turns[turns.length - 1];
    const lines = turnSummary(before, after).map(l => l.text);
    expect(lines).toEqual([
      'Tansy → Bindweed 3', 'Fennick → Barn rat 2', 'Fennick → Barn rat 2', 'Barn rat driven off', 'Barn rat steps up',
      'Hob → Glint 3', 'Magpie → Tansy 3', 'Tansy knocked out', 'Bindweed → Burdock 2', 'Barn rat → Fennick 3',
      'Fennick knocked out', 'Glint → Hob (guarded)', 'Hob → Glint 1 (prickles)', 'Glint snatches Thimble Helm from Hob',
      'Glint grows bolder', 'Magpie → Hob 3', 'Hob → Magpie 1 (prickles)', 'Barn rat → Burdock 2', 'Bindweed grows',
      'Glint calls a magpie',
    ]);
    const html = renderToString(<FightScreen fight={after} locked={false} summary={lines} onAction={noop} />);
    expect(html).toContain('<b>This turn:</b>');
    expect(html).toContain('Glint snatches Thimble Helm from Hob');
  });

  it.each(turns.map(t => [t.label, t] as const))('%s: every event but the turn marker has a summary line, in order', (_label, { before, after }) => {
    const events = after.lastTurnEvents!;
    const lines = turnSummary(before, after);
    expect(lines.map(l => l.index)).toEqual(events.flatMap((e, i) => e.kind === 'turn' ? [] : [i]));
    for (const line of lines) expect(line.text).not.toMatch(/Someone|undefined/);
  });

  it('words every event kind, with no attacker named for effects', () => {
    const fight = busyTurnRun().fight!;
    fight.allies[0].burrowed = { uid: 'ally-delve', card: { uid: 'c-delve', defId: 'delve', upgraded: false } };
    const kinds: [TurnEvent, string][] = [
      [{ kind: 'strike', source: 'ally-tansy', target: 'foe-magpie', shown: 3, amount: -3, text: '' }, 'Tansy → Magpie 3'],
      [{ kind: 'strike', source: 'foe-magpie', target: 'burdock', shown: 3, amount: -3, text: '' }, 'Magpie → Burdock 3'],
      [{ kind: 'prickly', source: 'ally-hob', target: 'foe-glint', amount: -1, text: '' }, 'Hob → Glint 1 (prickles)'],
      [{ kind: 'guard', source: 'foe-glint', target: 'ally-hob', text: '' }, 'Glint → Hob (guarded)'],
      [{ kind: 'knockout', source: null, target: 'ally-tansy', text: '' }, 'Tansy knocked out'],
      [{ kind: 'drivenOff', source: 'foe-magpie', target: 'foe-magpie', text: '' }, 'Magpie driven off'],
      [{ kind: 'fall', source: 'foe-magpie', target: 'burdock', amount: 1, text: '' }, 'Burdock falls'],
      [{ kind: 'snatch', source: 'foe-glint', target: 'ally-hob', amount: -3, text: 'Glint snatches the Thimble Helm.' }, 'Glint snatches Thimble Helm from Hob'],
      [{ kind: 'growth', source: 'foe-bindweed', target: 'foe-bindweed', amount: 1, shown: 1, text: '' }, 'Bindweed grows'],
      [{ kind: 'summon', source: 'foe-glint', target: 'f99', amount: 4, text: '' }, 'Glint calls a magpie'],
      [{ kind: 'hoard', source: 'foe-glint', target: 'foe-glint', text: '' }, 'Glint grows bolder'],
      [{ kind: 'snare', source: 'foe-rat-3', target: 'foe-rat-3', text: '' }, 'Barn rat struggles in the snare'],
      [{ kind: 'emerge', source: 'ally-tansy', target: 'ally-delve', amount: 5, text: '' }, 'Delve digs out'],
      [{ kind: 'advance', source: 'foe-rat-2', target: 'foe-rat-2', text: '' }, 'Barn rat steps up'],
      [{ kind: 'clear', source: null, target: null, text: '' }, 'The way is clear'],
    ];
    const after = { ...fight, lastTurnEvents: [...kinds.map(([e]) => e), { kind: 'turn' as const, source: null, target: null, text: 'Turn 2.' }] };
    expect(turnSummary(fight, after).map(l => l.text)).toEqual(kinds.map(([, text]) => text));
    for (const [event] of kinds) {
      const attr = attribution(event);
      if (!ATTACKS.has(event.kind)) { expect(attr.source).toBeNull(); expect(attr.motion).toBe(false); }
    }
  });

  it('marks the attacker with a badge as well as colour', () => {
    const { before, after } = turns[turns.length - 1];
    const playback = startPlayback(before, after, true)!;
    after.lastTurnEvents!.forEach((event, i) => {
      const html = renderToString(<FightScreen fight={playbackFrame({ ...playback, index: i + 1 })} event={event} locked reducedMotion onAction={noop} />);
      const badges = html.match(/class="attacker-badge[^"]*"/g) ?? [];
      expect(badges, event.text).toHaveLength(ATTACKS.has(event.kind) && event.source !== 'burdock' ? 1 : 0);
      if (event.kind === 'prickly') expect(badges[0]).toContain('is-return');
    });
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
