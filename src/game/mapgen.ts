// Seed-determined route maps for both areas: draw a random shape, roll what each stop is,
// throw the map away if a rule is broken, then nudge the stops off the grid.
import { ENCOUNTERS } from './enemies';
import { Rng } from './rng';
import { TIMES } from './types';
import type { MapNode, StopKind } from './run';

export type MapArea = 'hedge' | 'wildwood';
export const MAP_SIZE = { width: 1000, height: 360 } as const;
export const LANES = ['boardwalk', 'water', 'reed'] as const;
const ROW_Y = [80, 180, 280];

const ENDS = { hedge: ['creep', 'glintsHoard'], wildwood: ['mossyHollow', 'morelsRing'] } as const;
const HEDGE_EARLY = ['magpieRaid', 'barnRats', 'scatteredThieves'];
const HEDGE_LATE = ['tangleThief', 'chokedHollow', 'brambleScreen'];
const WILD_FIGHTS = ['sporeRing', 'beetleWall', 'weaselRun'];
type SideKind = 'lostFound' | 'rest' | 'trader';
const SIDE: SideKind[] = ['lostFound', 'rest', 'trader'];
/** Chance that a stop is a fight (the rest are side stops in equal shares), and of Sunken hollow. */
const ODDS = { hedge: { fight: 0.6, sunken: 0 }, wildwood: { fight: 0.5, sunken: 0.6 } };
/** Fights a route may hold after the opener, and what at least one route of every map stays within. */
export const FIGHTS = { min: 1, max: 3, easiest: 2 };
const ATTEMPTS = 5000;
const LAYOUTS = 8;

const WILD_NAMES: Record<SideKind, string[]> = {
  trader: ['Boardwalk trader', 'Trader', 'Reed trader'],
  lostFound: ['Plank salvage', 'Root salvage', 'Reed salvage'],
  rest: ['Dry platform', 'Mossy stump', 'Reed hollow'],
};
const HEDGE_NAMES: Record<SideKind, string> = { lostFound: 'Lost and found', rest: 'Rest', trader: 'Trader' };

/** The name under a stop that holds no fight. */
export function sideStopName(area: MapArea, kind: SideKind, lane: MapNode['lane']): string {
  return area === 'wildwood' ? WILD_NAMES[kind][LANES.indexOf(lane ?? 'water')] : HEDGE_NAMES[kind];
}

interface Draft { col: number; row: number; kind: StopKind; next: Draft[]; encounterId?: string }

const routesFrom = (n: Draft): Draft[][] => n.next.length ? n.next.flatMap(k => routesFrom(k).map(r => [n, ...r])) : [[n]];

/** Links two neighbouring columns as a staircase: every stop gets a way in and out, and no two lines cross. */
function link(from: Draft[], to: Draft[], rng: Rng) {
  let i = 0, j = 0;
  from[0].next.push(to[0]);
  while (i < from.length - 1 || j < to.length - 1) {
    const canI = i < from.length - 1, canJ = j < to.length - 1;
    // Mostly move both at once: parallel ways, so that a choice closes something off.
    const step = canI && canJ ? rng.pick(['i', 'j', 'both', 'both', 'both']) : canI ? 'i' : 'j';
    if (step !== 'j') i++;
    if (step !== 'i') j++;
    from[i].next.push(to[j]);
  }
}

/** Columns of stops on three rows: one opener, the middle, one boss. */
function shape(area: MapArea, rng: Rng): Draft[][] {
  const middle = area === 'hedge' ? 3 + rng.int(2) : 4;
  const sizes = [1, ...Array.from({ length: middle }, () => rng.pick([1, 2, 2, 2, 3, 3])), 1];
  const cols: Draft[][] = sizes.map((size, col) => {
    const end = col === 0 || col === sizes.length - 1;
    const rows = size === 3 ? [0, 1, 2] : size === 2 ? rng.pick([[0, 1], [1, 2], [0, 2]]) : [end ? 1 : rng.pick([0, 1, 1, 2])];
    return rows.map(row => ({ col, row, kind: 'fight', next: [] }));
  });
  const [opener, boss] = ENDS[area];
  cols[0][0].encounterId = opener;
  Object.assign(cols[cols.length - 1][0], { kind: 'boss', encounterId: boss });
  for (let c = 0; c < cols.length - 1; c++) link(cols[c], cols[c + 1], rng);
  if (rng.int(2) === 0) addShortcut(cols, rng);
  return cols;
}

/** A way along an outside row, past a column that has nothing on that row. */
function addShortcut(cols: Draft[][], rng: Rng) {
  const options: [Draft, Draft][] = [];
  for (let c = 0; c + 2 < cols.length; c++) for (const row of [0, 2]) {
    const a = cols[c].find(n => n.row === row), b = cols[c + 2].find(n => n.row === row);
    // The single first and last stops sit in the middle row; a shortcut may still start or end there.
    const from = a ?? (c === 0 ? cols[0][0] : undefined);
    const to = b ?? (c + 2 === cols.length - 1 ? cols[c + 2][0] : undefined);
    const clear = cols[c + 1].every(n => row === 0 ? n.row > row : n.row < row);
    if (from && to && (a || b) && clear) options.push([from, to]);
  }
  if (!options.length) return;
  const [from, to] = rng.pick(options);
  from.next.push(to);
}

/** Rolls every middle stop. False when the result breaks a rule. */
function fill(area: MapArea, cols: Draft[][], rng: Rng, needTrader: boolean): boolean {
  const odds = ODDS[area];
  const mid = cols.slice(1, -1).flat();
  // No two fights on a map are the same, so fights also run out. The Hedge's later columns are harder.
  const early = rng.shuffle(area === 'hedge' ? HEDGE_EARLY : WILD_FIGHTS);
  const late = area === 'hedge' ? rng.shuffle(HEDGE_LATE) : early;
  for (const n of rng.shuffle(mid)) {
    const encounter = rng.next() < odds.fight ? (n.col <= 2 ? early : late).pop() : undefined;
    n.kind = encounter ? 'fight' : rng.pick(SIDE);
    n.encounterId = encounter;
  }
  if (rng.next() < odds.sunken) {
    // Its wide plate hangs below it. No route runs under the reed row, so it goes there, right of the lane caption.
    const spots = mid.filter(n => n.row === 2 && n.col >= 3);
    if (spots.length) Object.assign(rng.pick(spots), { kind: 'fight', encounterId: 'sunkenHollow' });
  }
  if (mid.every(n => n.kind === 'fight')) return false;
  if (needTrader && !mid.some(n => n.kind === 'trader')) return false;
  if (mid.some(n => n.kind !== 'fight' && n.next.some(k => k.kind === n.kind))) return false;
  const routes = routesFrom(cols[0][0]);
  if (routes.length < 2 || routes.length > 8) return false;
  if (new Set(routes.map(r => r.map(n => n.kind).join())).size < 2) return false;
  const fights = routes.map(r => r.slice(1, -1).filter(n => n.kind === 'fight').length);
  if (fights.some(f => f < FIGHTS.min || f > FIGHTS.max) || Math.min(...fights) > FIGHTS.easiest) return false;
  // Sunken hollow is a detour: there is always a way round it.
  if (routes.every(r => r.some(n => n.encounterId === 'sunkenHollow'))) return false;
  // The first fork closes something off: each way has a stop the other ways never reach.
  const fork = routes[0].find(n => n.next.length > 1);
  if (!fork) return false;
  const reach = fork.next.map(k => new Set(routesFrom(k).flat()));
  return reach.every((set, i) => [...set].some(n => reach.every((other, j) => i === j || !other.has(n))));
}

// ---------- layout ----------

/** Left, top, right, bottom in map units. */
export type Box = [number, number, number, number];
type Placed = Pick<MapNode, 'kind' | 'lane' | 'encounterId'> & { x: number; y: number };

/** The wetland's two lane captions, which stops must leave clear. */
const CAPTIONS: Box[] = [[278, 24, 378, 40], [284, 338, 372, 354]];

/**
 * Generous boxes around what a stop draws: ring, name and time icon (open or not), then the risky plate if any.
 * Keep in step with MapScreen. `crowded` is the middle stop of three in the Wildwood.
 */
export function stopBoxes(area: MapArea, node: Placed, crowded: boolean): Box[] {
  const { x, y, kind, lane, encounterId } = node;
  const r = kind === 'boss' ? 26 : 21;
  const name = encounterId ? ENCOUNTERS[encounterId].name : sideStopName(area, kind as SideKind, lane);
  const half = (name.length * 8.2 + 8) / 2;
  const icon: Box = area === 'hedge' ? [x - 10, y - r - 29, x + 10, y - r - 5]
    : crowded ? [x - r - 38, y - 12, x - r - 14, y + 12]
    // The risky plate takes the space below, so that stop's icon goes above wherever it is.
    : lane === 'reed' && !(encounterId && ENCOUNTERS[encounterId].rewardLabel) ? [x - 12, y + r + 24, x + 12, y + r + 54]
    : [x - 12, y - r - 36, x + 12, y - r - 7];
  const boxes: Box[] = [[x - r - 7, y - r - 7, x + r + 7, y + r + 7], [x - half, y + r + 11, x + half, y + r + 30], icon];
  if (encounterId && ENCOUNTERS[encounterId].rewardLabel) boxes.push([x - 132, y + 29, x + 132, y + 71]);
  return boxes;
}

export const boxesOverlap = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Half the drawn width of a route: rails and reed waves reach past the curve itself. */
export const LINE_HALF = 8;
export const widen = ([l, t, r, b]: Box): Box => [l - LINE_HALF, t - LINE_HALF, r + LINE_HALF, b + LINE_HALF];

/** Does the drawn line from a to b run through the box? Same curve as MapScreen: cross lanes are straight. */
export function lineHits(area: MapArea, a: Placed, b: Placed, box: Box): boolean {
  const bend = area === 'hedge' || (a.lane === b.lane && a.lane !== 'water') ? 70 : 0;
  for (let i = 1; i < 60; i++) {
    const t = i / 60, u = 1 - t;
    const x = u * u * u * a.x + 3 * u * u * t * (a.x + bend) + 3 * u * t * t * (b.x - bend) + t * t * t * b.x;
    const y = (u * u * u + 3 * u * u * t) * a.y + (3 * u * t * t + t * t * t) * b.y;
    if (x > box[0] && x < box[2] && y > box[1] && y < box[3]) return true;
  }
  return false;
}

/** Positions with nothing overlapping and every route line in the clear, or null. */
function layout(area: MapArea, cols: Draft[][], rng: Rng): Map<Draft, Placed> | null {
  const at = new Map<Draft, Placed>();
  const taken: Box[] = area === 'wildwood' ? [...CAPTIONS] : [];
  const [left, step] = cols.length === 6 ? [70, 172] : [90, 205];
  const nodes = cols.flat();
  for (const n of nodes) {
    const end = n.col === 0 || n.col === cols.length - 1;
    let spot: Placed | undefined;
    for (let tries = 0; tries < 12 && !spot; tries++) {
      const calm = tries >= 8; // give up on the nudge and use the grid point
      const node: Placed = {
        kind: n.kind, encounterId: n.encounterId, lane: LANES[n.row],
        x: left + step * n.col + (end || calm ? 0 : rng.int(45) - 22),
        y: ROW_Y[n.row] + (calm ? 0 : rng.int(29) - 14),
      };
      const boxes = stopBoxes(area, node, area === 'wildwood' && n.row === 1 && cols[n.col].length === 3);
      const outside = boxes.some(b => b[0] < 2 || b[1] < 3 || b[2] > MAP_SIZE.width - 2 || b[3] > MAP_SIZE.height - 2);
      if (outside || boxes.some(a => taken.some(b => boxesOverlap(a, b)))) continue;
      taken.push(...boxes);
      spot = node;
    }
    if (!spot) return null;
    at.set(n, spot);
  }
  const drawn = nodes.map(n => ({ n, boxes: stopBoxes(area, at.get(n)!, area === 'wildwood' && n.row === 1 && cols[n.col].length === 3) }));
  // A line may not run behind another stop's ring or name, nor behind any time icon or risky plate, its own ends' included.
  const blocked = nodes.some(a => a.next.some(b => drawn.some(({ n, boxes }) => boxes.some((box, i) =>
    (i >= 2 || (n !== a && n !== b)) && lineHits(area, at.get(a)!, at.get(b)!, i >= 2 ? widen(box) : box)))));
  return blocked ? null : at;
}

function attempt(area: MapArea, rng: Rng, needTrader: boolean): MapNode[] | null {
  for (let tries = 0; tries < ATTEMPTS; tries++) {
    const cols = shape(area, rng);
    if (!fill(area, cols, rng, needTrader)) continue;
    // Nudge the same map again before giving it up, so that hard-to-place stops are not rolled away.
    let at: Map<Draft, Placed> | null = null;
    for (let nudges = 0; nudges < LAYOUTS && !at; nudges++) at = layout(area, cols, rng);
    if (!at) continue;
    // The number after r counts stops down a column, so the first and last stop are always r0.
    const id = (n: Draft) => `c${n.col}r${cols[n.col].indexOf(n)}`;
    return cols.flat().map(n => ({
      id: id(n), col: n.col, lane: LANES[n.row], kind: n.kind,
      time: n.col === 0 ? 'dawn' : n.kind === 'boss' ? 'night' : rng.pick(TIMES),
      ...(n.encounterId ? { encounterId: n.encounterId } : {}),
      next: n.next.map(id), x: at.get(n)!.x, y: at.get(n)!.y,
    }));
  }
  return null;
}

/**
 * A map for one area. Takes exactly one draw from `rng`, however many tries it needs, so that
 * later fights and rewards do not depend on the generator. `needTrader` asks for at least one.
 */
export function generateMap(area: MapArea, rng: Rng, needTrader = false): MapNode[] {
  const own = new Rng(rng.int(2 ** 31));
  // If every try fails, start over from a fixed seed. No seed tried has needed this, so no test runs it.
  return attempt(area, own, needTrader) ?? attempt(area, new Rng(1), needTrader)!;
}
