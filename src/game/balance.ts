import { botRun, type BotStrategy } from './bot';
import { AREAS, newRun, newWildwoodRun } from './run';

/** Totals cover all runs; fight lengths include wins and losses. Seeds start at 1. */
export function balanceStats(seeds = 120, options: BotStrategy & { areas: 'hedge' | 'both'; debugWildwood?: boolean } = { areas: 'hedge' }) {
  let wins = 0, bossHealth = 0, bossVisits = 0, hazelnutsEarned = 0, hazelnutsSpent = 0;
  let wildwoodReached = 0;
  const morelArrivalHealth: number[] = [];
  const wildwoodLossesByEncounter: Record<string, number> = {};
  const lossesByEncounter: Record<string, number> = {};
  const turns: Record<string, { total: number; fights: number; healthLost: number }> = {};
  let firstPath: string | undefined, pathsDifferentFromFirst = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    let fightTurns = 0, entryHealth = 0;
    const path: string[] = [];
    const end = botRun(options.debugWildwood ? newWildwoodRun(seed) : newRun(seed), 2000, () => { fightTurns++; }, (before, after) => {
      if (before.screen.type === 'map') {
        const node = before.map.find(n => n.id === after.path[after.path.length - 1]);
        if (node) path.push(`${before.area}:${node.kind}:${node.encounterId ?? ''}`);
      }
      const delta = after.hazelnuts - before.hazelnuts;
      if (delta > 0) hazelnutsEarned += delta;
      else hazelnutsSpent -= delta;
      if (before.screen.type === 'map' && after.screen.type === 'fight') {
        fightTurns = 0;
        entryHealth = after.fight!.burdock.health;
        if (after.fight!.encounterId === 'morelsRing') morelArrivalHealth.push(entryHealth);
        if (after.fight && after.map.find(n => n.id === after.path[after.path.length - 1])?.kind === 'boss') {
          bossHealth += after.fight.burdock.health;
          bossVisits++;
        }
      }
      if (before.screen.type === 'fight' && after.screen.type !== 'fight' && after.fight) {
        const id = after.fight.encounterId;
        const entry = turns[id] ??= { total: 0, fights: 0, healthLost: 0 };
        entry.total += fightTurns;
        entry.fights++;
        // The fight's own Burdock health, before any post-fight heal.
        entry.healthLost += entryHealth - after.fight.burdock.health;
        if (after.screen.type === 'defeat') {
          lossesByEncounter[id] = (lossesByEncounter[id] ?? 0) + 1;
          if (before.area === AREAS.wildwood.name) wildwoodLossesByEncounter[id] = (wildwoodLossesByEncounter[id] ?? 0) + 1;
        }
      }
    }, undefined, options.areas, options);
    if (end.area === AREAS.wildwood.name) wildwoodReached++;
    const pattern = JSON.stringify(path);
    if (seed === 1) firstPath = pattern;
    else if (pattern !== firstPath) pathsDifferentFromFirst++;
    if (end.screen.type === 'victory' || (options.areas === 'hedge' && end.screen.type === 'transition')) wins++;
    else if (end.screen.type !== 'defeat') throw new Error(`Bot run ${seed} did not finish`);
  }
  const avgTurnsByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.total / data.fights]));
  const appearancesByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.fights]));
  const avgBurdockLostByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.healthLost / data.fights]));
  morelArrivalHealth.sort((a, b) => a - b);
  const morelReached = morelArrivalHealth.length;
  const meanHealthAtMorel = morelReached ? morelArrivalHealth.reduce((a, b) => a + b, 0) / morelReached : null;
  const medianHealthAtMorel = morelReached ? (morelArrivalHealth[Math.floor((morelReached - 1) / 2)] + morelArrivalHealth[Math.floor(morelReached / 2)]) / 2 : null;
  return { wins, runs: seeds, wildwoodReached, morelReached, meanHealthAtMorel, medianHealthAtMorel, wildwoodLossesByEncounter, pathsDifferentFromFirst, lossesByEncounter, appearancesByEncounter, avgBurdockLostByEncounter, avgBurdockHealthAtBoss: bossVisits ? bossHealth / bossVisits : 0, avgTurnsByEncounter, hazelnutsEarned, hazelnutsSpent };
}
