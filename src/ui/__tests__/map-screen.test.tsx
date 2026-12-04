import { renderToString } from 'react-dom/server';
import { create } from 'react-test-renderer';
import { describe, expect, it } from 'vitest';
import { REST_HEAL, newRun } from '../../game/run';
import { TIMES } from '../../game/types';
import { MapScreen } from '../MapScreen';

const noop = () => {};

describe('route map', () => {
  it('identifies the pouch trader until it is owned', () => {
    const run = newRun(21);
    run.map.find(node => node.col === 2)!.kind = 'trader';
    const trader = run.map.find(node => node.kind === 'trader')!;
    const view = (owned: boolean) => create(<MapScreen run={{ ...run, acornPouch: owned }} onChoose={noop} />).root;
    const before = view(false);
    const node = before.find(el => el.props['data-node'] === trader.id && typeof el.type === 'string');
    expect(node.props['aria-label']).toContain('Trader (sells the Acorn pouch)');
    expect(node.findByType('title').children.join('')).toContain('Trader (sells the Acorn pouch)');
    expect(node.findByProps({ className: 'node-label pouch-caption' }).children.join('')).toBe('Acorn pouch');
    const key = (r: typeof run) => renderToString(<MapScreen run={r} onChoose={noop} />).split('aria-label="Map key"')[1];
    expect(key(run)).toContain('Trader sells the Acorn pouch.');
    expect(key({ ...run, acornPouch: true })).not.toContain('Acorn pouch');
    expect(renderToString(<MapScreen run={{ ...run, acornPouch: true }} onChoose={noop} />)).not.toContain('sells the Acorn pouch');
    expect(view(true).findAllByProps({ className: 'node-label pouch-caption' })).toHaveLength(0);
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
    const run = newRun(21);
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
    expect(rest.props['aria-label']).toContain(`heals Burdock ${REST_HEAL}`);
    const legend = renderToString(<MapScreen run={run} onChoose={noop} />).split('aria-label="Map key"')[1];
    expect(legend).toContain(`Rest heals Burdock ${REST_HEAL}`);
  });
});
