import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { chooseNode, newRun, newWildwoodRun, type RunState } from '../../game/run';
import saves040 from '../../game/__tests__/saves-0.4.0.json';
import { openSaveSlot, useRunSave } from '../useRunSave';

const saved = JSON.stringify(newRun(42));
const waiting = 'Autosave pending. Stay in this tab until it finishes.';
const blocked = 'Autosave unavailable. Progress in this tab may be lost on reload.';
const damaged = 'This save cannot be resumed. Starting a new run will replace it.';
const older = 'Your unfinished run is from an older version and cannot be continued. Please start a new run.';
const denied = () => { throw new Error('denied'); };
let view: ReturnType<typeof create>;
afterEach(() => {
  act(() => view?.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Hold each Web Lock until the test grants or rejects it. A queued callback
// must never borrow another session's checkpoint or clear a newer warning.
function mount(raw: string | null, unreadable = false, search = '') {
  vi.useFakeTimers();
  const disk = { raw };
  const read = vi.fn(() => disk.raw);
  if (unreadable) read.mockImplementationOnce(denied);
  const write = vi.fn((_key: string, value: string) => { disk.raw = value; });
  const remove = vi.fn(() => { disk.raw = null; });
  vi.stubGlobal('localStorage', { getItem: read, setItem: write, removeItem: remove });
  const queue: { grant: () => void; reject: () => void }[] = [];
  const request = vi.fn((_key: string, commit: () => void) => new Promise<void>((resolve, reject) => {
    queue.push({
      grant() { try { commit(); resolve(); } catch (err) { reject(err); } },
      reject() { reject(new Error('unavailable')); },
    });
  }));
  vi.stubGlobal('window', { location: { search }, navigator: { locks: { request } } });
  const slot = openSaveSlot();
  const debugStart = vi.fn(() => newWildwoodRun(7));
  let game!: ReturnType<typeof useRunSave>;
  function Game() { game = useRunSave(slot, debugStart); return null; }
  act(() => { view = create(<Game />); });
  return {
    get game() { return game; }, disk, slot, read, write, remove, request, debugStart,
    show: (run: RunState) => act(() => { game.setRun(run); }),
    menu: () => act(() => game.menu()),
    resume: () => act(() => game.resume()),
    settle: async (result: 'grant' | 'reject' = 'grant') => {
      const lock = queue.shift();
      if (!lock) throw new Error('No queued save');
      await act(async () => { lock[result](); });
    },
  };
}

it('does not auto-start over a damaged Wildwood save', () => {
  const s = mount('broken', false, '?start=wildwood');
  expect(s.game.notice).toBe(damaged);
  expect(s.game.run).toBeNull();
  expect(s.debugStart).not.toHaveBeenCalled();
  expect(s.request).not.toHaveBeenCalled();
  expect(s.disk.raw).toBe('broken');
});

it.each(['', '?start=house'])('Given an unfinished 0.4.0 run, when the game opens%s, then it says so plainly, and a new run saves over it', async search => {
  const old = saves040.find(s => s.screen === 'fight')!.raw;
  const s = mount(old, false, search);
  expect(s.game.notice).toBe(older);
  expect(s.game.run).toBeNull();
  expect(s.game.saved).toBeNull();
  expect(s.disk.raw).toBe(old);
  const run = newRun(7);
  s.show(run);
  await s.settle();
  expect(s.game.notice).toBeNull();
  expect(s.game.saved).toBe(run);
  s.menu();
  s.resume();
  expect(s.game.run).toMatchObject({ seed: 7, version: run.version });
});

it.each(['victory', 'defeat'] as const)('cannot resume a finished %s if requesting the lock throws', type => {
  const s = mount(saved);
  s.request.mockImplementationOnce(denied);
  s.show({ ...newRun(42), screen: { type } });
  expect(s.game.notice).toBe('Could not clear the save. Reloading may restore the previous checkpoint.');
  expect(vi.getTimerCount()).toBe(0);
  s.menu();
  s.read.mockImplementationOnce(denied);
  s.resume();
  expect(s.game.notice).toBe(blocked);
  expect(s.game.run).toBeNull();
  expect(s.game.resumeLocal).toBeNull();
  expect(s.disk.raw).toBe(saved);
});

it('warns at 300ms, resumes an unsaved first run locally and clears the notice only after saving', async () => {
  const s = mount(null);
  const run = newRun(7);
  s.show(run);
  act(() => { vi.advanceTimersByTime(299); });
  expect(s.game.notice).toBeNull();
  act(() => { vi.advanceTimersByTime(1); });
  expect(s.game.notice).toBe(waiting);
  s.menu();
  expect(s.game.saved).toBeNull();
  act(() => s.game.resumeLocal!());
  expect(s.game.run).toBe(run);
  expect(s.request).toHaveBeenCalledTimes(1);
  await s.settle();
  expect(s.game.saved).toBe(run);
  expect(s.game.notice).toBeNull();
  expect(JSON.parse(s.disk.raw!)).toMatchObject({ seed: 7, saveRevision: expect.any(String) });
});

it.each(['grant', 'reject'] as const)('keeps the latest pending action after the first lock gets a %s', async result => {
  const s = mount(saved);
  s.resume();
  expect(s.request).not.toHaveBeenCalled();
  const fight = chooseNode(s.game.run!, 'c0r0');
  s.show(fight);
  const later = newRun(9);
  s.show(later);
  s.menu();
  expect(s.game.notice).toBe(waiting);
  expect(s.game.resumeLocal).toBeNull();
  await s.settle(result);
  expect(s.game.saved?.screen.type).toBe(result === 'grant' ? 'fight' : 'map');
  expect(s.game.notice).toBe(waiting);
  s.resume();
  expect(s.game.run).toBe(later);
  expect(s.request).toHaveBeenCalledTimes(2);
  await s.settle();
  expect(vi.getTimerCount()).toBe(0);
  expect(s.game.notice).toBeNull();
  expect(JSON.parse(s.disk.raw!).seed).toBe(9);
});

it.each(['grant', 'reject'] as const)('ignores old timers and a late %s after Continue switches session', async result => {
  const s = mount(saved);
  s.show(newRun(7));
  s.menu();
  const other = JSON.stringify(newRun(99));
  s.disk.raw = other;
  s.resume();
  expect(s.game.run?.seed).toBe(99);
  act(() => { vi.advanceTimersByTime(301); });
  expect(s.game.notice).toBeNull();
  await s.settle(result);
  expect(s.game.notice).toBeNull();
  expect(s.write).not.toHaveBeenCalled();
  expect(s.disk.raw).toBe(other);
  expect(s.game.saved?.seed).toBe(99);
});

it.each([saved, null, 'broken'])('refreshes the title after a conflict with save %#', async other => {
  const s = mount(JSON.stringify(newRun(1)));
  s.show(newRun(7));
  s.disk.raw = other;
  await s.settle();
  expect(s.game.notice).toContain('another tab');
  s.show(newRun(8));
  expect(s.request).toHaveBeenCalledTimes(1);
  s.menu();
  expect(s.game.resumeLocal).toBeNull();
  expect(s.game.saved).toEqual(other === saved ? newRun(42) : null);
  expect(s.game.notice).toBe(other === saved ? 'Continue to load the latest saved run.'
    : other === null ? 'The saved run has ended in another tab.' : damaged);
  s.read.mockImplementationOnce(denied);
  s.resume();
  expect(s.game.notice).toBe(blocked);
  expect(s.game.run).toBeNull();
  expect(s.game.resumeLocal).toBeNull();
  s.resume();
  expect(s.game.notice).toBe(other === saved ? null : other === null ? 'The saved run has ended in another tab.' : damaged);
  expect(s.game.run).toEqual(s.game.saved);
  expect(s.disk.raw).toBe(other);
});

it.each([saved, null])('writes after an unreadable launch only when storage is now empty (%#)', async raw => {
  const s = mount(raw, true);
  expect(s.game.notice).toBe(blocked);
  s.show(newRun(7));
  await s.settle();
  expect(s.write).toHaveBeenCalledTimes(raw === null ? 1 : 0);
  expect(s.game.notice).toBe(raw === null ? null : blocked);
  if (raw !== null) expect(s.disk.raw).toBe(raw);
});

it('preserves a damaged save on write failure and retries after local play', async () => {
  const s = mount('broken');
  expect(s.game.notice).toBe(damaged);
  s.write.mockImplementationOnce(denied);
  const run = newRun(7);
  s.show(run);
  await s.settle();
  expect(s.disk.raw).toBe('broken');
  expect(s.game.notice).toBe(blocked);
  s.menu();
  act(() => s.game.resumeLocal!());
  expect(s.game.run).toBe(run);
  await s.settle();
  expect(s.game.notice).toBeNull();
  expect(JSON.parse(s.disk.raw!).seed).toBe(7);
});

it.each(['victory', 'defeat'] as const)('ends the run and reports a failed %s clear without offering local resume', async type => {
  const s = mount(saved);
  s.remove.mockImplementationOnce(denied);
  s.show({ ...newRun(42), screen: { type } });
  await s.settle();
  expect(s.game.notice).toBe('Could not clear the save. Reloading may restore the previous checkpoint.');
  expect(s.disk.raw).toBe(saved);
  s.menu();
  expect(s.game.resumeLocal).toBeNull();
  s.resume();
  s.show({ ...s.game.run!, screen: { type } });
  await s.settle();
  expect(s.disk.raw).toBeNull();
  expect(s.game.saved).toBeNull();
  expect(s.game.notice).toBeNull();
});

it('retains a new session when an earlier recovery gets the lock', async () => {
  const s = mount(saved);
  const pending = s.slot.clearOwnedSave();
  s.resume(); // Same bytes, new owner.
  await s.settle();
  await pending;
  expect(s.remove).not.toHaveBeenCalled();
  expect(s.disk.raw).toBe(saved);
  s.show(newRun(9));
  await s.settle();
  expect(JSON.parse(s.disk.raw!).seed).toBe(9);
});

it('retires a failed recovery without issuing a second clear', async () => {
  const s = mount(saved);
  const pending = s.slot.clearOwnedSave();
  const rejected = expect(pending).rejects.toThrow('unavailable');
  await s.settle('reject');
  await rejected;
  const again = s.slot.clearOwnedSave();
  expect(s.request).toHaveBeenCalledTimes(1);
  await again;
  expect(s.disk.raw).toBe(saved);
});
