import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { chooseNode, enterWildwood, loadRun, newRun, newWildwoodRun } from '../../game/run';
import { commitCheckpoint, readCheckpoint } from '../useRunSave';
import legacyWildwood from '../../game/__tests__/wildwood-9953517-save.json';

const key = 'run';
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, value: string) => data.set(k, value),
    removeItem: (k: string) => data.delete(k),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

it('distinguishes identical restarts and never resurrects a run after a clear', () => {
  const run = newRun(42);
  const original = commitCheckpoint(key, readCheckpoint(key), run)!;
  const fresh = commitCheckpoint(key, original, newRun(42))!;
  expect(fresh.raw).not.toBe(original.raw);
  expect(readCheckpoint(key).run).toEqual(run);
  const fight = chooseNode(run, 'c0r0');
  const end = { ...run, screen: { type: 'defeat' as const } };
  expect(commitCheckpoint(key, original, fight)).toBeNull();
  expect(commitCheckpoint(key, original, end)).toBeNull();
  expect(readCheckpoint(key).raw).toBe(fresh.raw);
  expect(commitCheckpoint(key, fresh, end)).toEqual({ raw: null, run: null });
  expect(commitCheckpoint(key, fresh, fight)).toBeNull();
  expect(readCheckpoint(key).raw).toBeNull();
});

it('compares legacy snapshots byte for byte and preserves the latest valid save after a rejected write', () => {
  const run = newRun(42);
  localStorage.setItem(key, JSON.stringify(run));
  const previous = readCheckpoint(key);
  const fight = chooseNode(run, 'c0r0');
  vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('quota'); });
  expect(() => commitCheckpoint(key, previous, fight)).toThrow('quota');
  expect(readCheckpoint(key)).toEqual(previous);
  const latest = commitCheckpoint(key, previous, fight)!;
  expect(commitCheckpoint(key, previous, run)).toBeNull();
  expect(loadRun(latest.raw!)).toEqual(fight);
});

it('declines missing boards and broken map links without modifying storage', () => {
  const missing = chooseNode(newRun(42), 'c0r0');
  missing.fight = null;
  const stranded = newWildwoodRun(42);
  stranded.path = ['c0r0'];
  stranded.map[0].next = ['missing'];
  for (const run of [missing, stranded]) {
    const raw = JSON.stringify(run);
    localStorage.setItem(key, raw);
    expect(readCheckpoint(key)).toEqual({ raw, run: null });
    expect(localStorage.getItem(key)).toBe(raw);
  }
});

it('declines fight saves with missing or malformed piles or log, keeping the original bytes', () => {
  const fight = chooseNode(newRun(42), 'c0r0');
  for (const field of ['discard', 'drawPile', 'log'] as const) {
    for (const value of [undefined, null, {}, 'cards', 3]) {
      const damaged = JSON.parse(JSON.stringify(fight));
      if (value === undefined) delete damaged.fight[field];
      else damaged.fight[field] = value;
      const raw = JSON.stringify(damaged);
      localStorage.setItem(key, raw);
      expect(readCheckpoint(key), `${field} = ${String(value)}`).toEqual({ raw, run: null });
      expect(localStorage.getItem(key)).toBe(raw);
    }
  }
});

it('still resumes valid current and legacy fight saves, and legacy map saves', () => {
  const fight = chooseNode(newRun(42), 'c0r0');
  expect(fight.fight!.discard).toEqual([]);
  // Current saves carry a revision; legacy saves predate it. Both resume unchanged.
  localStorage.setItem(key, JSON.stringify({ ...fight, saveRevision: 'r1' }));
  expect(readCheckpoint(key).run).toEqual(fight);
  const legacy = JSON.stringify(fight);
  localStorage.setItem(key, legacy);
  expect(readCheckpoint(key)).toEqual({ raw: legacy, run: fight });
  const map = JSON.stringify(legacyWildwood);
  localStorage.setItem(key, map);
  expect(readCheckpoint(key).run).not.toBeNull();
});

it('loads and continues an older save that carries a run log, and stops storing the log', async () => {
  vi.stubGlobal('window', { location: { search: '' }, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    navigator: { locks: { request: async (_key: string, save: () => void) => save() } } });
  const slot = 'thimble-and-thorn/run';
  // Older builds stored the log written on entering the Wildwood.
  const old = enterWildwood({ ...newRun(42), screen: { type: 'transition' } });
  expect(old.log).toHaveLength(1);
  localStorage.setItem(slot, JSON.stringify({ ...old, saveRevision: 'older-build' }));
  const stored = () => JSON.parse(localStorage.getItem(slot)!);
  const continueRun = async () => {
    let view!: ReturnType<typeof create>;
    await act(async () => { view = create(createElement(App)); });
    const button = view.root.findAllByType('button').find(b => b.children.includes('Continue run'))!;
    await act(async () => { button.props.onClick(); });
    return view;
  };

  let view = await continueRun();
  const node = view.root.findAll(n => n.type === 'g' && !!n.props['data-node'] && !!n.props.onClick)[0];
  const id: string = node.props['data-node']; // the click replaces the map
  await act(async () => { node.props.onClick(); });
  const { log, ...expected } = chooseNode(old, id);
  expect(stored()).toEqual({ ...expected, saveRevision: expect.any(String) });
  act(() => view.unmount());

  // The rewritten save, now without a log, resumes too.
  view = await continueRun();
  expect(JSON.stringify(view.toJSON())).toContain('The Wildwood');
  expect(loadRun(localStorage.getItem(slot)!)).toEqual(expected);
  act(() => view.unmount());
});
