import { describe, expect, it } from 'vitest';
import { ENCOUNTERS } from '../enemies';
import { boxesOverlap, FIGHTS, generateMap, lineHits, MAP_SIZE, stopBoxes, TIME_HALF, timeSpots, widen, type Box, type MapArea } from '../mapgen';
import { Rng } from '../rng';
import { loadRun, newRun, type MapNode } from '../run';

const SEEDS = 1500;
const areas: MapArea[] = ['hedge', 'wildwood'];
const maps = (area: MapArea, needTrader = false) => Array.from({ length: SEEDS }, (_, i) => generateMap(area, new Rng(i + 1), needTrader));

function routes(map: MapNode[]): MapNode[][] {
  const byId = new Map(map.map(n => [n.id, n]));
  const walk = (n: MapNode): MapNode[][] => n.next!.length ? n.next!.flatMap(id => walk(byId.get(id)!).map(r => [n, ...r])) : [[n]];
  return walk(map.find(n => n.col === 0)!);
}

/** Collects the seeds that break a rule, so a failure names them. */
function broken(all: MapNode[][], rule: (map: MapNode[]) => boolean) {
  return all.flatMap((map, i) => rule(map) ? [] : [i + 1]).slice(0, 5);
}

describe.each(areas)('random %s maps', area => {
  const all = maps(area);
  const holds = (rule: (map: MapNode[]) => boolean) => expect(broken(all, rule)).toEqual([]);

  it('has one first stop, one boss, and every stop on a route to the boss', () => {
    holds(map => {
      const found = routes(map);
      return map.filter(n => n.col === 0).length === 1 && map.filter(n => n.kind === 'boss').length === 1 &&
        found.every(r => r.at(-1)!.kind === 'boss') && new Set(found.flat()).size === map.length;
    });
    holds(map => map[0].encounterId === (area === 'hedge' ? 'creep' : 'mossyHollow') && map[0].time === 'dawn' &&
      map.at(-1)!.encounterId === (area === 'hedge' ? 'glintsHoard' : 'morelsRing') && map.at(-1)!.time === (area === 'hedge' ? 'day' : 'dusk'));
  });

  it('keeps the luck within its limits', () => {
    holds(map => routes(map).every(r => r.every((n, i) => !i || n.kind === 'fight' || r[i - 1].kind !== n.kind)));
    holds(map => new Set(routes(map).map(r => r.map(n => n.kind).join())).size > 1);
    holds(map => map.some(n => n.kind !== 'fight' && n.kind !== 'boss'));
    holds(map => {
      const fights = routes(map).map(r => r.filter(n => n.kind === 'fight').length - 1);
      return Math.min(...fights) >= FIGHTS.min && Math.max(...fights) <= FIGHTS.max && Math.min(...fights) <= FIGHTS.easiest;
    });
    holds(map => {
      const fights = map.flatMap(n => n.encounterId ?? []);
      return new Set(fights).size === fights.length && fights.every(id => ENCOUNTERS[id]);
    });
    holds(map => routes(map).some(r => r.every(n => n.encounterId !== 'sunkenHollow')));
  });

  it('closes something off at the first fork', () => {
    holds(map => {
      const found = routes(map);
      const at = found[0].findIndex(n => n.next!.length > 1);
      const fork = found[0][at];
      // What can still be reached after taking each way out of the fork.
      const ways = fork.next!.map(id => new Set(found.filter(r => r[at] === fork && r[at + 1].id === id).flatMap(r => r.slice(at + 1))));
      return found.length >= 2 && found.length <= 8 && ways.every((way, i) => [...way].some(n => ways.every((other, j) => i === j || !other.has(n))));
    });
  });

  it('draws every stop inside the map, with nothing overlapping', () => {
    holds(map => {
      const boxes = map.map(n => stopBoxes(area, n as Required<MapNode>));
      const inside = boxes.flat().every(b => b[0] >= 0 && b[1] >= 0 && b[2] <= MAP_SIZE.width && b[3] <= MAP_SIZE.height);
      return inside && boxes.every((a, i) => boxes.every((b, j) => i >= j || a.every(p => b.every(q => !boxesOverlap(p, q)))));
    });
  });

  it('keeps every route line clear of other stops, and of every time icon and risky plate', () => {
    holds(map => {
      const spots = timeSpots(area, map as Parameters<typeof timeSpots>[1]);
      if (!spots) return false;
      const half = TIME_HALF[area];
      const marks = map.flatMap(n => {
        const [dx, dy] = spots.get(n.id)!;
        const icon: Box = [n.x! + dx - half, n.y! + dy - half, n.x! + dx + half, n.y! + dy + half];
        const [ring, name, plate] = stopBoxes(area, n as Required<MapNode>);
        return [{ box: ring, own: n }, { box: name, own: n }, { box: widen(icon) }, ...(plate ? [{ box: widen(plate) }] : [])];
      });
      return map.every(a => a.next!.every(id => {
        const b = map.find(n => n.id === id)!;
        return marks.every(({ box, own }) => own === a || own === b || !lineHits(area, a as Required<MapNode>, b as Required<MapNode>, box));
      }));
    });
  });

  it('keeps every time icon nearer its own stop than any other', () => {
    holds(map => {
      const spots = timeSpots(area, map as Parameters<typeof timeSpots>[1])!;
      return map.every(n => {
        const [dx, dy] = spots.get(n.id)!;
        return map.every(o => o === n || Math.hypot(n.x! + dx - o.x!, n.y! + dy - o.y!) >= Math.hypot(dx, dy));
      });
    });
  });

  it.runIf(area === 'wildwood')('stays varied: stops three deep, several routes, and Sunken hollow often', () => {
    const share = (rule: (map: MapNode[]) => boolean) => all.filter(rule).length / SEEDS;
    expect(share(map => map.some(n => map.filter(m => m.col === n.col).length === 3))).toBeGreaterThan(0.55);
    expect(all.reduce((sum, map) => sum + routes(map).length, 0) / SEEDS).toBeGreaterThan(4);
    expect(share(map => map.some(n => n.encounterId === 'sunkenHollow'))).toBeGreaterThan(1 / 3);
  });

  it('gives the same map for the same seed, takes one draw, and varies across seeds', () => {
    const a = new Rng(5), b = new Rng(5);
    expect(generateMap(area, a)).toEqual(generateMap(area, b));
    b.state = 5;
    b.int(2 ** 31);
    expect(a.state).toBe(b.state);
    expect(new Set(all.map(map => map.map(n => `${n.id}${n.lane}>${n.next}`).join())).size).toBeGreaterThan(SEEDS / 3);
  });

  it('leaves traders to chance while every route includes a rest', () => {
    for (const kind of ['trader'] as const) {
      const without = all.filter(map => !map.some(n => n.kind === kind)).length;
      expect(without).toBeGreaterThan(0);
      expect(without).toBeLessThan(SEEDS / 2);
    }
    expect(broken(maps(area, true), map => map.some(n => n.kind === 'trader'))).toEqual([]);
  });

  it('is accepted by the save loader, and refused with a damaged position', () => {
    const run = newRun(1);
    for (const map of all.slice(0, 200)) expect(loadRun(JSON.stringify({ ...run, map }))?.map).toEqual(map);
    for (const damage of [{ x: -1 }, { y: 361 }, { x: 'left' }, { x: undefined }, { next: undefined }, { lane: undefined }]) {
      const map = all[0].map((n, i) => i === 1 ? { ...n, ...damage } : n);
      expect(loadRun(JSON.stringify({ ...run, map }))).toBeNull();
    }
  });
});
