import { useEffect, useState } from 'react';
import { loadRun, savedByOlderVersion, type RunState } from '../game/run';

interface Checkpoint {
  // Exact bytes protect saves that can't be read too. Undefined means we couldn't read the slot.
  raw: string | null | undefined;
  run: RunState | null;
}

const waiting = 'Autosave pending. Stay in this tab until it finishes.';
const blocked = 'Autosave unavailable. Progress in this tab may be lost on reload.';
const conflict = 'The save changed in another tab. This tab is not saving. Use Menu to continue the latest run.';
const invalid = 'This save cannot be resumed. Starting a new run will replace it.';
const older = 'Your unfinished run is from an older version and cannot be continued. Please start a new run.';

export function readCheckpoint(key: string): Checkpoint {
  try {
    const raw = localStorage.getItem(key);
    return { raw, run: raw === null ? null : loadRun(raw) };
  } catch {
    return { raw: undefined, run: null };
  }
}

function readNotice({ raw, run }: Checkpoint) {
  if (raw === undefined) return blocked;
  if (raw === null || run) return null;
  return savedByOlderVersion(raw) ? older : invalid;
}

// Invariant: only the tab still owning the observed revision may advance or clear it.
// The caller holds the slot lock across both the comparison and the mutation.
export function commitCheckpoint(key: string, previous: Checkpoint, run: RunState | null): Checkpoint | null {
  if (localStorage.getItem(key) !== previous.raw) return null;
  if (!run || run.screen.type === 'victory' || run.screen.type === 'defeat') {
    localStorage.removeItem(key);
    return { raw: null, run: null };
  }
  // Restarting the same seed can recreate identical game state. Keep the revision
  // independent of the seeded RNG and out of the engine's state.
  // The run log is only read by tests, so it is left out.
  const raw = JSON.stringify({ ...run, log: undefined, saveRevision: crypto.randomUUID() });
  localStorage.setItem(key, raw);
  return { raw, run };
}

function openSession(point: Checkpoint) {
  return { point, stale: false, pending: null as RunState | null };
}

/** `?start=wildwood` and `?start=house` are for testing only; the public builds ignore them. */
export function startRequested(search: string): 'wildwood' | 'house' | null {
  const start = new URLSearchParams(search).get('start');
  return __DEBUG_START__ && (start === 'wildwood' || start === 'house') ? start : null;
}

// The boundary and game share one slot for this root, even if the game unmounts.
export function openSaveSlot() {
  const search = typeof window === 'undefined' ? '' : window.location?.search ?? '';
  const start = startRequested(search);
  const debug = start !== null;
  const key = start ? `thimble-and-thorn/debug-${start}` : 'thimble-and-thorn/run';
  const session = { current: openSession(readCheckpoint(key)) };

  async function clearOwnedSave() {
    const owner = session.current;
    if (owner.stale) return;
    try {
      // Queue behind earlier saves. Compare the last successful write inside the lock.
      await window.navigator.locks.request(key, () => {
        if (owner !== session.current || owner.stale || typeof owner.point.raw !== 'string') return;
        commitCheckpoint(key, owner.point, null);
      });
    } finally {
      owner.stale = true;
    }
  }
  return { key, search, debug, session, clearOwnedSave };
}

export type SaveSlot = ReturnType<typeof openSaveSlot>;

export function useRunSave({ key, debug, session }: SaveSlot, debugStart: () => RunState | null) {
  const [initial] = useState(() => session.current.point);
  const [notice, setNotice] = useState(() => readNotice(initial));
  const [run, setRun] = useState<RunState | null>(() => debug ? initial.run ?? (initial.raw != null ? null : debugStart()) : null);
  const [paused, setPaused] = useState<RunState | null>(null);
  const [saved, setSaved] = useState(initial.run);

  useEffect(() => {
    const owner = session.current;
    if (!run || owner.stale || run === owner.point.run || run === owner.pending) return;
    owner.pending = run;
    const timer = setTimeout(() => {
      if (owner === session.current && !owner.stale && owner.pending === run) setNotice(waiting);
    }, 300);
    const failed = () => {
      clearTimeout(timer);
      if (owner !== session.current || owner.stale || owner.pending !== run) return;
      owner.pending = null;
      setNotice(run.screen.type === 'victory' || run.screen.type === 'defeat'
        ? 'Could not clear the save. Reloading may restore the previous checkpoint.' : blocked);
    };
    const commit = () => {
      clearTimeout(timer);
      // A queued operation belongs to the session that requested it. Never
      // borrow the new revision if Continue was clicked while waiting.
      if (owner !== session.current || owner.stale || run === owner.point.run) return;
      if (owner.point.raw === undefined) {
        if (localStorage.getItem(key) !== null) return failed();
        owner.point = { raw: null, run: null };
      }
      const result = commitCheckpoint(key, owner.point, run);
      if (!result) {
        owner.stale = true;
        owner.pending = null;
        setPaused(null);
        setNotice(conflict);
        return;
      }
      owner.point = result;
      setSaved(result.run);
      if (owner.pending === run) {
        owner.pending = null;
        setNotice(null);
      }
    };
    try {
      // If mutual exclusion isn't available, keep playing in memory.
      void window.navigator.locks.request(key, commit).catch(failed);
    } catch { failed(); }
  }, [key, run, session]);

  useEffect(() => {
    if (run || notice !== conflict) return;
    const latest = readCheckpoint(key);
    session.current = openSession(latest);
    setPaused(null);
    setSaved(latest.run);
    setNotice(readNotice(latest) ?? (latest.run ? 'Continue to load the latest saved run.' : 'The saved run has ended in another tab.'));
  }, [key, run, notice, session]);

  const resume = () => {
    const latest = readCheckpoint(key);
    if (latest.raw === undefined) {
      setNotice(blocked);
      return;
    }
    const owner = session.current;
    // Menu can open before a Web Lock is granted. Preserve this tab's queued
    // action unless a different revision has actually won the slot.
    if (!owner.stale && owner.pending && latest.raw === owner.point.raw) {
      if (owner.pending === paused) setRun(paused);
      return;
    }
    session.current = openSession(latest);
    setSaved(latest.run);
    setPaused(null);
    setNotice(readNotice(latest) ?? (latest.run ? null : 'The saved run has ended in another tab.'));
    setRun(latest.run);
  };
  const menu = () => {
    const owner = session.current;
    if (!owner.stale && owner.pending) setNotice(waiting);
    setPaused(!owner.stale && run && run.screen.type !== 'victory' && run.screen.type !== 'defeat' ? run : null);
    setRun(null);
  };
  return { run, setRun, menu, saved, resume, notice, resumeLocal: (notice === blocked || (notice === waiting && !saved)) && paused ? () => setRun(paused) : null };
}
