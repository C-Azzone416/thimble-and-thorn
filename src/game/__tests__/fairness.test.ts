import { describe, it } from 'vitest';
import { balanceStats } from '../balance';

declare const process: { env: { FAIRNESS?: string; FAIRNESS_ONLY?: string; FAIRNESS_ROUTES?: string } };

// Run explicitly under the heavy-job lock: FAIRNESS=1 npx vitest run --reporter=verbose src/game/__tests__/fairness.test.ts
const fairness = process.env.FAIRNESS === '1' ? describe : describe.skip;
fairness('fairness measurements', () => {
  // FAIRNESS_ONLY picks the scenarios whose name contains it, so parts can run side by side.
  it('reports 1000 seeds per strategy', () => {
    const scenarios = [
      ['Hedge only', { areas: 'hedge' as const }],
      ['Both areas (normal)', { areas: 'both' as const, pouch: 'take' as const }],
      ['Both areas without Volley', { areas: 'both' as const, volley: 'never' as const, pouch: 'take' as const }],
      ['Both areas without pouch', { areas: 'both' as const, pouch: 'never' as const }],
      ['Both areas without Volley or pouch', { areas: 'both' as const, volley: 'never' as const, pouch: 'never' as const }],
      ['Debug Wildwood start', { areas: 'both' as const, pouch: 'take' as const, start: 'wildwood' as const }],
      ['All three acts (normal)', { areas: 'all' as const, pouch: 'take' as const }],
      ['All three acts without Volley', { areas: 'all' as const, volley: 'never' as const, pouch: 'take' as const }],
      ['All three acts without pouch', { areas: 'all' as const, pouch: 'never' as const }],
      ['All three acts without house cards', { areas: 'all' as const, pouch: 'take' as const, houseCards: 'never' as const }],
      ['Debug house start', { areas: 'all' as const, pouch: 'take' as const, start: 'house' as const }],
    ] as const;
    const routes = process.env.FAIRNESS_ROUTES === '1' ? ['first', 'safe', 'risky', 'random', 'sunken-only'] as const : process.env.FAIRNESS_ROUTES === 'final' ? ['first', 'safe', 'sunken-only', 'risky'] as const : process.env.FAIRNESS_ROUTES === 'sunken-only' ? ['sunken-only'] as const : ['first'] as const;
    for (const [name, options] of scenarios.filter(([name]) => name.includes(process.env.FAIRNESS_ONLY ?? ''))) for (const route of routes) {
      const result = balanceStats(1000, { ...options, route });
      const losses = result.runs - result.wins;
      const shares = Object.entries(result.lossesByEncounter).map(([id, count]) => `${id}: ${(100 * count / losses).toFixed(1)}% (${count})`);
      const wildLosses = Object.values(result.wildwoodLossesByEncounter).reduce((sum, count) => sum + count, 0);
      const wildShares = Object.entries(result.wildwoodLossesByEncounter).map(([id, count]) => `${id}: ${(100 * count / wildLosses).toFixed(1)}% (${count})`);
      const acts = result.acts.filter(a => a.reached).map(a => `act ${a.act} ${(100 * a.won / a.reached).toFixed(1)}% (${a.won}/${a.reached}, ${a.meanHealthAtBoss?.toFixed(1) ?? '–'} health at its boss)`).join('; ');
      console.log(`${name} [${route}]: wins ${(100 * result.wins / result.runs).toFixed(1)}% (${result.wins}/${result.runs}); paths differing from seed 1: ${(100 * result.pathsDifferentFromFirst / result.runs).toFixed(1)}%\n  By act: ${acts}\n  Loss share: ${shares.join(', ') || 'none'}\n  Wildwood: ${result.wildwoodReached ? `${(100 * result.wins / result.wildwoodReached).toFixed(1)}% (${result.wins}/${result.wildwoodReached})` : 'not reached'}; loss share: ${wildShares.join(', ') || 'none'}\n  Morel arrival: ${result.morelReached ? `mean ${result.meanHealthAtMorel!.toFixed(2)}, median ${result.medianHealthAtMorel!.toFixed(2)} (${result.morelReached} reached)` : 'not reached (0)'}`);
    }
  }, 600_000);
});
