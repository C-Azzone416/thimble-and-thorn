import { expect, it } from 'vitest';
import { endTurn } from '../../game/fight';
import type { FightState, TurnEvent } from '../../game/types';
import {
  attribution, BLOW_STEP_MS, playbackDuration, playbackFrame, playbackNumber, QUIET_STEP_MS,
  startPlayback, turnSummary,
} from '../playback';
import { busyTurnRun } from './busyTurn';

// Inspect consecutive frames of the same engine turn. A change belongs to its
// own event, even if a later event would make the final board look correct.
function timeline(before: FightState) {
  const after = endTurn(before);
  const events = after.lastTurnEvents!;
  const frame = (index: number) => playbackFrame({ before, after, index });
  const at = (kind: TurnEvent['kind'], target?: string) => {
    const index = events.findIndex(e => e.kind === kind && (!target || e.target === target));
    expect(index, `${kind} ${target ?? ''}`).toBeGreaterThanOrEqual(0);
    return { prior: frame(index), current: frame(index + 1), next: frame(index + 2), event: events[index] };
  };
  return { at, after, last: frame(events.length) };
}

it('applies guard, gear loss, hoarding and growth on their own frames', () => {
  const before = busyTurnRun().fight!;
  const { at, after, last } = timeline(before);
  const hob = (state: FightState) => state.allies.find(a => a.uid === 'ally-hob')!;
  const glint = (state: FightState) => state.foes.find(f => f.uid === 'foe-glint')!;
  const vine = (state: FightState) => state.foes.find(f => f.uid === 'foe-bindweed')!;

  const guard = at('guard', 'ally-hob');
  expect(hob(guard.prior).guard).toBe(1);
  expect(hob(guard.current)).toMatchObject({ guard: 0, health: 7, gear: { defId: 'thimbleHelm' } });
  const snatch = at('snatch', 'ally-hob');
  expect(hob(snatch.prior)).toMatchObject({ gear: { defId: 'thimbleHelm' }, maxHealth: 7, guard: 0 });
  expect(hob(snatch.current)).toMatchObject({ gear: null, health: 4, maxHealth: 4, guard: 0 });
  const hoard = at('hoard', 'foe-glint');
  expect([glint(hoard.prior).attack, glint(hoard.current).attack]).toEqual([3, 4]);
  const growth = at('growth', 'foe-bindweed');
  expect(vine(growth.current)).toMatchObject({
    health: vine(growth.prior).health + 1, maxHealth: vine(growth.prior).maxHealth + 1,
  });
  const summon = at('summon');
  expect(summon.prior.foes.some(f => f.uid === summon.event.target)).toBe(false);
  expect(summon.current.foes.at(-1)).toMatchObject({ uid: summon.event.target, defId: 'magpie' });
  expect(last.foes).toEqual(after.foes);
  expect(last.burdock.health).toBe(after.burdock.health);
  expect(hob(before)).toMatchObject({ health: 7, guard: 1, gear: { defId: 'thimbleHelm' } });
});

it('losing an upgraded helmet reduces the cap without healing a wounded ally', () => {
  const before = busyTurnRun().fight!;
  const hob = before.allies.find(a => a.uid === 'ally-hob')!;
  hob.gear!.upgraded = true;
  hob.maxHealth = 8;
  hob.health = 3;
  const snatch = timeline(before).at('snatch', hob.uid);
  expect(snatch.event.amount).toBe(0);
  expect(snatch.current.allies.find(a => a.uid === hob.uid)).toMatchObject({
    gear: null, health: 3, maxHealth: 4, guard: 0,
  });
  expect(hob).toMatchObject({ gear: { upgraded: true }, health: 3, maxHealth: 8, guard: 1 });
});

it('keeps departing tokens for their cue and removes only those tokens on the next step', () => {
  const { at } = timeline(busyTurnRun().fight!);
  for (const [kind, side] of [['knockout', 'allies'], ['drivenOff', 'foes']] as const) {
    const { current, next, event } = at(kind);
    const ids = current[side].map(unit => unit.uid);
    expect(ids).toContain(event.target);
    expect(next[side].map(unit => unit.uid)).toEqual(ids.filter(uid => uid !== event.target));
  }
});

it('releases only the snared foe and brings the buried ally into the vacated slot', () => {
  const before = busyTurnRun().fight!;
  const host = before.allies[0];
  host.burrowed = { uid: 'hidden', card: { uid: 'card-hidden', defId: 'delve', upgraded: false } };
  before.foes.find(f => f.uid === 'foe-rat-3')!.snared = true;
  const { at } = timeline(before);
  const snare = at('snare', 'foe-rat-3');
  const snared = (state: FightState) => state.foes.filter(f => f.snared).map(f => f.uid);
  expect(snared(snare.prior)).toEqual(['foe-rat-3']);
  expect(snared(snare.current)).toEqual([]);
  const emerge = at('emerge', 'hidden');
  expect(emerge.prior.allies.map(a => a.uid)).toContain(host.uid);
  expect(emerge.current.allies.map(a => a.uid)).toEqual(['ally-fennick', 'ally-hob', 'hidden']);
  expect(emerge.current.allies.at(-1)).toMatchObject({ layer: host.layer, slot: host.slot, health: emerge.event.amount });
});

it('counts the opening pause and every blow through the last frame', () => {
  const before = busyTurnRun().fight!;
  delete before.lastTurnEvents;
  expect(startPlayback(before, before, false)).toBeNull();
  expect(turnSummary(before, before)).toEqual([]);
  before.foes[1] = { ...before.foes[1], uid: 'foe-puffcap', defId: 'puffcap' };
  const events: TurnEvent[] = [
    { kind: 'guard', source: 'foe-glint', target: 'ally-hob', text: 'Blocked' },
    { kind: 'strike', source: 'ally-hob', target: 'foe-glint', text: 'Hit', amount: -2 },
    { kind: 'spores', source: 'foe-puffcap', target: 'ally-tansy', text: 'Spores', amount: -1 },
  ];
  const after = { ...before, lastTurnEvents: events };
  expect(playbackDuration(startPlayback(before, after, true)!)).toBe(2 * QUIET_STEP_MS + 2 * BLOW_STEP_MS);
  expect(attribution(events[2])).toEqual({ role: 'attack', source: 'foe-puffcap', target: 'ally-tansy', motion: false });
  expect(turnSummary(before, after).map(line => line.text)).toEqual([
    'Glint → Hob (guarded)', 'Hob → Glint 2', 'Puffcap → Tansy 1 (spores)',
  ]);
  expect(playbackNumber({ ...events[1], amount: 0, shown: 0 })).toBe('−0');
});

it('uses the carried item name, then falls back to the logged name or generic gear for old events', () => {
  const before = busyTurnRun().fight!;
  const snatch: TurnEvent = { kind: 'snatch', source: 'foe-glint', target: 'ally-hob', text: 'Glint snatches the Old Helm.' };
  const summary = (event: TurnEvent) => turnSummary(before, { ...before, lastTurnEvents: [event] })[0].text;
  expect(summary(snatch)).toBe('Glint snatches Thimble Helm from Hob');
  before.allies.find(a => a.uid === snatch.target)!.gear = null;
  expect(summary(snatch)).toBe('Glint snatches Old Helm from Hob');
  expect(summary({ ...snatch, text: '' })).toBe('Glint snatches gear from Hob');
});
