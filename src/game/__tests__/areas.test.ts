import { describe, expect, it } from 'vitest';
import fixture from './hedge-maps.json';
import { ENCOUNTERS } from '../enemies';
import { startFight } from '../fight';
import { Rng } from '../rng';
import { buildAreaMap, newRun } from '../run';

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
