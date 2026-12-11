// Local type declarations for the vendored playtest-access.mjs (not upstream; see MANIFEST.json localTypes).
// Only the surface Thimble & Thorn uses.
export type AccessState =
  | 'unsupported-origin' | 'disconnected' | 'checking' | 'connecting' | 'disconnecting' | 'connected'
  | 'offline' | 'stopped' | 'migration-required' | 'storage-unavailable'
  | 'expired' | 'access-required' | 'connection-uncertain' | 'enrollment-response-rejected';

export type AccessNotice = 'expired' | 'access-required' | 'connection-uncertain' | 'enrollment-response-rejected' | 'migration-required';
export type AccessNoticeReason = 'invalid-deadline' | 'invalid-token' | 'wrong-game' | 'invalid-response';

export interface AccessStatus {
  readonly state: AccessState;
  readonly connected: boolean;
  readonly enrolled: boolean;
  readonly canCapture: boolean;
  readonly notice: AccessNotice | null;
  readonly noticeReason: AccessNoticeReason | null;
  readonly expiresAt: string | null;
}

export interface EnrollmentState { readonly enrollmentRef: string | null; readonly active: boolean }

export interface PlaytestAccess {
  readonly endpoint: string;
  status(): AccessStatus;
  subscribe(fn: (status: AccessStatus) => void): () => void;
  start(): Promise<AccessStatus>;
  stop(): void;
  connect(invitation: string): Promise<boolean>;
  disconnect(): Promise<{ forgotten: boolean; revoked: boolean | null }>;
  getToken(): Promise<string | undefined>;
  getTokenFor(ref: string): Promise<string | undefined>;
  onEnrollmentChange(fn: (change: { enrollmentRef: string | null }) => unknown): () => void;
  enrollmentState(): Promise<EnrollmentState>;
  dispose(): void;
}

export interface PlaytestAccessOptions {
  gameId: string;
  buildSha?: string | null;
  origin?: string;
  store?: unknown;
  indexedDB?: unknown;
  fetchImpl?: typeof fetch;
  now?: () => number;
  retryDelay?: (ms: number) => Promise<unknown>;
  accessTimeoutMs?: number;
  events?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | undefined;
  onChange?: (status: AccessStatus) => void;
}

export function supportedPlaytestOrigin(origin: string | undefined): boolean;
export function createPlaytestAccess(options: PlaytestAccessOptions): PlaytestAccess;
