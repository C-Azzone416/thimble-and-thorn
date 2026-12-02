import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { balanceStats } from '../balance';
import { POST_FIGHT_HEAL, chooseNode, fightAction, newRun, nextChoices, restUpgrade, takeCard } from '../run';
import { STARTING_DECK } from '../cards';
import { endTurn, playCard } from '../fight';
import type { FightState } from '../types';

describe('a run through The Hedge', () => {
  function winningFight(health: number, encounterId = 'creep') {
    const start = newRun(1);
    const run = chooseNode(start, nextChoices(start)[0].id);
    const fight = run.fight!;
    run.burdock.health = fight.burdock.health = health;
    fight.encounterId = encounterId;
    fight.foes = [{ ...fight.foes[0], health: 1 }];
    fight.hand = [{ uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
    return fightAction(run, { type: 'play', handIndex: 0, target: { foeUid: fight.foes[0].uid } });
  }

  it('heals exactly the post-fight amount after a normal win', () => {
    const result = winningFight(10);
    expect(POST_FIGHT_HEAL).toBeGreaterThan(0);
    expect(result.burdock.health).toBe(10 + POST_FIGHT_HEAL);
    expect(result.screen.type === 'reward' && result.screen.healthRecovered).toBe(POST_FIGHT_HEAL);
  });

  it('caps post-fight healing at Burdock’s maximum health', () => {
    const result = winningFight(24);
    expect(result.screen.type).toBe('reward');
    expect(result.burdock.health).toBe(result.burdock.maxHealth);
    expect(result.screen.type === 'reward' && result.screen.healthRecovered).toBe(0);
  });

  it('does not heal after a defeat', () => {
    const start = newRun(1);
    const run = chooseNode(start, nextChoices(start)[0].id);
    run.burdock.health = run.fight!.burdock.health = 1;
    const result = fightAction(run, { type: 'endTurn' });
    expect(result.screen.type).toBe('defeat');
    expect(result.burdock.health).toBe(0);
  });

  it('does not heal after a boss victory', () => {
    const result = winningFight(10, 'glintsHoard');
    expect(result.screen.type).toBe('victory');
    expect(result.burdock.health).toBe(10);
  });
  it('reports seeded balance measurements', () => {
    const stats = balanceStats();
    console.log('Balance statistics (120 runs):');
    console.table({
      'Wins / runs': `${stats.wins} / ${stats.runs} (${(100 * stats.wins / stats.runs).toFixed(1)}%)`,
      'Losses by encounter': JSON.stringify(stats.lossesByEncounter),
      'Average boss entry health': stats.avgBurdockHealthAtBoss.toFixed(2),
      'Average turns by encounter': JSON.stringify(stats.avgTurnsByEncounter),
      'Hazelnuts earned': stats.hazelnutsEarned,
      'Hazelnuts spent': stats.hazelnutsSpent,
    });
    expect(stats.wins + Object.values(stats.lossesByEncounter).reduce((a, b) => a + b, 0)).toBe(stats.runs);
  });
  it('starts with the ten-card deck and full health', () => {
    const run = newRun(5);
    expect(run.deck.map((c) => c.defId)).toEqual(STARTING_DECK);
    expect(run.deck).toHaveLength(10);
    expect(run.burdock.health).toBe(24);
  });

  it('builds the same map from the same seed', () => {
    expect(newRun(11).map).toEqual(newRun(11).map);
  });

  it('puts exactly three fights and a boss on every path', () => {
    for (let seed = 0; seed < 25; seed++) {
      const map = newRun(seed).map;
      const cols = [0, 1, 2, 3, 4].map((c) => map.filter((n) => n.col === c));
      expect(cols[0].every((n) => n.kind === 'fight')).toBe(true);
      expect(cols[1].every((n) => n.kind === 'fight')).toBe(true);
      expect(cols[2].every((n) => ['lostFound', 'rest', 'trader'].includes(n.kind))).toBe(true);
      expect(cols[3].every((n) => n.kind === 'fight')).toBe(true);
      expect(cols[4].map((n) => n.kind)).toEqual(['boss']);
    }
  });

  it('only lets you move to the next column', () => {
    const run = newRun(3);
    expect(nextChoices(run).every((n) => n.col === 0)).toBe(true);
    expect(() => chooseNode(run, 'c4r0')).toThrow();
  });

  it('adds a drafted card and lets a rest improve one', () => {
    let run = newRun(4);
    run = { ...run, screen: { type: 'reward', nodeId: 'c0r0', choices: ['wick', 'forage', 'gust'], hazelnuts: 10 } };
    run = takeCard(run, 'wick');
    expect(run.deck).toHaveLength(11);
    run = { ...run, screen: { type: 'rest', nodeId: 'c2r0' } };
    run = restUpgrade(run, run.deck[0].uid);
    expect(run.deck[0].upgraded).toBe(true);
  });

  it('conserves cards through every bot fight action', () => {
    const allCards = (state: FightState) => [
      ...state.drawPile, ...state.hand, ...state.discard,
      ...state.allies.flatMap(a => [a.card, ...(a.gear ? [a.gear] : []), ...(a.burrowed ? [a.burrowed.card] : [])]),
    ].map(card => card.uid).sort();
    let actions = 0;
    let burrows = 0;
    for (let seed = 1; seed <= 120; seed++) {
      botRun(newRun(seed), 2000, undefined, undefined, (before, after) => {
        actions++;
        if (after.allies.some(a => a.burrowed)) burrows++;
        for (const ally of after.allies) {
          expect(ally.burrowed?.burrowed).toBeFalsy();
          expect(ally.burrowed?.gear).toBeFalsy();
        }
        const cards = allCards(after);
        expect(new Set(cards).size).toBe(cards.length);
        expect(cards).toEqual(allCards(before));
        const slots = after.allies.map(a => `${a.layer}:${a.slot}`);
        expect(new Set(slots).size).toBe(slots.length);
        const uids = [...after.allies.map(a => a.uid), ...after.foes.map(f => f.uid)];
        expect(new Set(uids).size).toBe(uids.length);
        expect(after.allies.every(a => a.health > 0)).toBe(true);
      });
    }
    expect(actions).toBeGreaterThan(120);
    expect(burrows).toBeGreaterThan(0);
  });

  it('retains a burrowed card in the deck after victory', () => {
    const start = newRun(1);
    const delve = { uid: 'test-delve', defId: 'delve', upgraded: false };
    start.deck.push(delve);
    const run = chooseNode(start, nextChoices(start)[0].id);
    let fight = run.fight!;
    const host = fight.hand.find(c => c.defId === 'fennick')!;
    fight.hand = [host, delve, { uid: 'test-acorn', defId: 'thrownAcorn', upgraded: false }];
    fight.drawPile = fight.drawPile.filter(c => c.uid !== host.uid && c.uid !== delve.uid);
    fight.acorns = 10;
    fight = playCard(fight, 0);
    fight = playCard(fight, 0, { allyUid: fight.allies[0].uid });
    fight.foes = [{ ...fight.foes[0], health: 1 }];
    run.fight = fight;
    const won = fightAction(run, { type: 'play', handIndex: 0, target: { foeUid: fight.foes[0].uid } });
    expect(won.screen.type).toBe('reward');
    expect(won.deck.filter(c => c.uid === delve.uid)).toHaveLength(1);
    expect(won.fight!.allies[0].burrowed?.card.uid).toBe(delve.uid);
  });

  it('replays health changes on every turn of seeded bot fights', () => {
    let turns = 0;
    let emergences = 0;
    const verify = (before: FightState, after: FightState) => {
      turns++;
      const health = new Map<string, number>([
        ['burdock', before.burdock.health],
        ...before.allies.map((a): [string, number] => [a.uid, a.health]),
        ...before.foes.map((f): [string, number] => [f.uid, f.health]),
      ]);
      for (const event of after.lastTurnEvents!) {
        if (event.kind === 'emerge') emergences++;
        if (event.shown !== undefined && event.text) expect(event.text).toMatch(new RegExp(`\\b${event.shown}\\b`));
        if (event.amount !== undefined && event.target) {
          health.set(event.target, (health.get(event.target) ?? 0) + event.amount);
        }
        if (event.kind === 'knockout' || event.kind === 'drivenOff') health.delete(event.target!);
      }
      expect(health.get('burdock')).toBe(after.burdock.health);
      expect([...health.keys()].sort()).toEqual(['burdock', ...after.allies.map(a => a.uid), ...after.foes.map(f => f.uid)].sort());
      for (const creature of [...after.allies, ...after.foes]) expect(health.get(creature.uid)).toBe(creature.health);
    };
    for (let seed = 1; seed <= 120; seed++) botRun(newRun(seed), 2000, verify);
    expect(turns).toBeGreaterThan(120);
    let fight = chooseNode(newRun(1), nextChoices(newRun(1))[0].id).fight!;
    fight.hand = [{ uid: 'host', defId: 'fennick', upgraded: false }, { uid: 'hidden', defId: 'delve', upgraded: false }];
    fight.acorns = 10;
    fight = playCard(fight, 0, { layer: 'floor' });
    fight = playCard(fight, 0, { allyUid: fight.allies[0].uid });
    fight.allies[0].health = 1;
    fight.foes.forEach(f => { f.health = 30; f.attack = 3; });
    verify(fight, endTurn(fight));
    expect(emergences).toBeGreaterThan(0);
  });

  it('every bot run ends in victory or defeat, never stuck', () => {
    let wins = 0;
    const runs = 120;
    for (let seed = 1; seed <= runs; seed++) {
      const end = botRun(newRun(seed));
      expect(['victory', 'defeat']).toContain(end.screen.type);
      if (end.screen.type === 'victory') wins++;
    }
    // A greedy bot should win some runs and lose some. If this drifts, the balance moved.
    console.log(`bot win rate: ${wins}/${runs}`);
    expect(wins).toBeGreaterThan(0);
  });
});
