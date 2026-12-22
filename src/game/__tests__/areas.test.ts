import { describe, expect, it } from 'vitest';
import fixture from './hedge-maps.json';
import legacyWildwood from './wildwood-9953517-save.json';
import { ENCOUNTERS } from '../enemies';
import { startFight } from '../fight';
import { Rng } from '../rng';
import { CARDS, STARTING_DECK } from '../cards';
import { botRun } from '../bot';
import { balanceStats } from '../balance';
import { AREAS, buildAreaMap, chooseNode, enterWildwood, fightAction, loadRun, newRun, newWildwoodRun, nextChoices, type RunState } from '../run';

describe('area plans', () => {
  it('preserves the captured Hedge maps and RNG state', () => {
    for (const expected of fixture) {
      const run = newRun(expected.seed);
      expect(run.map.every(node => !('next' in node) && !('lane' in node))).toBe(true);
      expect(JSON.parse(JSON.stringify(run.map))).toEqual(expected.map);
      expect(run.rng).toBe(expected.rng);
    }
  });

  it('offers varied pairs of distinct encounters across 100 Wildwood maps', () => {
    const pairs = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const fork = buildAreaMap('wildwood', new Rng(seed)).filter(n => n.col === 1).map(n => n.encounterId!);
      expect(fork).toHaveLength(2);
      expect(new Set(fork).size).toBe(2);
      pairs.add([...fork].sort().join(','));
    }
    expect(pairs.size).toBeGreaterThanOrEqual(3);
  });

  it('builds the Wildwood plan deterministically', () => {
    const map = buildAreaMap('wildwood', new Rng(42));
    expect(map).toEqual(buildAreaMap('wildwood', new Rng(42)));
    const expectedRng = new Rng(42);
    const shuffled = expectedRng.shuffle(['sporeRing', 'beetleWall', 'weaselRun']);
    expect(['c1r0', 'c1r1', 'c4r0'].map(id => map.find(n => n.id === id)!.encounterId)).toEqual(shuffled);
    const randomTimes = map.filter(n => n.col !== 0 && n.kind !== 'boss').map(n => n.time);
    expect(randomTimes).toEqual(randomTimes.map(() => expectedRng.pick(['dawn', 'day', 'dusk', 'night'])));
    expect(map.filter(n => n.col === 0)).toMatchObject([{ encounterId: 'mossyHollow', time: 'dawn' }]);
    const fork = map.filter(n => n.col === 1).map(n => n.encounterId);
    expect(new Set(fork).size).toBe(2);
    expect(fork.every(id => ['sporeRing', 'beetleWall', 'weaselRun'].includes(id!))).toBe(true);
    expect(map.filter(n => n.col === 2)).toHaveLength(2);
    expect(map.filter(n => n.col === 5)).toMatchObject([{ encounterId: 'morelsRing', time: 'night', kind: 'boss' }]);
  });

  it('links all eleven nodes into eight complete routes', () => {
    const map = buildAreaMap('wildwood', new Rng(7));
    expect(map).toHaveLength(11);
    const byId = new Map(map.map(node => [node.id, node]));
    expect(map.map(({ id, col, lane, kind, next }) => [id, col, lane, kind, next])).toEqual([
      ['c0r0', 0, 'water', 'fight', ['c1r0', 'c1r1']],
      ['c1r0', 1, 'boardwalk', 'fight', ['c2r0']],
      ['c1r1', 1, 'reed', 'fight', ['c2r1']],
      ['c2r0', 2, 'boardwalk', 'trader', ['c3r0', 'c3r1']],
      ['c2r1', 2, 'reed', 'lostFound', ['c3r1', 'c3r2']],
      ['c3r0', 3, 'boardwalk', 'rest', ['c4r0', 'c4r1']],
      ['c3r1', 3, 'water', 'fight', ['c4r0', 'c4r1']],
      ['c3r2', 3, 'reed', 'rest', ['c4r0', 'c4r1']],
      ['c4r0', 4, 'boardwalk', 'fight', ['c5r0']],
      ['c4r1', 4, 'reed', 'lostFound', ['c5r0']],
      ['c5r0', 5, 'water', 'boss', []],
    ]);
    for (const node of map) for (const id of node.next!) {
      expect(byId.get(id)?.col).toBe(node.col + 1);
    }
    const paths: typeof map[] = [];
    const walk = (path: typeof map) => {
      const node = path[path.length - 1];
      if (!node.next!.length) { paths.push(path); return; }
      for (const id of node.next!) walk([...path, byId.get(id)!]);
    };
    walk([byId.get('c0r0')!]);
    expect(new Set(paths.flat().map(node => node.id)).size).toBe(map.length);
    expect(paths).toHaveLength(8);
    expect(paths.every(path => path.length === 6 && path.at(-1)?.encounterId === 'morelsRing')).toBe(true);
    expect(paths.map(path => path.filter(node => node.kind === 'fight').length).sort()).toEqual([2, 2, 3, 3, 3, 3, 4, 4]);
    expect(['c1r0', 'c1r1', 'c4r0'].map(id => byId.get(id)!.encounterId).sort()).toEqual(['beetleWall', 'sporeRing', 'weaselRun']);
    const run = newWildwoodRun(7);
    run.path = ['c0r0', 'c1r1', 'c2r1'];
    expect(nextChoices(run).map(n => n.id)).toEqual(['c3r1', 'c3r2']);
  });

  it('rejects an unlinked node in the next column', () => {
    const run = newWildwoodRun(7);
    run.path = ['c0r0', 'c1r0'];
    expect(() => chooseNode(run, 'c2r1')).toThrow('That stop is not on the path ahead.');
  });

  it('uses the Sunken hollow reward pool with the three-acorn limit', () => {
    const encounter = ENCOUNTERS.sunkenHollow;
    expect(encounter).toMatchObject({ hazelnuts: 16, rewardLabel: 'uncommon card · up to 8 health', rewardPool: ['quill', 'rowan', 'windfall', 'delve', 'gust', 'latchHammer'] });
    const original = CARDS.quill;
    CARDS.quill = { ...original, cost: 4 };
    try {
      for (let seed = 1; seed <= 20; seed++) {
        const run = newWildwoodRun(seed);
        run.map = [{ id: 'test', col: 0, kind: 'fight', time: 'day', encounterId: 'sunkenHollow' }];
        const fight = chooseNode(run, 'test');
        fight.fight!.burdock.health = 23;
        fight.fight!.foes = [{ ...fight.fight!.foes[0], defId: 'weasel', health: 1 }];
        fight.fight!.hand = [{ uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
        const reward = fightAction(fight, { type: 'play', handIndex: 0, target: { foeUid: fight.fight!.foes[0].uid } }).screen;
        if (reward.type !== 'reward') throw new Error('Expected reward');
        expect(reward.sunkenHeal).toBe(1);
        expect(reward.hazelnuts).toBe(16);
        expect(reward.choices).toHaveLength(3);
        expect(new Set(reward.choices).size).toBe(3);
        expect(reward.choices.every(id => encounter.rewardPool!.includes(id) && CARDS[id].cost <= 3)).toBe(true);
      }
    } finally { CARDS.quill = original; }
  });
});

describe('two-area runs', () => {
  it('loads and finishes a mid-Wildwood 9953517 save on its original map', () => {
    const run = loadRun(JSON.stringify(legacyWildwood))!;
    expect(run.version).toBe(1);
    expect(run.path).toHaveLength(2);
    expect(new Set(run.map.map(n => n.col)).size).toBe(4);
    expect(run.map.every(n => !('next' in n) && !('lane' in n))).toBe(true);
    expect(nextChoices(run).map(n => n.id)).toEqual(run.map.filter(n => n.col === 2).map(n => n.id));
    const result = botRun(run);
    expect(result.screen.type).toBe('victory');
    expect(result.fight?.encounterId).toBe('morelsRing');
    expect(result.map).toEqual(run.map);
    expect(result.path).toHaveLength(4);
  });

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
    const rng = new Rng(transition.rng);
    expect(next.map).toEqual(buildAreaMap('wildwood', rng));
    expect(next.rng).toBe(rng.state);
    expect(next.rng).not.toBe(transition.rng);
    expect(next.deck).toEqual(transition.deck);
    expect(next.burdock.health).toBe(Math.min(transition.burdock.maxHealth, transition.burdock.health + 6));
    expect(next.burdock.maxHealth).toBe(transition.burdock.maxHealth);
    expect(next.hazelnuts).toBe(transition.hazelnuts);
    expect(next.path).toEqual([]);
    expect(next.fight).toBeNull();
    expect(JSON.stringify(botRun(savedTransition))).toBe(JSON.stringify(result));
    const wildwood = checkpoints.find(r => r.area === AREAS.wildwood.name && r.screen.type === 'fight')!;
    expect(wildwood).toBeDefined();
    expect(JSON.stringify(botRun(loadRun(JSON.stringify(wildwood))!))).toBe(JSON.stringify(result));
  });

  it('heals at the transition, caps at maximum, and records the actual amount', () => {
    for (const [health, healed] of [[10, 6], [21, 3], [24, 0]]) {
      const run = newRun(1);
      run.screen = { type: 'transition' };
      run.burdock.health = health;
      const next = enterWildwood(run);
      expect(next.burdock.health).toBe(health + healed);
      expect(() => enterWildwood(next)).toThrow('Not ready to enter the Wildwood.');
      expect(next.log?.at(-1)).toBe(`Burdock rests before the deep woods: +${healed} health`);
      expect(loadRun(JSON.stringify(next))?.log).toEqual(next.log);
    }
  });

  it('starts the private Wildwood run with its fixed deck and resources', () => {
    const run = newWildwoodRun(123);
    expect(run).toEqual(newWildwoodRun(123));
    expect(run.map).toEqual(buildAreaMap('wildwood', new Rng(123)));
    expect(run.deck.map(c => c.defId)).toEqual([...STARTING_DECK, 'wick', 'hush', 'clover', 'rallyCall', 'hazelSling']);
    expect(run.burdock).toEqual({ health: 24, maxHealth: 24 });
    expect(run.hazelnuts).toBe(20);
    expect(run.acornPouch).toBe(false);
    expect(JSON.stringify(loadRun(JSON.stringify(run)))).toBe(JSON.stringify(run));
  });

  it('allows balance measurements for either route', () => {
    const hedge = balanceStats(10, { areas: 'hedge' });
    const both = balanceStats(10, { areas: 'both' });
    expect(hedge.appearancesByEncounter.morelsRing).toBeUndefined();
    expect(both.appearancesByEncounter.morelsRing).toBeGreaterThan(0);
  });

  it('filters Wildwood rewards and trader stock by the pouch cost rules', () => {
    // Simulate content arriving from #99, including a four-acorn Wildwood card.
    const original = CARDS.moss;
    CARDS.moss = { ...CARDS.wick, id: 'moss', cost: 4 };
    CARDS.testCostlyGear = { ...CARDS.buttonShield, id: 'testCostlyGear', cost: 4 };
    try {
      let offeredWithPouch = false;
      for (let seed = 1; seed <= 100; seed++) {
        for (const owned of [false, true]) {
          const run = newWildwoodRun(seed);
          run.acornPouch = owned;
          run.map = [{ id: 'trader', col: 0, kind: 'trader', time: 'day' }];
          const screen = chooseNode(run, 'trader').screen;
          if (screen.type !== 'trader') throw new Error('Expected trader');
          const cards = screen.stock.filter(item => item.kind === 'card');
          expect(cards.every(card => CARDS[card.defId].cost <= (owned ? 4 : 3))).toBe(true);
          if (owned && cards.some(card => card.defId === 'moss')) offeredWithPouch = true;
          const lost = newWildwoodRun(seed);
          lost.acornPouch = owned;
          lost.map = [{ id: 'lost', col: 0, kind: 'lostFound', time: 'day' }];
          const found = chooseNode(lost, 'lost').screen;
          if (found.type !== 'lostFound') throw new Error('Expected Lost and found');
          expect(found.choices).not.toContain('testCostlyGear');
        }
        const fight = chooseNode(newWildwoodRun(seed), nextChoices(newWildwoodRun(seed))[0].id);
        fight.acornPouch = true;
        fight.fight!.foes = [{ ...fight.fight!.foes[0], health: 1 }];
        fight.fight!.hand = [{ uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
        const reward = fightAction(fight, { type: 'play', handIndex: 0, target: { foeUid: fight.fight!.foes[0].uid } }).screen;
        if (reward.type !== 'reward') throw new Error('Expected reward');
        expect(reward.choices.every(id => CARDS[id].cost <= 3)).toBe(true);
      }
      expect(offeredWithPouch).toBe(true);
    } finally {
      delete CARDS.testCostlyGear;
      if (original) CARDS.moss = original;
      else delete CARDS.moss;
    }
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
