import { describe, expect, it } from 'vitest';
import fixture from './hedge-maps.json';
import legacyWildwood from './wildwood-9953517-save.json';
import { ENCOUNTERS } from '../enemies';
import { startFight } from '../fight';
import { Rng } from '../rng';
import { CARDS, STARTING_DECK } from '../cards';
import { botRun } from '../bot';
import { generateMap } from '../mapgen';
import { oldRun } from './oldMaps';
import { balanceStats } from '../balance';
import { AREAS, chooseNode, enterNextArea, fightAction, loadRun, newRun, newWildwoodRun, nextChoices, type RunState } from '../run';

describe('area maps', () => {
  it('keeps the stored map of a run saved before random maps', () => {
    for (const { seed, map, rng } of fixture) {
      expect(oldRun(seed).rng).toBe(rng);
      const run = loadRun(JSON.stringify(oldRun(seed)))!;
      expect(JSON.parse(JSON.stringify(run.map))).toEqual(map);
      expect(nextChoices(run).map(n => n.id)).toEqual(['c0r0']);
    }
  });

  it('gives a Hedge trader or asks the Wildwood for one, across 300 runs', () => {
    let without = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const run = newRun(seed);
      expect(run.map).toEqual(generateMap('hedge', new Rng(seed)));
      if (run.map.some(n => n.kind === 'trader')) continue;
      without++;
      run.screen = { type: 'transition' };
      expect(enterNextArea(run).map.some(n => n.kind === 'trader')).toBe(true);
    }
    expect(without).toBeGreaterThan(0);
  });

  it('rejects an unlinked stop in the next column', () => {
    const run = [1, 2, 3, 4, 5, 6, 7, 8].map(newWildwoodRun).find(candidate => {
      const first = candidate.map.find(n => n.id === candidate.map[0].next![0])!;
      return candidate.map.some(n => n.col === 2 && !first.next!.includes(n.id));
    })!;
    const first = run.map.find(n => n.id === run.map[0].next![0])!;
    run.path = [run.map[0].id, first.id];
    const unlinked = run.map.find(n => n.col === 2 && !first.next!.includes(n.id))!;
    expect(() => chooseNode(run, unlinked.id)).toThrow('That stop is not on the path ahead.');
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

describe('runs through every area', () => {
  it('loads and finishes a mid-Wildwood 9953517 save on its original map', () => {
    const run = loadRun(JSON.stringify(legacyWildwood))!;
    expect(run.version).toBe(1);
    expect(run.path).toHaveLength(2);
    expect(new Set(run.map.map(n => n.col)).size).toBe(4);
    expect(run.map.every(n => !('next' in n) && !('lane' in n))).toBe(true);
    expect(nextChoices(run).map(n => n.id)).toEqual(run.map.filter(n => n.col === 2).map(n => n.id));
    const result = botRun(run, 2000, undefined, undefined, undefined, 'both');
    expect(result.screen.type).toBe('transition');
    expect(result.fight?.encounterId).toBe('morelsRing');
    expect(result.map).toEqual(run.map);
    expect(result.path).toHaveLength(4);
  });

  it('carries the run through the transition and replays after saves', () => {
    const play = (start: RunState, checkpoints: RunState[] = []) => botRun(start, 2000, undefined, (before, after) => {
      if ((after.screen.type === 'transition' && before.screen.type === 'fight') ||
          (after.area !== AREAS.hedge.name && before.screen.type === 'map' && after.screen.type === 'fight')) {
        checkpoints.push(after);
      }
    });
    const seed = Array.from({ length: 120 }, (_, i) => i + 1).find(n => botRun(newRun(n)).screen.type === 'victory');
    expect(seed).toBeDefined();
    const checkpoints: RunState[] = [];
    const result = play(newRun(seed!), checkpoints);
    expect(result.screen.type).toBe('victory');
    expect(result.fight?.encounterId).toBe('cindersHearth');
    expect(play(newRun(seed!))).toEqual(result);
    const transition = checkpoints.find(r => r.screen.type === 'transition')!;
    expect(transition).toBeDefined();
    const savedTransition = loadRun(JSON.stringify(transition))!;
    const next = enterNextArea(savedTransition);
    const rng = new Rng(transition.rng);
    expect(next.map).toEqual(generateMap('wildwood', rng, !transition.map.some(n => n.kind === 'trader')));
    expect(next.rng).toBe(rng.state);
    expect(next.rng).not.toBe(transition.rng);
    expect(next.deck).toEqual(transition.deck);
    expect(next.burdock.health).toBe(Math.min(transition.burdock.maxHealth, transition.burdock.health + 6));
    expect(next.burdock.maxHealth).toBe(transition.burdock.maxHealth);
    expect(next.hazelnuts).toBe(transition.hazelnuts);
    expect(next.path).toEqual([]);
    expect(next.fight).toBeNull();
    expect(JSON.stringify(botRun(savedTransition))).toBe(JSON.stringify(result));
    for (const area of [AREAS.wildwood, AREAS.house]) {
      const fight = checkpoints.find(r => r.area === area.name && r.screen.type === 'fight')!;
      expect(fight).toBeDefined();
      expect(JSON.stringify(botRun(loadRun(JSON.stringify(fight))!))).toBe(JSON.stringify(result));
    }
  });

  it('heals at the transition, caps at maximum, and records the actual amount', () => {
    for (const [health, healed] of [[10, 6], [21, 3], [24, 0]]) {
      const run = newRun(1);
      run.screen = { type: 'transition' };
      run.burdock.health = health;
      const next = enterNextArea(run);
      expect(next.burdock.health).toBe(health + healed);
      expect(() => enterNextArea(next)).toThrow('Not ready to leave this area.');
      expect(next.log?.at(-1)).toBe(`Burdock rests before the deep woods: +${healed} health`);
      expect(loadRun(JSON.stringify(next))?.log).toEqual(next.log);
    }
  });

  it('starts the private Wildwood run with its fixed deck and resources', () => {
    const run = newWildwoodRun(123);
    expect(run).toEqual(newWildwoodRun(123));
    expect(run.map).toEqual(generateMap('wildwood', new Rng(123), true));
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
      { defId: 'magpie', layer: 'undergrowth' },
      { defId: 'bindweed', layer: 'undergrowth', slot: 0 },
      { defId: 'barnRat', layer: 'undergrowth', slot: 2 },
      { defId: 'magpie', layer: 'roots', slot: 2 },
    ] };
    try {
      const fight = startFight({ encounterId: id, deck: [], time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 });
      expect(fight.foes.filter(f => f.layer === 'undergrowth').map(f => [f.defId, f.slot])).toEqual([
        ['bindweed', 0], ['magpie', 1], ['barnRat', 2],
      ]);
      expect(fight.foes.find(f => f.layer === 'roots')?.slot).toBe(2);
    } finally { delete ENCOUNTERS[id]; }
  });

  it('rejects duplicate explicit slots', () => {
    const id = 'duplicateSlots';
    ENCOUNTERS[id] = { id, name: 'Slots', hazelnuts: 0, enemies: [
      { defId: 'magpie', layer: 'undergrowth', slot: 1 }, { defId: 'barnRat', layer: 'undergrowth', slot: 1 },
    ] };
    try {
      expect(() => startFight({ encounterId: id, deck: [], time: 'day', burdockHealth: 24, burdockMax: 24, seed: 1 })).toThrow('duplicate enemy slot');
    } finally { delete ENCOUNTERS[id]; }
  });
});
