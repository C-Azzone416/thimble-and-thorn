// Local type declarations for the vendored local-export.mjs (not upstream; see MANIFEST.json localTypes).
export interface PreparedReport {
  readonly v: 1;
  readonly id: string;
  readonly gameId: string;
  readonly buildSha: string | null;
  readonly scene: string;
  readonly sessionId: string;
  readonly seed: string | null;
  readonly platform: string;
  readonly input: string;
  readonly capturedAt: string;
  readonly notes: string;
  readonly breadcrumbs: readonly unknown[];
  readonly media: null | { type: string; bytes: number; sha256: string };
}

export interface CaptureContext {
  gameId: string;
  buildSha: string | null;
  scene: string;
  seed: string | null;
  platform: string;
  input: 'mouse' | 'keyboard' | 'touch' | 'gamepad' | 'mixed' | 'unknown';
  capturedAt: string;
  breadcrumbs?: unknown[];
}

export function prepareLocalFeedback(args: { blob: Blob | null; captureContext: CaptureContext; notes?: string }): Promise<{
  report: PreparedReport;
  media: Blob | null;
  metadata: Blob;
  filenames: { media: string | null; metadata: string };
}>;
