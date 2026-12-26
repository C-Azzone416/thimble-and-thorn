import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { ENCOUNTERS } from '../enemies';
import { chooseNode, loadRun, newRun, nextChoices, takeCard, fightAction, type MapNode, type RunState } from '../run';

// Replay variety: each combat fork offers two distinct fights drawn by the run seed from its pool.

const EARLY_POOL = ['magpieRaid', 'barnRats', 'scatteredThieves'];
const LATE_POOL = ['tangleThief', 'chokedHollow', 'brambleScreen'];
const POOLS: Record<number, string[]> = { 1: EARLY_POOL, 3: LATE_POOL };
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

const encountersAt = (map: MapNode[], col: number) => map.filter(n => n.col === col).map(n => n.encounterId!);

describe('Hedge replay variety', () => {
  it('defines the new fights from existing enemies, in their bands', () => {
    for (const [id, hazelnuts] of [['scatteredThieves', 12], ['brambleScreen', 14]] as const) {
      const encounter = ENCOUNTERS[id];
      expect(encounter.id).toBe(id);
      expect(encounter.hazelnuts).toBe(hazelnuts);
      expect(encounter.boss).toBeFalsy();
      expect(encounter.enemies.every(e => ['bindweed', 'magpie', 'barnRat'].includes(e.defId))).toBe(true);
    }
    const names = Object.values(ENCOUNTERS).map(e => e.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('builds an identical map from the same seed', () => {
    for (const seed of [1, 7, 42, 199]) expect(newRun(seed).map).toStrictEqual(newRun(seed).map);
  });

  it('offers two distinct fights from the matching pool at each combat fork', () => {
    for (const seed of SEEDS) {
      const map = newRun(seed).map;
      for (const [col, pool] of Object.entries(POOLS)) {
        const ids = encountersAt(map, Number(col));
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(2);
        for (const id of ids) expect(pool).toContain(id);
      }
    }
  });

  it('shows every pool member across seeds 1..200, only at its own column', () => {
    const seenAt: Record<string, Set<number>> = {};
    for (const seed of SEEDS) {
      for (const node of newRun(seed).map) {
        if (node.encounterId) (seenAt[node.encounterId] ??= new Set()).add(node.col);
      }
    }
    for (const [col, pool] of Object.entries(POOLS)) {
      for (const id of pool) expect([...(seenAt[id] ?? [])]).toEqual([Number(col)]);
    }
    expect([...seenAt.creep]).toEqual([0]);
    expect([...seenAt.glintsHoard]).toEqual([4]);
  });

  it('loads and plays a run saved mid-map with the old fork encounters', () => {
    const old = newRun(5);
    const times = old.map.map(n => n.time);
    // The map shape every save made before this change had: fixed fork pairs.
    old.map = [
      { id: 'c0r0', col: 0, kind: 'fight', time: 'dawn', encounterId: 'creep' },
      { id: 'c1r0', col: 1, kind: 'fight', time: times[1], encounterId: 'barnRats' },
      { id: 'c1r1', col: 1, kind: 'fight', time: times[2], encounterId: 'magpieRaid' },
      { id: 'c2r0', col: 2, kind: 'rest', time: times[3] },
      { id: 'c2r1', col: 2, kind: 'trader', time: times[4] },
      { id: 'c3r0', col: 3, kind: 'fight', time: times[5], encounterId: 'chokedHollow' },
      { id: 'c3r1', col: 3, kind: 'fight', time: times[6], encounterId: 'tangleThief' },
      { id: 'c4r0', col: 4, kind: 'boss', time: 'night', encounterId: 'glintsHoard' },
    ];
    // Win the opener, take no card, and save on the map.
    let run: RunState = chooseNode(old, 'c0r0');
    run.fight!.foes = [{ ...run.fight!.foes[0], health: 1 }];
    run.fight!.hand = [{ uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
    run = fightAction(run, { type: 'play', handIndex: 0, target: { foeUid: run.fight!.foes[0].uid } });
    run = takeCard(run, null);
    expect(run.screen.type).toBe('map');

    const loaded = loadRun(JSON.stringify(run))!;
    expect(loaded).not.toBeNull();
    expect(loaded.map).toStrictEqual(old.map);
    expect(nextChoices(loaded).map(n => n.encounterId)).toEqual(['barnRats', 'magpieRaid']);

    const visited: string[] = [];
    const end = botRun(loaded, 2000, undefined, (before, after) => {
      if (before.screen.type === 'map' && after.fight) visited.push(after.fight.encounterId);
    }, undefined, 'hedge');
    expect(['transition', 'defeat']).toContain(end.screen.type);
    expect(end.map).toStrictEqual(old.map);
    expect(visited[0]).toBe('barnRats');
    for (const id of visited) expect(['barnRats', 'chokedHollow', 'glintsHoard']).toContain(id);
  });
});
