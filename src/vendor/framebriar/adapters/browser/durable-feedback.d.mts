// Local type declarations for the vendored durable-feedback.mjs (not upstream; see MANIFEST.json localTypes).
// Only the surface Thimble & Thorn uses.
import type { EnrollmentState } from './playtest-access.mjs';

export interface OutboxStatus {
  readonly state: 'checking' | 'available' | 'storage-unavailable';
  readonly items: number;
  readonly bytes: number;
  readonly maxItems: number;
  readonly maxBytes: number;
  readonly blocked?: number;
  readonly heldForEnrollment: number;
  readonly heldBytes: number;
  readonly releaseToken: string | null;
  readonly clearToken: string | null;
  readonly retention: 'until-delivered-or-cleared';
}

export interface Receipt { readonly id: string; readonly gameId: string; readonly status: 'ready' | 'processed' }

export interface SavedLocal { readonly id: string; readonly gameId: string; readonly status: 'saved-local'; readonly sent: false }

export interface FeedbackOutbox {
  status(): OutboxStatus;
  subscribe(fn: (status: OutboxStatus) => void): () => void;
  start(): Promise<void>;
  stop(): void;
  resume(): Promise<void>;
  clear(): Promise<OutboxStatus>;
  enqueue(args: {
    report: unknown;
    media: Blob | null;
    enrollmentRef: string | null;
    signal?: AbortSignal;
    includeDiagnostics?: boolean;
  }): Promise<SavedLocal>;
}

export interface DurableFeedbackOptions {
  gameId: string;
  buildSha?: string | null;
  endpoint: string;
  enrollment: {
    enrollmentState(): Promise<EnrollmentState>;
    getTokenFor(ref: string): Promise<string | undefined>;
    subscribe?: (fn: (status: { state: string }) => void) => () => void;
    onEnrollmentChange?: (fn: (change: { enrollmentRef: string | null }) => unknown) => () => void;
  };
  queue?: unknown;
  indexedDB?: unknown;
  now?: () => number;
  events?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | undefined;
  isOnline?: () => boolean;
  onChange?: (status: OutboxStatus) => void;
  onReceipt?: (receipt: Receipt) => void;
  send?: (args: { report: unknown; media: Blob | null; endpoint: string; getToken: () => Promise<string | undefined>; signal: AbortSignal }) => Promise<unknown>;
}

export function createDurableFeedback(options: DurableFeedbackOptions): FeedbackOutbox;
