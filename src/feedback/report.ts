// Game-owned export format. It works without any SDK, enrollment or network.
export const NOTES_LIMIT = 2000;
const EXPORT_GAME_ID = 'thimble-and-thorn';
export interface Scene { scene: string; seed?: number | string | null }
export interface Context { gameId: string; buildSha: null; scene: string; seed: string | null; capturedAt: string }
export function captureContext(scene: Scene, now = Date.now): Context {
  return { gameId: EXPORT_GAME_ID, buildSha: null, scene: scene.scene.slice(0, 120),
    seed: scene.seed == null ? null : String(scene.seed), capturedAt: new Date(now()).toISOString() };
}
export function reviewedNotes(notes: string): string {
  const inputEndedAtCap = notes.length === NOTES_LIMIT && /[A-Za-z0-9_-]$/.test(notes);
  const redacted = notes.trim()
    .replace(/(?<![A-Za-z0-9_-])(?:ghp_|gho_|github_pat_)[A-Za-z0-9_]+/g, '[removed]')
    // Three dotted parts look like a credential when the first starts as a JWT
    // header does, the last is long enough to be a signature, or both outer parts
    // are long. Ordinary versions, filenames and domains stay.
    .replace(/(?<![A-Za-z0-9_-])([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-])/g,
      (match, first: string, last: string) => first.startsWith('eyJ') || last.length >= 20 || (first.length >= 8 && last.length >= 8) ? '[removed]' : match)
    .replace(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{32,}(?![A-Za-z0-9_-])/g, '[removed]');
  let text = redacted.slice(0, NOTES_LIMIT);
  // Browsers may already have cut pasted text at maxLength. Remove a trailing
  // token-shaped fragment whenever the cap is reached, even with no lookahead.
  if (text.length === NOTES_LIMIT || inputEndedAtCap) text = text.replace(/[A-Za-z0-9_-]+$/, '').trimEnd();
  if (!text || text.replaceAll('[removed]', '').trim() === '') throw new Error('Write a note first.');
  return text;
}
export function exportNote(context: Context, notes: string) {
  const id = crypto.randomUUID();
  const report = { v: 1, ...context, id, notes: reviewedNotes(notes), media: null };
  return { name: `${EXPORT_GAME_ID}-${id}.json`, blob: new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }) };
}
export function downloadNote(file: ReturnType<typeof exportNote>) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url; link.download = file.name; link.hidden = true;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
