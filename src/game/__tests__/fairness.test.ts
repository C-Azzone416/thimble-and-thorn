import { describe, it } from 'vitest';
import { balanceStats } from '../balance';

declare const process: { env: { FAIRNESS?: string } };

// Run explicitly under the heavy-job lock: FAIRNESS=1 npx vitest run --reporter=verbose src/game/__tests__/fairness.test.ts
const fairness = process.env.FAIRNESS === '1' ? describe : describe.skip;
fairness('fairness measurements', () => {
  it('reports 1000 seeds per strategy', () => {
    const scenarios = [
      ['Hedge only', { areas: 'hedge' as const }],
      ['Both areas (normal)', { areas: 'both' as const, pouch: 'take' as const }],
      ['Both areas without Volley', { areas: 'both' as const, volley: 'never' as const, pouch: 'take' as const }],
      ['Both areas without pouch', { areas: 'both' as const, pouch: 'never' as const }],
      ['Both areas without Volley or pouch', { areas: 'both' as const, volley: 'never' as const, pouch: 'never' as const }],
      ['Debug Wildwood start', { areas: 'both' as const, pouch: 'take' as const, debugWildwood: true }],
    ] as const;
    for (const [name, options] of scenarios) {
      const result = balanceStats(1000, options);
      const losses = result.runs - result.wins;
      const shares = Object.entries(result.lossesByEncounter).map(([id, count]) => `${id}: ${(100 * count / losses).toFixed(1)}% (${count})`);
      const wildLosses = Object.values(result.wildwoodLossesByEncounter).reduce((sum, count) => sum + count, 0);
      const wildShares = Object.entries(result.wildwoodLossesByEncounter).map(([id, count]) => `${id}: ${(100 * count / wildLosses).toFixed(1)}% (${count})`);
      console.log(`${name}: wins ${(100 * result.wins / result.runs).toFixed(1)}% (${result.wins}/${result.runs}); paths differing from seed 1: ${(100 * result.pathsDifferentFromFirst / result.runs).toFixed(1)}%\n  Loss share: ${shares.join(', ') || 'none'}\n  Wildwood: ${result.wildwoodReached ? `${(100 * result.wins / result.wildwoodReached).toFixed(1)}% (${result.wins}/${result.wildwoodReached})` : 'not reached'}; loss share: ${wildShares.join(', ') || 'none'}`);
    }
  }, 600_000);
});
