import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { balanceStats } from '../balance';
it.skipIf(!process.env.STEP1_STUDY)('reports both players, money, choices and removals', () => {
  const rows = [];
  for (const player of ['greedy','lookahead'] as const) for (const route of ['safe','random','risky'] as const) {
    rows.push({player,route,...balanceStats(Number(process.env.STUDY_SEEDS ?? 60),{areas:'all',player,route})});
  }
  writeFileSync(`docs/difficulty/step1-${process.env.STEP1_STUDY}.json`,JSON.stringify(rows,null,2)+'\n');
},120000);
