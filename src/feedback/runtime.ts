import { sdk as selectedSdk } from 'virtual:thimble-feedback-sdk';
import { APPROVED_BINDING, type Binding } from './binding';
import { reviewedNotes, type Context } from './report';

// Local contracts describe only the calls the game makes, not SDK implementation/types.
// Fields the game reads after leaving; other fields are ignored.
type LeaveOutcome = { readonly forgotten: boolean; readonly revoked: boolean | null };
export interface AccessView { state: string; connected: boolean; canCapture: boolean; notice: string | null }
interface Access {
  endpoint: string;
  status(): AccessView;
  subscribe(fn: () => void): () => void;
  start(): Promise<unknown>; stop(): void; dispose(): void;
  connect(code: string): Promise<boolean>;
  disconnect(): Promise<LeaveOutcome>;
  enrollmentState(): Promise<{ enrollmentRef: string | null }>;
}
interface Outbox {
  status(): { items: number; heldForEnrollment: number };
  subscribe(fn: () => void): () => void;
  start(): Promise<unknown>; stop(): void;
  enqueue(args: { report: { id: string }; media: null; enrollmentRef: string; includeDiagnostics: false }): Promise<unknown>;
}
interface Prepared { report: { id: string }; media: Blob | null }
export interface FeedbackSdk {
  supportedPlaytestOrigin(origin: string): boolean;
  createPlaytestAccess(options: Record<string, unknown>): Access;
  createDurableFeedback(options: Record<string, unknown>): Outbox;
  prepareLocalFeedback(options: { blob: null; captureContext: Context; notes: string }): Promise<Prepared>;
}
export interface View {
  available: boolean; connected: boolean; canSend: boolean; state: string;
  notice: string | null; queued: number; held: number;
}
export interface FeedbackRuntime {
  status(): View; subscribe(fn: () => void): () => void;
  onReceived(fn: () => void): () => void;
  start(): void; stop(): void; dispose(): void;
  connect(invitation: string): Promise<void>; disconnect(): Promise<void>;
  openEnrollment(): Promise<string | null>;
  send(notes: string, context: Context, enrollmentRef: string): Promise<void>;
}
const unavailable = () => { throw new Error('Sending is unavailable. Save your note to a file instead.'); };
export function exportRuntime(): FeedbackRuntime {
  const view: View = { available: false, connected: false, canSend: false, state: 'export-only', notice: null, queued: 0, held: 0 };
  return { status: () => view, subscribe: () => () => {}, onReceived: () => () => {},
    start() {}, stop() {}, dispose() {}, async openEnrollment() { return null; },
    async connect() { unavailable(); }, async disconnect() { unavailable(); }, async send() { unavailable(); } };
}

interface Transport { fetchImpl: typeof fetch; send: (...args: never[]) => Promise<unknown> }
export function createFeedbackRuntime(options: {
  sdk: FeedbackSdk | null; binding: Binding | null; origin: string | undefined; transport?: Transport;
}): FeedbackRuntime {
  const { sdk, binding, origin, transport } = options;
  if (binding !== null && binding !== APPROVED_BINDING &&
      (!transport || typeof transport.fetchImpl !== 'function' || typeof transport.send !== 'function')) {
    throw new Error('Test bindings require mocked access and delivery');
  }
  if (!sdk || !binding || !origin || !binding.origins.includes(origin) || !sdk.supportedPlaytestOrigin(origin)) return exportRuntime();
  const access = sdk.createPlaytestAccess({ gameId: binding.gameId, buildSha: null, origin,
    ...(transport ? { fetchImpl: transport.fetchImpl } : {}) });
  const listeners = new Set<() => void>();
  const received = new Set<() => void>();
  const pendingIds = new Set<string>();
  let disposed = false;
  let started = false;
  const changed = () => { for (const fn of listeners) { try { fn(); } catch { /* UI cannot affect storage. */ } } };
  const outbox = sdk.createDurableFeedback({ gameId: binding.gameId, buildSha: null, endpoint: access.endpoint,
    enrollment: access, ...(transport ? { send: transport.send } : {}),
    onReceipt: (receipt: { id?: string; gameId?: string; status?: string }) => {
      if (disposed || receipt.gameId !== binding.gameId || receipt.status !== 'ready' ||
          typeof receipt.id !== 'string' || !pendingIds.delete(receipt.id)) return;
      for (const fn of received) { try { fn(); } catch { /* UI cannot affect delivery. */ } }
    },
  });
  const unsubscribers = [access.subscribe(changed), outbox.subscribe(changed)];
  let retry: { text: string; context: Context; ref: string; prepared: Prepared } | null = null;
  const ensure = () => { if (disposed) throw new Error('Feedback is closed.'); };
  return {
    status() {
      if (disposed) return exportRuntime().status();
      const view = access.status(), queue = outbox.status();
      return { available: true, connected: view.connected, canSend: view.canCapture, state: view.state,
        notice: view.notice, queued: queue.items, held: queue.heldForEnrollment };
    },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    onReceived(fn) { received.add(fn); return () => { received.delete(fn); }; },
    start() {
      if (disposed || started) return;
      started = true;
      void access.start().catch(changed); void outbox.start().catch(changed);
    },
    stop() { started = false; outbox.stop(); access.stop(); },
    dispose() {
      if (disposed) return;
      disposed = true; outbox.stop(); access.dispose();
      for (const unsubscribe of unsubscribers) unsubscribe();
      listeners.clear(); received.clear(); pendingIds.clear(); retry = null;
    },
    async connect(invitation) {
      ensure();
      if (!/^[A-Za-z0-9_-]{43}$/.test(invitation)) throw new Error('Enter the invite code exactly as you received it.');
      let ok = false;
      try { ok = await access.connect(invitation); } catch { /* Raw SDK errors may contain sensitive data. */ }
      if (!ok) throw new Error('Connection could not be confirmed. Check Feedback settings.');
    },
    async disconnect() {
      ensure(); retry = null;
      let result;
      try { result = await access.disconnect(); } catch { throw new Error('Couldn’t disconnect. Try again.'); }
      if (!result.forgotten) throw new Error('Couldn’t disconnect. Try again.');
      if (result.revoked === false) throw new Error('Disconnected on this device. The developer could not confirm revocation.');
    },
    async openEnrollment() {
      ensure();
      try { return (await access.enrollmentState()).enrollmentRef; } catch { throw new Error('Feedback storage is unavailable.'); }
    },
    async send(notes, context, ref) {
      ensure();
      let currentRef;
      try { currentRef = (await access.enrollmentState()).enrollmentRef; } catch { throw new Error('Feedback storage is unavailable.'); }
      if (!access.status().canCapture || context.gameId !== binding.gameId || currentRef !== ref) {
        throw new Error('Your feedback connection changed. Reopen Feedback settings.');
      }
      const text = reviewedNotes(notes);
      let prepared;
      try {
        prepared = retry && retry.text === text && retry.context === context && retry.ref === ref
          ? retry.prepared : await sdk.prepareLocalFeedback({ blob: null, captureContext: context, notes: text });
      } catch { throw new Error('Couldn’t prepare this note. Save to file instead.'); }
      ensure();
      retry = { text, context, ref, prepared };
      pendingIds.add(prepared.report.id);
      try {
        const saved = await outbox.enqueue({ report: prepared.report, media: null, enrollmentRef: ref, includeDiagnostics: false });
        const ack = saved as { id?: unknown; gameId?: unknown; status?: unknown } | null;
        if (!ack || ack.id !== prepared.report.id || ack.gameId !== binding.gameId || ack.status !== 'saved-local') {
          throw new Error('Unconfirmed local save');
        }
      } catch (error) {
        pendingIds.delete(prepared.report.id);
        const code = (error as { code?: string })?.code;
        if (code === 'enrollment-changed' || code === 'invalid-input') retry = null;
        throw new Error(code === 'storage-full' ? 'Device storage is full. Save to file instead.' :
          'Couldn’t confirm your note was saved. Try Send again, or save to file.');
      }
      retry = null;
    },
  };
}

// The false compile-time branch removes the entire private implementation from public output.
let shared: FeedbackRuntime | undefined;
export function getFeedbackRuntime(): FeedbackRuntime {
  return shared ??= __PRIVATE_FEEDBACK__
    ? createFeedbackRuntime({ sdk: selectedSdk, binding: APPROVED_BINDING, origin: globalThis.location?.origin })
    : exportRuntime();
}
