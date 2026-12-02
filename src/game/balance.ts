import { botRun } from './bot';
import { newRun } from './run';

/** Totals cover all runs; fight lengths include wins and losses. Seeds start at 1. */
export function balanceStats(seeds = 120) {
  let wins = 0, bossHealth = 0, bossVisits = 0, hazelnutsEarned = 0, hazelnutsSpent = 0;
  const lossesByEncounter: Record<string, number> = {};
  const turns: Record<string, { total: number; fights: number }> = {};
  for (let seed = 1; seed <= seeds; seed++) {
    let fightTurns = 0;
    const end = botRun(newRun(seed), 2000, () => { fightTurns++; }, (before, after) => {
      const delta = after.hazelnuts - before.hazelnuts;
      if (delta > 0) hazelnutsEarned += delta;
      else hazelnutsSpent -= delta;
      if (before.screen.type === 'map' && after.screen.type === 'fight') {
        fightTurns = 0;
        if (after.fight && after.map.find(n => n.id === after.path[after.path.length - 1])?.kind === 'boss') {
          bossHealth += after.fight.burdock.health;
          bossVisits++;
        }
      }
      if (before.screen.type === 'fight' && after.screen.type !== 'fight' && after.fight) {
        const id = after.fight.encounterId;
        const entry = turns[id] ??= { total: 0, fights: 0 };
        entry.total += fightTurns;
        entry.fights++;
        if (after.screen.type === 'defeat') lossesByEncounter[id] = (lossesByEncounter[id] ?? 0) + 1;
      }
    });
    if (end.screen.type === 'victory') wins++;
    else if (end.screen.type !== 'defeat') throw new Error(`Bot run ${seed} did not finish`);
  }
  const avgTurnsByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.total / data.fights]));
  return { wins, runs: seeds, lossesByEncounter, avgBurdockHealthAtBoss: bossVisits ? bossHealth / bossVisits : 0, avgTurnsByEncounter, hazelnutsEarned, hazelnutsSpent };
}
