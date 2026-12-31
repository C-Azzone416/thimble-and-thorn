import { botRun, type Areas, type BotStrategy } from './bot';
import { AREAS, areaFor, newHouseRun, newRun, newWildwoodRun } from './run';

/** Totals cover all runs; fight lengths include wins and losses. Seeds start at 1. */
export function balanceStats(seeds = 120, options: BotStrategy & { areas: Areas; start?: 'wildwood' | 'house'; firstSeed?: number } = { areas: 'hedge' }) {
  let wins = 0, bossHealth = 0, bossVisits = 0, hazelnutsEarned = 0, hazelnutsSpent = 0;
  let wildwoodReached = 0;
  const restChoices = { heal: 0, improve: 0, remove: 0 };
  let paidRemovals = 0, skippedCards = 0;
  const endHazelnuts: { seed: number; won: boolean; hazelnuts: number }[] = [];
  /** By act: runs that reached it, runs that beat its boss, and Burdock's health on reaching that boss. */
  const acts = [1, 2, 3].map(act => ({ act, reached: 0, won: 0, bossArrivals: [] as number[] }));
  const morelArrivalHealth: number[] = [];
  const wildwoodLossesByEncounter: Record<string, number> = {};
  const lossesByEncounter: Record<string, number> = {};
  const turns: Record<string, { total: number; fights: number; healthLost: number }> = {};
  let firstPath: string | undefined, pathsDifferentFromFirst = 0;
  const first = options.firstSeed ?? 1;
  for (let seed = first; seed < first + seeds; seed++) {
    let fightTurns = 0, entryHealth = 0;
    const path: string[] = [];
    const end = botRun(({ wildwood: newWildwoodRun, house: newHouseRun, hedge: newRun })[options.start ?? 'hedge'](seed), 2000, () => { fightTurns++; }, (before, after) => {
      if (before.screen.type === 'map') {
        const node = before.map.find(n => n.id === after.path[after.path.length - 1]);
        if (node) path.push(`${before.area}:${node.kind}:${node.encounterId ?? ''}`);
      }
      if (before.screen.type === 'rest' && after.screen.type === 'map') {
        if (after.deck.length < before.deck.length) restChoices.remove++;
        else if (after.deck.some((c, i) => c.upgraded !== before.deck[i]?.upgraded)) restChoices.improve++;
        else restChoices.heal++;
      }
      if (before.screen.type === 'trader' && after.deck.length < before.deck.length) paidRemovals++;
      if (['reward', 'lostFound'].includes(before.screen.type) && after.screen.type === 'map' && after.deck.length === before.deck.length && after.hazelnuts > before.hazelnuts) skippedCards++;
      const delta = after.hazelnuts - before.hazelnuts;
      if (delta > 0) hazelnutsEarned += delta;
      else hazelnutsSpent -= delta;
      if (before.screen.type === 'map' && after.screen.type === 'fight') {
        fightTurns = 0;
        entryHealth = after.fight!.burdock.health;
        if (after.fight!.encounterId === 'morelsRing') morelArrivalHealth.push(entryHealth);
        if (after.fight && after.map.find(n => n.id === after.path[after.path.length - 1])?.kind === 'boss') {
          bossHealth += after.fight.burdock.health;
          acts[areaFor(after).act - 1].bossArrivals.push(after.fight.burdock.health);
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
    const last = areaFor(end).act, from = options.start === 'house' ? 3 : options.start === 'wildwood' ? 2 : 1;
    const finished = end.screen.type === 'victory' || end.screen.type === 'transition';
    for (const act of acts) {
      if (act.act < from || act.act > last) continue;
      act.reached++;
      if (act.act < last || finished) act.won++;
    }
    if (last >= 2) wildwoodReached++;
    const pattern = JSON.stringify(path);
    if (seed === first) firstPath = pattern;
    else if (pattern !== firstPath) pathsDifferentFromFirst++;
    endHazelnuts.push({ seed, won: finished, hazelnuts: end.hazelnuts });
    if (finished) wins++;
    else if (end.screen.type !== 'defeat') throw new Error(`Bot run ${seed} did not finish`);
  }
  const avgTurnsByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.total / data.fights]));
  const appearancesByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.fights]));
  const avgBurdockLostByEncounter = Object.fromEntries(Object.entries(turns).map(([id, data]) => [id, data.healthLost / data.fights]));
  morelArrivalHealth.sort((a, b) => a - b);
  const morelReached = morelArrivalHealth.length;
  const meanHealthAtMorel = morelReached ? morelArrivalHealth.reduce((a, b) => a + b, 0) / morelReached : null;
  const medianHealthAtMorel = morelReached ? (morelArrivalHealth[Math.floor((morelReached - 1) / 2)] + morelArrivalHealth[Math.floor(morelReached / 2)]) / 2 : null;
  const perAct = acts.map(({ bossArrivals, ...act }) => ({ ...act, bossArrivals: bossArrivals.length, meanHealthAtBoss: bossArrivals.length ? bossArrivals.reduce((a, b) => a + b, 0) / bossArrivals.length : null }));
  return { wins, runs: seeds, restChoices, paidRemovals, skippedCards, endHazelnuts, meanEndHazelnuts: endHazelnuts.reduce((n, r) => n + r.hazelnuts, 0) / seeds, acts: perAct, wildwoodReached, morelReached, meanHealthAtMorel, medianHealthAtMorel, wildwoodLossesByEncounter, pathsDifferentFromFirst, lossesByEncounter, appearancesByEncounter, avgBurdockLostByEncounter, avgBurdockHealthAtBoss: bossVisits ? bossHealth / bossVisits : 0, avgTurnsByEncounter, hazelnutsEarned, hazelnutsSpent };
}
