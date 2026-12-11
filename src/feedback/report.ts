import { prepareLocalFeedback, type CaptureContext } from '../vendor/framebriar/adapters/browser/local-export.mjs';
import { BUILD_SHA, GAME_ID } from './config';

/** What the game knows when the composer opens. Allowlisted fields only: no DOM, logs or player text. */
export interface FeedbackScene {
  /** A short code such as "title" or "The Hedge/fight". */
  scene: string;
  seed?: number | string | null;
}

export const NOTES_LIMIT = 2000;

/** Frozen when the composer opens; editing the note never recaptures it. */
export function captureContext({ scene, seed }: FeedbackScene, now: () => number = Date.now): CaptureContext {
  return {
    gameId: GAME_ID,
    buildSha: BUILD_SHA,
    scene: scene.slice(0, 120),
    seed: seed == null ? null : String(seed),
    platform: 'web-desktop',
    input: 'mouse',
    capturedAt: new Date(now()).toISOString(),
    breadcrumbs: [],
  };
}

/** Text-only: blob is always null, so nothing is encoded and no media is attached. */
export function prepareTextReport(context: CaptureContext, notes: string) {
  return prepareLocalFeedback({ blob: null, captureContext: context, notes });
}

/** Starts a download of the reviewed report as JSON. No network, storage or token. */
export function downloadBlob(blob: Blob, filename: string, doc: Document = document) {
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  doc.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the URL.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
