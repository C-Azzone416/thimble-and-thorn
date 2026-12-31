import { it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { generateMap } from '../mapgen';
import { Rng } from '../rng';
it.skipIf(!process.env.STEP1_STUDY)('records the time mix after fork constraints in all acts', () => {
  const rows = [];
  for (const area of ['hedge','wildwood','house'] as const) {
    const counts = {day:0,dawn:0,dusk:0,night:0}; let total = 0;
    for (let seed = 1; seed <= 300; seed++) for (const n of generateMap(area,new Rng(seed))) {
      if (n.col === 0 || n.kind === 'boss') continue;
      counts[n.time]++; total++;
    }
    expect(counts.day).toBeGreaterThan(counts.night);
    rows.push({area,maps:300,total,counts});
  }
  writeFileSync('docs/difficulty/step1-time-mix.json',JSON.stringify(rows,null,2)+'\n');
});
