// Opt-in light measurement harness, never touches saved games.
import { it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { botRun, botTurn, type BotStrategy } from '../bot';
import { newRun, newWildwoodRun, newHouseRun, chooseNode, areaFor } from '../run';
import { ENCOUNTERS } from '../enemies';
import { TIMES } from '../types';

it.skipIf(!process.env.DIFFICULTY_STUDY)('measures seeded runs and fixed representative decks', () => {
  const n = Number(process.env.STUDY_SEEDS ?? 80);
  const result: Record<string, unknown> = {};
  for (const player of ['greedy', 'lookahead'] as const) {
    const routes = [];
    for (const route of (process.env.STUDY_FIXED_ONLY ? [] : ['safe', 'random', 'risky']) as ('safe' | 'random' | 'risky')[]) {
      let wins = 0;
      const reached = [0, 0, 0], beat = [0, 0, 0];
      const costs: Record<string, { n: number; health: number; creatures: number; turns: number; deck: number }> = {};
      for (let seed = 1; seed <= n; seed++) {
        let health = 0, creatures = 0, turns = 0, deck = 0;
        const end = botRun(newRun(seed), 2000, () => turns++, (a, b) => {
          if (a.screen.type === 'map' && b.screen.type === 'fight') {
            health = b.fight!.burdock.health; creatures = 0; turns = 0; deck = b.deck.length;
          }
          if (a.screen.type === 'fight' && b.screen.type !== 'fight') {
            const node = b.map.find(x => x.id === b.path.at(-1))!;
            const key = `${areaFor(b).act}:${node.kind === 'boss' ? 'boss' : node.col}:${b.fight!.encounterId}`;
            const c = costs[key] ??= { n: 0, health: 0, creatures: 0, turns: 0, deck: 0 };
            c.n++; c.health += health - b.fight!.burdock.health; c.creatures += creatures; c.turns += turns; c.deck += deck;
          }
        }, (a, b) => {
          creatures += a.allies.filter(x => !b.allies.some(y => y.uid === x.uid)).length;
        }, 'all', { player, route });
        expect(['victory', 'defeat']).toContain(end.screen.type);
        const act = areaFor(end).act;
        for (let i = 0; i < act; i++) { reached[i]++; if (i < act - 1 || end.screen.type === 'victory') beat[i]++; }
        if (end.screen.type === 'victory') wins++;
      }
      routes.push({ route, runs: n, wins, reached, beat, costs });
    }
    // Same unchanging representative deck within each act, full 24 health. No rewards or healing between samples.
    const fixed = [];
    for (const [i, start] of [newRun, newWildwoodRun, newHouseRun].entries()) {
      const ids = Object.keys(ENCOUNTERS).filter(id => i === 0 ? !ENCOUNTERS[id].house && !['mossyHollow','sporeRing','beetleWall','weaselRun','sunkenHollow','morelsRing'].includes(id) : i === 1 ? ['mossyHollow','sporeRing','beetleWall','weaselRun','sunkenHollow','morelsRing'].includes(id) : ENCOUNTERS[id].house);
      for (const id of ids) {
        let health = 0, creatures = 0, turns = 0, won = 0;
        const samples = Math.min(n, 40);
        for (let seed = 1; seed <= samples; seed++) {
          const run = start(seed);
          run.map = [{ id: 'study', col: 0, kind: 'fight', encounterId: id, time: TIMES[(seed - 1) % 4] }];
          let fight = chooseNode(run, 'study');
          for (let t = 0; t < 80 && fight.screen.type === 'fight'; t++) fight = botTurn(fight, () => turns++, (a,b) => { creatures += a.allies.filter(x => !b.allies.some(y => y.uid === x.uid)).length; }, { player } as BotStrategy);
          expect(fight.screen.type).not.toBe('fight');
          health += 24 - fight.fight!.burdock.health;
          if (fight.screen.type !== 'defeat') won++;
        }
        fixed.push({ act: i + 1, id, samples, health: health / samples, creatures: creatures / samples, turns: turns / samples, won });
      }
    }
    result[player] = { routes, fixed };
  }
  writeFileSync(`docs/difficulty/${process.env.DIFFICULTY_STUDY}.json`, JSON.stringify(result, null, 2) + '\n');
}, 120000);
