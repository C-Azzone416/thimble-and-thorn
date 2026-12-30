import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { ENCOUNTERS } from '../enemies';
import { chooseNode, loadRun, newRun, nextChoices, takeCard, fightAction, type RunState } from '../run';

// Replay variety: the run seed draws distinct fights from the pool that matches the column.

const EARLY_POOL = ['magpieRaid', 'barnRats', 'scatteredThieves'];
const LATE_POOL = ['tangleThief', 'chokedHollow', 'brambleScreen'];
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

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

  it('draws the early columns from one pool and the later ones from another, never twice on a map', () => {
    for (const seed of SEEDS) {
      const map = newRun(seed).map;
      const fights = map.filter(n => n.kind === 'fight' && n.col > 0);
      for (const n of fights) expect(n.col <= 2 ? EARLY_POOL : LATE_POOL).toContain(n.encounterId);
      expect(new Set(fights.map(n => n.encounterId)).size).toBe(fights.length);
      expect(map[0].encounterId).toBe('creep');
      expect(map.at(-1)!.encounterId).toBe('glintsHoard');
    }
  });

  it('shows every pool member across seeds 1..200', () => {
    const seen = new Set(SEEDS.flatMap(seed => newRun(seed).map.map(n => n.encounterId)));
    for (const id of [...EARLY_POOL, ...LATE_POOL]) expect(seen).toContain(id);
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
