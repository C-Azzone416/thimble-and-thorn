// The fixed maps every run had before random maps. Saved runs keep theirs, so they must still work.
import hedge from './hedge-maps.json';
import { newRun, newWildwoodRun, type MapNode, type RunState } from '../run';

const stop = (id: string, col: number, lane: NonNullable<MapNode['lane']>, kind: MapNode['kind'], next: string[], encounterId?: string): MapNode =>
  ({ id, col, lane, kind, next, time: col === 0 ? 'dawn' : kind === 'boss' ? 'night' : 'day', ...(encounterId ? { encounterId } : {}) });

const WILDWOOD: MapNode[] = [
  stop('c0r0', 0, 'water', 'fight', ['c1r0', 'c1r1'], 'mossyHollow'),
  stop('c1r0', 1, 'boardwalk', 'fight', ['c2r0'], 'sporeRing'),
  stop('c1r1', 1, 'reed', 'fight', ['c2r1'], 'beetleWall'),
  stop('c2r0', 2, 'boardwalk', 'trader', ['c3r0', 'c3r1']),
  stop('c2r1', 2, 'reed', 'lostFound', ['c3r1', 'c3r2']),
  stop('c3r0', 3, 'boardwalk', 'rest', ['c4r0', 'c4r1']),
  stop('c3r1', 3, 'water', 'fight', ['c4r0', 'c4r1'], 'sunkenHollow'),
  stop('c3r2', 3, 'reed', 'rest', ['c4r0', 'c4r1']),
  stop('c4r0', 4, 'boardwalk', 'fight', ['c5r0'], 'weaselRun'),
  stop('c4r1', 4, 'reed', 'lostFound', ['c5r0']),
  stop('c5r0', 5, 'water', 'boss', [], 'morelsRing'),
];

export const oldWildwoodRun = (seed: number): RunState => ({ ...newWildwoodRun(seed), map: structuredClone(WILDWOOD) });

/** A captured Hedge map that has a trader. */
export const oldHedgeRun = (seed: number): RunState =>
  ({ ...newRun(seed), map: structuredClone(hedge.find(h => h.map.some(n => n.kind === 'trader'))!.map) as MapNode[] });
