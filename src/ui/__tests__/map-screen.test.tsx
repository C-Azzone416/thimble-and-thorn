import { renderToString } from 'react-dom/server';
import { create } from 'react-test-renderer';
import { describe, expect, it } from 'vitest';
import { generateMap, lineHits, sideStopName, stopBoxes, TIME_HALF, widen, type Box } from '../../game/mapgen';
import { Rng } from '../../game/rng';
import { REST_HEAL, newRun, newWildwoodRun, nextChoices } from '../../game/run';
import { TIME_NAMES, TIMES } from '../../game/types';
import { MapScreen } from '../MapScreen';
import { oldRun, oldWildwoodRun } from '../../game/__tests__/oldMaps';

const noop = () => {};

describe('route map', () => {
  it('does not promise a pouch at the trader', () => {
    const run = newRun(21);
    run.map.find(node => node.col === 2)!.kind = 'trader';
    expect(renderToString(<MapScreen run={run} onChoose={noop} />)).not.toContain('Acorn pouch');
  });
  it('lights each stop by its own time of day, not its column', () => {
    const run = newRun(21);
    run.map.forEach((node, i) => { node.time = TIMES[i % TIMES.length]; });
    const fork = run.map.filter(node => node.col === 1);
    expect(fork[0].time).not.toBe(fork[1].time);
    const tree = create(<MapScreen run={run} onChoose={noop} />).root;
    for (const node of run.map) {
      const [stop] = tree.findAll(el => el.props['data-node'] === node.id && typeof el.type === 'string');
      const classes = String(stop.props.className).split(' ');
      expect(classes).toContain(`t-${node.time}`);
      expect(classes.filter(c => /^t-/.test(c))).toEqual([`t-${node.time}`]);
      const light = tree.findAll(el => el.type === 'circle' && String(el.props.className).startsWith('map-light'))[run.map.indexOf(node)];
      expect(light.props.className).toBe(`map-light t-${node.time}`);
    }
  });

  it('marks open stops with a ring, including at night, and explains rest', () => {
    const run = oldRun(21);
    run.path = ['c0r0'];
    for (const node of run.map) if (node.col === 1) node.time = 'night';
    run.map.find(node => node.id === 'c2r0')!.kind = 'rest';
    const tree = create(<MapScreen run={run} onChoose={noop} />).root;
    const open = tree.findAll(el => typeof el.type === 'string' && String(el.props.className ?? '').includes('map-node') && String(el.props.className).split(' ').includes('can'));
    expect(open.map(el => el.props['data-node'])).toEqual(['c1r0', 'c1r1']);
    for (const stop of open) {
      expect(stop.props.className).toContain('t-night');
      expect(stop.findAll(el => el.props.className === 'avail-ring')).toHaveLength(1);
    }
    const rest = tree.find(el => el.props['data-node'] === 'c2r0' && typeof el.type === 'string');
    const note = `restore up to ${REST_HEAL} health, improve a card, or remove one free`;
    expect(rest.props['aria-label']).toContain(note);
    expect(rest.findByType('title').children.join('')).toContain(note);
    const legend = renderToString(<MapScreen run={run} onChoose={noop} />).split('aria-label="Map key"')[1];
    expect(legend).toContain(`Rest · ${note}`);
  });

  describe('Wildwood legibility', () => {
    const wild = (path: string[]) => { const run = oldWildwoodRun(7); run.path = path; return run; };
    const stop = (run: ReturnType<typeof wild>, id: string) => create(<MapScreen run={run} onChoose={noop} />).root.find(el => el.props['data-node'] === id && typeof el.type === 'string');
    const texts = (node: ReturnType<typeof stop>) => node.findAll(el => el.type === 'text').map(el => el.children.join(''));

    it('states the risk of Sunken hollow in its label, key and aria', () => {
      const run = wild(['c0r0', 'c1r1', 'c2r1']);
      const hollow = stop(run, 'c3r1');
      expect(texts(hollow).filter(t => t.includes('·'))).toEqual(['extra fight · uncommon card', 'on win · up to 3 health · 16 hazelnuts']);
      expect(hollow.props['aria-label']).toContain('extra fight, uncommon card, on win, up to 3 health, 16 hazelnuts');
      expect(hollow.findByType('title').children.join('')).toContain('on win · up to 3 health · 16 hazelnuts');
      const time = TIME_NAMES[run.map.find(n => n.id === 'c3r1')!.time];
      expect(renderToString(<MapScreen run={run} onChoose={noop} />)).toContain(`Risky · Sunken hollow (${time}) · extra fight · uncommon card · on win · up to 3 health · 16 hazelnuts`);
    });

    it.each([
      ['c1r0', 'c2r0', 'c3r0', 'c2r1', 'c3r2'],
      ['c1r1', 'c2r1', 'c3r2', 'c2r0', 'c3r0'],
    ])('distinguishes the unreachable lane from later choices after %s', (fork, service, rest, oppositeService, oppositeRest) => {
      const run = wild(['c0r0', fork]);
      expect(stop(run, service).props.className).toContain('can');
      for (const id of [oppositeService, oppositeRest]) {
        const node = stop(run, id);
        expect(node.props.className).toContain('skipped');
        expect(node.props.className).not.toContain('locked');
        expect(node.props['aria-label']).toContain('skipped');
        expect(node.findByType('title').children.join('')).toContain('skipped');
      }
      for (const id of [rest, 'c3r1', 'c4r0', 'c4r1', 'c5r0']) expect(stop(run, id).props.className).toContain('locked');
      run.path.push(service);
      for (const id of [rest, 'c3r1']) expect(stop(run, id).props.className).toContain('can');
    });

    it('fades a skipped Sunken hollow like the other skipped stops, with its label on a plate', () => {
      const run = wild(['c0r0', 'c1r0', 'c2r0', 'c3r0']);
      const hollow = stop(run, 'c3r1');
      const classes = String(hollow.props.className).split(' ');
      expect(classes).toContain('skipped');
      expect(classes).not.toContain('visited');
      expect(hollow.findAll(el => el.props.className === 'node-plate')).toHaveLength(1);
      const other = stop(run, 'c1r1');
      expect(String(other.props.className).split(' ')).toContain('skipped');
      expect(other.findAll(el => el.props.className === 'node-plate')).toHaveLength(0);
    });

    it('uses the spec stop names and keeps the kinds', () => {
      const run = wild([]);
      const names = Object.fromEntries(run.map.filter(n => ['c2r0', 'c2r1', 'c3r0', 'c3r2', 'c4r1'].includes(n.id)).map(n => [n.id, [texts(stop(run, n.id))[0], n.kind]]));
      expect(names).toEqual({
        c2r0: ['Boardwalk trader', 'trader'], c2r1: ['Reed salvage', 'lostFound'], c3r0: ['Dry platform', 'rest'], c3r2: ['Reed hollow', 'rest'], c4r1: ['Root salvage', 'lostFound'],
      });
    });

    it('marks skipped stops as skipped, and visited ones with a tick instead', () => {
      const run = wild(['c0r0', 'c1r0']);
      const skipped = stop(run, 'c1r1');
      expect(String(skipped.props.className).split(' ')).toContain('skipped');
      expect(skipped.props['aria-label']).toContain('skipped');
      expect(skipped.findAll(el => el.type === 'title')[0].children.join('')).toContain('skipped');
      expect(skipped.findAll(el => el.props.className === 'visited-mark')).toHaveLength(0);
      const visited = stop(run, 'c1r0');
      expect(String(visited.props.className).split(' ')).not.toContain('skipped');
      expect(visited.props['aria-label']).not.toContain('skipped');
      expect(visited.findAll(el => el.props.className === 'visited-mark')).toHaveLength(1);
      expect(renderToString(<MapScreen run={run} onChoose={noop} />)).toContain('Skipped');
    });

    it('draws larger time icons clear of label text, and straight crossing lines', () => {
      const run = wild(['c0r0', 'c1r1', 'c2r1']);
      const scale = (id: string) => Number(/scale\(([\d.]+)\)/.exec(String(stop(run, id).findAll(el => el.props.className === 'node-time')[0].props.transform))![1]);
      for (const n of run.map) expect(scale(n.id) * 16).toBeGreaterThan(18);
      // Icon boxes (24px) against the label stack of the same stop: label text starts below the disc, icons never do except the reed lane, which sits below the last line.
      const box = (id: string) => /translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(String(stop(run, id).findAll(el => el.props.className === 'node-time')[0].props.transform))!.slice(1).map(Number);
      const [, hollowY] = box('c3r1'); expect(hollowY).toBeLessThan(0);
      const [hx] = box('c3r1'); expect(hx).toBeLessThan(-21); // left of the crowded middle stop, off its label and lines
      const [, reedY] = box('c3r2'); expect(reedY).toBeGreaterThan(21 + 19); // below the name
      const paths = renderToString(<MapScreen run={run} onChoose={noop} />);
      expect(paths).toContain('M586 180 C586 180 758 80 758 80');
    });
  });
});

describe('map key', () => {
  it('shows the Rest note only when the map has a Rest', () => {
    const run = oldRun(21);
    for (const node of run.map) if (node.kind === 'rest') node.kind = 'trader';
    const legend = renderToString(<MapScreen run={run} onChoose={noop} />).split('aria-label="Map key"')[1];
    expect(legend).not.toContain('restore up to');
    expect(legend).not.toContain('Risky');
    expect(legend).not.toContain('Skipped');
    run.map.find(node => node.kind === 'trader')!.kind = 'rest';
    expect(renderToString(<MapScreen run={run} onChoose={noop} />).split('aria-label="Map key"')[1]).toContain(`Rest · restore up to ${REST_HEAL} health, improve a card, or remove one free`);
  });
  it('keeps the Hedge map on its own layout classes', () => {
    const hedge = renderToString(<MapScreen run={oldRun(21)} onChoose={noop} />);
    expect(hedge).toContain('class="map-screen"');
    expect(hedge).not.toContain('wetland-map');
    expect(hedge).not.toContain('node-plate');
  });
  it('keeps the Hedge copy and drops nothing from its map', () => {
    expect(renderToString(<MapScreen run={oldRun(21)} onChoose={noop} />)).toMatch(/3 fights(<!-- -->)? stand between Burdock and Glint/);
  });
});

describe.each(['hedge', 'wildwood'] as const)('random %s map', area => {
  const base = () => ({ ...(area === 'hedge' ? newRun(3) : newWildwoodRun(3)), map: generateMap(area, new Rng(3)) });
  const html = (run = base()) => renderToString(<MapScreen run={run} onChoose={noop} />).replaceAll('<!-- -->', '');

  it('draws each stop where the map says, on the open art, with its fight range', () => {
    const run = base();
    const out = html(run);
    for (const node of run.map) expect(out).toContain(`data-node="${node.id}" transform="translate(${node.x} ${node.y})"`);
    expect(out).toContain('viewBox="0 0 1000 360"');
    expect(out).toContain(area === 'hedge' ? 'map-woodland-open' : 'map-wildwood-open');
    expect(out).toContain('tall-map');
    expect(out.includes('wetland-map')).toBe(area === 'wildwood');
    expect(out).toMatch(/\d(–\d)? fights/);
    for (const node of run.map) if (node.kind !== 'fight' && node.kind !== 'boss') expect(out).toContain(`>${sideStopName(area, node.kind, node.lane)}</text>`);
  });

  it('draws every time icon clear of route lines and reward plates', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const map = generateMap(area, new Rng(seed));
      const tree = create(<MapScreen run={{ ...base(), map }} onChoose={noop} />).root;
      const byId = new Map(map.map(n => [n.id, n as Required<typeof n>]));
      const plates = map.flatMap(n => stopBoxes(area, n as Required<typeof n>).slice(2));
      for (const node of map) {
        // Read back where the screen put the icon.
        const [icon] = tree.find(el => el.props['data-node'] === node.id && typeof el.type === 'string').findAll(el => el.props.className === 'node-time');
        const [left, top] = /translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(String(icon.props.transform))!.slice(1).map(Number);
        const size = TIME_HALF[area] * 2;
        const box: Box = [node.x! + left, node.y! + top, node.x! + left + size, node.y! + top + size];
        const crossed = map.some(a => a.next!.some(id => lineHits(area, byId.get(a.id)!, byId.get(id)!, widen(box))));
        const covered = plates.some(([l, t, r, b]) => box[0] < r && l < box[2] && box[1] < b && t < box[3]);
        expect({ seed, id: node.id, crossed, covered }).toEqual({ seed, id: node.id, crossed: false, covered: false });
      }
    }
  });

  it('strikes out what a choice closes off, and tells a screen reader where each open stop leads', () => {
    const run = base();
    run.path = [run.map[0].id];
    expect(html(run)).toContain(', go here, leads to ');
    const fork = nextChoices(run).length > 1 ? run : { ...run, path: [...run.path, nextChoices(run)[0].id] };
    fork.path = [...fork.path, nextChoices(fork)[0].id];
    expect(html(fork)).toContain('skipped');
    expect(renderToString(<MapScreen run={fork} readOnly onChoose={noop} />)).not.toContain('leads to');
  });
});
