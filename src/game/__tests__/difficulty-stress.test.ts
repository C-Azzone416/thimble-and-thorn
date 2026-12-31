import { it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { balanceStats } from '../balance';

it.skipIf(!process.env.DIFFICULTY_STRESS)('checks disjoint seeds and restricted decks across routes', () => {
  const rows = [];
  for (const route of ['safe', 'random', 'risky'] as const) {
    for (const restrictions of [{}, { volley: 'never' as const }, { pouch: 'never' as const }, { houseCards: 'never' as const }]) {
      const stats = balanceStats(80, { areas: 'all', route, ...restrictions, firstSeed: 1001 });
      expect(stats.runs).toBe(80); // balanceStats throws if any run fails to finish.
      rows.push({ route, restrictions, ...stats });
    }
  }
  writeFileSync(process.env.DIFFICULTY_STRESS === 'step1' ? 'docs/difficulty/step1-stress.json' : 'docs/difficulty/stress.json', JSON.stringify(rows, null, 2) + '\n');
}, 60000);
