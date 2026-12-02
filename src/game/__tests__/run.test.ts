import { describe, expect, it } from 'vitest';
import { botRun } from '../bot';
import { chooseNode, newRun, nextChoices, restUpgrade, takeCard } from '../run';
import { STARTING_DECK } from '../cards';

describe('a run through The Hedge', () => {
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
