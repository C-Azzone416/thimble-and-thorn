import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { newRun } from '../../game/run';
import { GameBoundary } from '../GameBoundary';
import { openSaveSlot, useRunSave } from '../useRunSave';

const normal = 'thimble-and-thorn/run';
const wild = 'thimble-and-thorn/debug-wildwood';
const first = JSON.stringify({ ...newRun(42), saveRevision: 'first' });
const next = JSON.stringify({ ...newRun(42), saveRevision: 'next' });
let view: ReturnType<typeof create>;
afterEach(() => {
  act(() => view?.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup(search = '') {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const data = new Map([[normal, first], [wild, 'damaged legacy save']]);
  const getItem = vi.fn((key: string) => data.get(key) ?? null);
  const setItem = vi.fn((key: string, value: string) => data.set(key, value));
  const removeItem = vi.fn((key: string) => data.delete(key));
  vi.stubGlobal('localStorage', { getItem, setItem, removeItem });
  const request = vi.fn(async (_key: string, action: () => void) => action());
  const location = { pathname: '/game/', search, assign: vi.fn(), reload: vi.fn() };
  vi.stubGlobal('window', { location, navigator: { locks: { request } } });
  return { data, getItem, setItem, removeItem, request, location, error };
}

function crash(clearSave?: () => Promise<void>) {
  function Broken(): never { throw new Error('broken render'); }
  act(() => { view = create(<GameBoundary clearSave={clearSave}><Broken /></GameBoundary>); });
  const [start, reload] = view.root.findAllByType('button');
  return { start, reload };
}

it.each(['', '?start=wildwood'])('recovers only the original slot, after an explicit fresh start (%s)', async search => {
  const { data, error, location, request, removeItem } = setup(search);
  const slot = openSaveSlot();
  const key = search ? wild : normal;
  const sibling = search ? normal : wild;
  const untouched = data.get(sibling);
  location.search = search ? '' : '?start=wildwood';
  const { start, reload } = crash(slot.clearOwnedSave);
  expect(error).toHaveBeenCalledWith('The game could not be displayed.', expect.any(Error), expect.anything());
  expect(JSON.stringify(view.toJSON())).toContain('unexpected error');
  expect(JSON.stringify(view.toJSON())).toContain('Starting a new run will replace the saved run in this browser.');
  act(() => reload.props.onClick());
  expect(location.reload).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
  expect(removeItem).not.toHaveBeenCalled();
  await act(() => start.props.onClick());
  expect(request).toHaveBeenCalledWith(key, expect.any(Function));
  expect(removeItem.mock.calls).toEqual([[key]]);
  expect(data.get(sibling)).toBe(untouched);
  expect(location.assign.mock.calls).toEqual([['/game/']]);
});

it.each(['before failure', 'after failure', 'already cleared', 'unreadable at launch', 'empty at launch',
  'no owner', 'no locks', 'lock threw', 'lock denied', 'read denied', 'remove denied'])('preserves storage on %s', async scenario => {
  const { data, location, request, getItem, removeItem, error } = setup();
  const denied = () => { throw new Error('denied'); };
  if (scenario === 'unreadable at launch') getItem.mockImplementationOnce(denied);
  if (scenario === 'empty at launch') data.delete(normal);
  const slot = openSaveSlot();
  if (scenario === 'before failure') data.set(normal, next);
  const { start } = crash(scenario === 'no owner' ? undefined : slot.clearOwnedSave);
  if (scenario === 'after failure') data.set(normal, next);
  if (scenario === 'already cleared') data.delete(normal);
  if (scenario === 'no locks') Object.assign(window.navigator, { locks: undefined });
  if (scenario === 'lock threw') request.mockImplementationOnce(denied);
  if (scenario === 'lock denied') request.mockRejectedValueOnce(new Error('denied'));
  if (scenario === 'read denied') getItem.mockImplementationOnce(denied);
  if (scenario === 'remove denied') removeItem.mockImplementationOnce(denied);
  const expected = new Map(data);
  error.mockClear();
  await act(() => start.props.onClick());
  const failed = ['no locks', 'lock threw', 'lock denied', 'read denied', 'remove denied'].includes(scenario);
  expect(error.mock.calls).toEqual(failed ? [['Could not clear the saved run.']] : []);
  expect(location.assign.mock.calls).toEqual([['/game/']]);
  expect(data).toEqual(expected);
  expect(removeItem).toHaveBeenCalledTimes(scenario === 'remove denied' ? 1 : 0);
});

it.each(['no conflict', 'before save', 'before clear'])('drains queued writes before navigation (conflict %s)', async conflict => {
  const { data, request, setItem, removeItem, location } = setup();
  const queue: (() => void)[] = [];
  request.mockImplementation((_key, action) => new Promise<void>(resolve => {
    queue.push(() => { action(); resolve(); });
  }));
  const slot = openSaveSlot();
  let game!: ReturnType<typeof useRunSave>;
  function Game() { game = useRunSave(slot, () => null); return null; }
  act(() => { view = create(<Game />); });
  data.set(normal, next);
  act(() => game.resume());
  act(() => game.setRun(newRun(17)));
  act(() => view.unmount());
  const { start, reload } = crash(slot.clearOwnedSave);
  let done!: Promise<void>;
  act(() => { done = start.props.onClick(); });
  expect(reload.props.disabled).toBe(true);
  await act(() => start.props.onClick());
  expect(request.mock.calls.map(([key]) => key)).toEqual([normal, normal]);
  expect(location.assign).not.toHaveBeenCalled();
  if (conflict === 'before save') data.set(normal, first);
  queue.shift()!();
  expect(setItem).toHaveBeenCalledTimes(conflict === 'before save' ? 0 : 1);
  expect(removeItem).not.toHaveBeenCalled();
  expect(location.assign).not.toHaveBeenCalled();
  // A stale session stays stale even when the slot returns to the same bytes.
  if (conflict !== 'no conflict') data.set(normal, next);
  queue.shift()!();
  await done;
  expect(data.get(normal)).toBe(conflict === 'no conflict' ? undefined : next);
  expect(removeItem).toHaveBeenCalledTimes(conflict === 'no conflict' ? 1 : 0);
  expect(location.assign.mock.calls).toEqual([['/game/']]);
});
