import {
  createPlaytestAccess,
  supportedPlaytestOrigin,
  type AccessStatus,
  type PlaytestAccess,
} from '../vendor/framebriar/adapters/browser/playtest-access.mjs';
import {
  createDurableFeedback,
  type FeedbackOutbox,
  type OutboxStatus,
  type Receipt,
} from '../vendor/framebriar/adapters/browser/durable-feedback.mjs';
import { BUILD_SHA, GAME_ID } from './config';

type Events = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/**
 * Test seams only. The game passes nothing but the origin; the endpoint is fixed inside the SDK.
 * Tests inject an in-memory store and queue and a fetch that intercepts every service route.
 */
export interface RuntimeDeps {
  origin: string | undefined;
  fetchImpl?: typeof fetch;
  store?: unknown;
  queue?: unknown;
  indexedDB?: unknown;
  now?: () => number;
  events?: Events;
  isOnline?: () => boolean;
  send?: Parameters<typeof createDurableFeedback>[0]['send'];
  retryDelay?: (ms: number) => Promise<unknown>;
}

export type FeedbackRuntime =
  | { readonly mode: 'export-only'; readonly access: null; readonly outbox: null; onReceipt(fn: (r: Receipt) => void): () => void; start(): void; stop(): void; dispose(): void }
  | { readonly mode: 'live'; readonly access: PlaytestAccess; readonly outbox: FeedbackOutbox; onReceipt(fn: (r: Receipt) => void): () => void; start(): void; stop(): void; dispose(): void };

export type { AccessStatus, OutboxStatus, Receipt };

/**
 * One application-lifetime runtime. On an unsupported origin (file://, opaque, plain http off loopback)
 * nothing is constructed: no enrollment store, no outbox, no listeners. That build is export-only.
 * Mounting never enrolls, captures or sends; start() only restores an enrollment the player already made.
 */
export function createFeedbackRuntime(deps: RuntimeDeps): FeedbackRuntime {
  const receiptListeners = new Set<(r: Receipt) => void>();
  const onReceipt = (fn: (r: Receipt) => void) => { receiptListeners.add(fn); return () => { receiptListeners.delete(fn); }; };

  if (!supportedPlaytestOrigin(deps.origin)) {
    return Object.freeze({ mode: 'export-only', access: null, outbox: null, onReceipt, start() {}, stop() {}, dispose() { receiptListeners.clear(); } });
  }

  const access = createPlaytestAccess({
    gameId: GAME_ID,
    buildSha: BUILD_SHA,
    origin: deps.origin,
    ...(deps.store ? { store: deps.store } : {}),
    ...(deps.indexedDB ? { indexedDB: deps.indexedDB } : {}),
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.retryDelay ? { retryDelay: deps.retryDelay } : {}),
    ...('events' in deps ? { events: deps.events } : {}),
  });
  // No telemetry is passed: nothing is recorded, excerpted or flushed on submit.
  const outbox = createDurableFeedback({
    gameId: GAME_ID,
    buildSha: BUILD_SHA,
    endpoint: access.endpoint,
    enrollment: access,
    ...(deps.queue ? { queue: deps.queue } : {}),
    ...(deps.indexedDB ? { indexedDB: deps.indexedDB } : {}),
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.isOnline ? { isOnline: deps.isOnline } : {}),
    ...(deps.send ? { send: deps.send } : {}),
    ...('events' in deps ? { events: deps.events } : {}),
    onReceipt: (receipt) => { for (const fn of receiptListeners) try { fn(receipt); } catch { /* UI can't affect delivery */ } },
  });

  let started = false;
  return Object.freeze({
    mode: 'live',
    access,
    outbox,
    onReceipt,
    // Outbox storage starts independently of access success.
    start() { if (started) return; started = true; void access.start(); void outbox.start(); },
    // Page hide: stop owned work without forgetting enrollment or reports.
    stop() { if (!started) return; started = false; outbox.stop(); access.stop(); },
    dispose() { started = false; outbox.stop(); access.dispose(); receiptListeners.clear(); },
  });
}

let shared: FeedbackRuntime | undefined;
/** The game's single runtime, created on first use (never at import time). */
export function getFeedbackRuntime(): FeedbackRuntime {
  return shared ??= createFeedbackRuntime({ origin: globalThis.location?.origin });
}

/** Page hide stops; page show restarts. Returns a cleanup. */
export function bindPageLifecycle(runtime: FeedbackRuntime, target: Events | undefined = globalThis.window): () => void {
  if (runtime.mode !== 'live' || !target) return () => {};
  const hide = () => runtime.stop();
  const show = () => runtime.start();
  target.addEventListener('pagehide', hide);
  target.addEventListener('pageshow', show);
  return () => { target.removeEventListener('pagehide', hide); target.removeEventListener('pageshow', show); };
}
