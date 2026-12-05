import { describe, expect, it } from 'vitest';
import fixture from './hedge-maps.json';
import { ENCOUNTERS } from '../enemies';
import { startFight } from '../fight';
import { Rng } from '../rng';
import { STARTING_DECK } from '../cards';
import { botRun } from '../bot';
import { balanceStats } from '../balance';
import { AREAS, buildAreaMap, enterWildwood, loadRun, newRun, newWildwoodRun, type RunState } from '../run';

describe('area plans', () => {
  it('preserves the captured Hedge maps and RNG state', () => {
    for (const expected of fixture) {
      const run = newRun(expected.seed);
      expect(JSON.parse(JSON.stringify(run.map))).toEqual(expected.map);
      expect(run.rng).toBe(expected.rng);
    }
  });

  it('builds the Wildwood plan deterministically', () => {
    const map = buildAreaMap('wildwood', new Rng(42));
    expect(map).toEqual(buildAreaMap('wildwood', new Rng(42)));
    expect(map.filter(n => n.col === 0)).toMatchObject([{ encounterId: 'mossyHollow', time: 'dawn' }]);
    const fork = map.filter(n => n.col === 1).map(n => n.encounterId);
    expect(new Set(fork).size).toBe(2);
    expect(fork.every(id => ['sporeRing', 'beetleWall', 'weaselRun'].includes(id!))).toBe(true);
    expect(map.filter(n => n.col === 2)).toHaveLength(2);
    expect(map.filter(n => n.col === 3)).toMatchObject([{ encounterId: 'morelsRing', time: 'night', kind: 'boss' }]);
  });
});

describe('two-area runs', () => {
  it('carries the run through the transition and replays after saves', () => {
    const checkpoints: RunState[] = [];
    const play = (start: RunState) => botRun(start, 2000, undefined, (before, after) => {
      if ((after.screen.type === 'transition' && before.screen.type === 'fight') ||
          (after.area === AREAS.wildwood.name && before.screen.type === 'map' && after.screen.type === 'fight')) {
        checkpoints.push(after);
      }
    });
    const seed = Array.from({ length: 120 }, (_, i) => i + 1).find(n => botRun(newRun(n)).screen.type === 'victory');
    expect(seed).toBeDefined();
    const result = play(newRun(seed!));
    expect(result.screen.type).toBe('victory');
    expect(result.fight?.encounterId).toBe('morelsRing');
    expect(play(newRun(seed!))).toEqual(result);
    const transition = checkpoints.find(r => r.screen.type === 'transition')!;
    expect(transition).toBeDefined();
    const savedTransition = loadRun(JSON.stringify(transition))!;
    const next = enterWildwood(savedTransition);
    expect(next.deck).toEqual(transition.deck);
    expect(next.burdock).toEqual(transition.burdock);
    expect(next.hazelnuts).toBe(transition.hazelnuts);
    expect(next.path).toEqual([]);
    expect(next.fight).toBeNull();
    expect(botRun(savedTransition)).toEqual(result);
    const wildwood = checkpoints.find(r => r.area === AREAS.wildwood.name && r.screen.type === 'fight')!;
    expect(wildwood).toBeDefined();
    expect(botRun(loadRun(JSON.stringify(wildwood))!)).toEqual(result);
  });

  it('starts the private Wildwood run with its fixed deck and resources', () => {
    const run = newWildwoodRun(123);
    expect(run).toEqual(newWildwoodRun(123));
    expect(run.map).toEqual(buildAreaMap('wildwood', new Rng(123)));
    expect(run.deck.map(c => c.defId)).toEqual([...STARTING_DECK, 'wick', 'hush', 'clover', 'rallyCall', 'hazelSling']);
    expect(run.burdock).toEqual({ health: 24, maxHealth: 24 });
    expect(run.hazelnuts).toBe(20);
    expect(run.acornPouch).toBe(false);
    expect(loadRun(JSON.stringify(run))).toEqual(run);
  });

  it('allows balance measurements for either route', () => {
    const hedge = balanceStats(10, { areas: 'hedge' });
    const both = balanceStats(10, { areas: 'both' });
    expect(hedge.appearancesByEncounter.morelsRing).toBeUndefined();
    expect(both.appearancesByEncounter.morelsRing).toBeGreaterThan(0);
  });
});

describe('encounter slots', () => {
  it('reserves explicit slots and fills unspecified slots front-first', () => {
    const id = 'testSlots';
    ENCOUNTERS[id] = { id, name: 'Slots', hazelnuts: 0, enemies: [
      { defId: 'magpie', layer: 'floor' },
      { defId: 'bindweed', layer: 'floor', slot: 0 },
      { defId: 'barnRat', layer: 'floor', slot: 2 },
      { defId: 'magpie', layer: 'roots', slot: 2 },
    ] };
    try {
      const fight = startFight({ encounterId: id, deck: [], time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
      expect(fight.foes.filter(f => f.layer === 'floor').map(f => [f.defId, f.slot])).toEqual([
        ['bindweed', 0], ['magpie', 1], ['barnRat', 2],
      ]);
      expect(fight.foes.find(f => f.layer === 'roots')?.slot).toBe(2);
    } finally { delete ENCOUNTERS[id]; }
  });

  it('rejects duplicate explicit slots', () => {
    const id = 'duplicateSlots';
    ENCOUNTERS[id] = { id, name: 'Slots', hazelnuts: 0, enemies: [
      { defId: 'magpie', layer: 'floor', slot: 1 }, { defId: 'barnRat', layer: 'floor', slot: 1 },
    ] };
    try {
      expect(() => startFight({ encounterId: id, deck: [], time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 })).toThrow('duplicate enemy slot');
    } finally { delete ENCOUNTERS[id]; }
  });
});
