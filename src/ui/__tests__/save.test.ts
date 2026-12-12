import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { chooseNode, loadRun, newRun, newWildwoodRun } from '../../game/run';
import { commitCheckpoint, readCheckpoint } from '../useRunSave';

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
