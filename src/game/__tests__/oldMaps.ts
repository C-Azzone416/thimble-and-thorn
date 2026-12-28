// The fixed maps every run had before random maps, drawing from the RNG as that build did.
// Saved runs keep theirs, so tests of those layouts start here. hedge-maps.json checks the Hedge half.
import { Rng } from '../rng';
import { newRun, newWildwoodRun, type MapNode, type RunState, type StopKind } from '../run';
import { TIMES, type TimeOfDay } from '../types';

function hedgeMap(rng: Rng): MapNode[] {
  const fights = (...ids: string[]) => () => rng.sample(ids, 2).map(encounterId => ({ kind: 'fight' as StopKind, encounterId }));
  const columns: [() => { kind: StopKind; encounterId?: string }[], TimeOfDay?][] = [
    [() => [{ kind: 'fight', encounterId: 'creep' }], 'dawn'],
    [fights('magpieRaid', 'barnRats', 'scatteredThieves')],
    [() => rng.sample(['lostFound', 'rest', 'trader'] as StopKind[], 2).map(kind => ({ kind, encounterId: undefined }))],
    [fights('tangleThief', 'chokedHollow', 'brambleScreen')],
    [() => [{ kind: 'boss', encounterId: 'glintsHoard' }], 'night'],
  ];
  return columns.flatMap(([entries, fixed], col) => entries().map(({ kind, encounterId }, row) =>
    ({ id: `c${col}r${row}`, col, kind, time: fixed ?? rng.pick(TIMES), encounterId })));
}

type Plan = [string, number, NonNullable<MapNode['lane']>, StopKind, string[], (string | number)?];
const WILDWOOD: Plan[] = [
  ['c0r0', 0, 'water', 'fight', ['c1r0', 'c1r1'], 'mossyHollow'],
  ['c1r0', 1, 'boardwalk', 'fight', ['c2r0'], 0],
  ['c1r1', 1, 'reed', 'fight', ['c2r1'], 1],
  ['c2r0', 2, 'boardwalk', 'trader', ['c3r0', 'c3r1']],
  ['c2r1', 2, 'reed', 'lostFound', ['c3r1', 'c3r2']],
  ['c3r0', 3, 'boardwalk', 'rest', ['c4r0', 'c4r1']],
  ['c3r1', 3, 'water', 'fight', ['c4r0', 'c4r1'], 'sunkenHollow'],
  ['c3r2', 3, 'reed', 'rest', ['c4r0', 'c4r1']],
  ['c4r0', 4, 'boardwalk', 'fight', ['c5r0'], 2],
  ['c4r1', 4, 'reed', 'lostFound', ['c5r0']],
  ['c5r0', 5, 'water', 'boss', [], 'morelsRing'],
];

function wildwoodMap(rng: Rng): MapNode[] {
  const pool = rng.shuffle(['sporeRing', 'beetleWall', 'weaselRun']);
  return WILDWOOD.map(([id, col, lane, kind, next, fight]) => ({
    id, col, lane, kind,
    time: col === 0 ? 'dawn' : kind === 'boss' ? 'night' : rng.pick(TIMES),
    ...(fight === undefined ? {} : { encounterId: typeof fight === 'number' ? pool[fight] : fight }),
    next: [...next],
  }));
}

function withMap(run: RunState, build: (rng: Rng) => MapNode[]): RunState {
  const rng = new Rng(run.seed);
  run.map = build(rng);
  run.rng = rng.state;
  return run;
}

export const oldRun = (seed: number) => withMap(newRun(seed), hedgeMap);
export const oldWildwoodRun = (seed: number) => withMap(newWildwoodRun(seed), wildwoodMap);
