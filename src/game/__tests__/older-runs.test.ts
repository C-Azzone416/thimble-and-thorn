import { describe, expect, it } from 'vitest';
import { loadRun, newHouseRun, newRun, newWildwoodRun, savedByOlderVersion } from '../run';
import saves040 from './saves-0.4.0.json';
import savesBothAreas from './saves-both-areas.json';
import savesOldHouse from './saves-old-house.json';
import wildwoodMap from './wildwood-9953517-save.json';

// Genuine saves: scripts/generate-historical-saves.mjs plays each older build's own rules. All are from when fights had four rows.
const older = [
  ...[...saves040, ...savesBothAreas, ...savesOldHouse].map(s => [`a ${s.screen} saved by ${s.build}, seed ${s.seed}`, s.raw] as const),
  ['a map saved by 9953517', JSON.stringify(wildwoodMap)] as const,
];

describe('an unfinished run from an older version is set aside', () => {
  it.each(older)('Given %s, when it is loaded, then no part of it opens and it is known to be older', (_name, raw) => {
    expect(loadRun(raw)).toBeNull();
    expect(savedByOlderVersion(raw)).toBe(true);
  });

  it('Given an older run whose rows happen to exist today, when it is loaded, then it is still set aside', () => {
    const raw = JSON.stringify({ ...newRun(42), version: 1 });
    expect(loadRun(raw)).toBeNull();
    expect(savedByOlderVersion(raw)).toBe(true);
  });

  it.each(['', 'broken', 'null', '[]', '{}', '{"version":"1"}', '{"version":99}'])('Given damaged text %j, when it is loaded, then it is declined but not called older', raw => {
    expect(loadRun(raw)).toBeNull();
    expect(savedByOlderVersion(raw)).toBe(false);
  });

  it('Given a run started now in any act, then it is not older', () => {
    for (const run of [newRun(42), newWildwoodRun(42), newHouseRun(42)]) expect(savedByOlderVersion(JSON.stringify(run))).toBe(false);
  });
});
