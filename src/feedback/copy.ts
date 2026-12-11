import type { AccessStatus } from './runtime';

// Testers never see the SDK's name: the product word is "feedback" and the recipient is "the developer".

export const DISCLOSURE =
  'Connecting lets you send written notes to the developer. Nothing is sent until you press Send. ' +
  'Notes are saved on this device first and sent when you are online. No screenshots, logs or performance data are collected.';

// Every origin the SDK can't enroll from: a file, a sandboxed or opaque preview, or a non-secure (non-loopback http) page.
export const EXPORT_ONLY =
  'This copy of the game can’t send feedback from where it’s running: opened from a file, inside a sandboxed preview, ' +
  'or from a web address that isn’t https. You can still write feedback and save it to a file, then send that file to the developer yourself.';

export const EXPORT_HINT = 'Save to file downloads your note as a small text file. Nothing is sent.';

const STATE: Record<AccessStatus['state'], string> = {
  'unsupported-origin': 'Sending isn’t available here. Save feedback to a file instead.',
  disconnected: 'Not connected.',
  checking: 'Checking connection…',
  connecting: 'Connecting…',
  disconnecting: 'Disconnecting…',
  connected: 'Connected.',
  offline: 'Connection unavailable. Saved feedback stays on this device and is sent later.',
  stopped: 'Connected, but sending is paused.',
  'migration-required': 'A saved connection needs a choice. Enter a new invite code or disconnect.',
  'storage-unavailable': 'This browser could not remember the connection. Check site storage and try again.',
  expired: 'Your feedback access expired. Enter a new invite code.',
  'access-required': 'Your feedback access is no longer valid. Enter a new invite code.',
  'connection-uncertain': 'The connection could not be confirmed. Enter the invite code again.',
  'enrollment-response-rejected': 'This game could not accept the connection. Ask the developer for a new invite code or a newer build.',
};

export function statusText(status: AccessStatus, now: () => number = Date.now): string {
  if (status.connected && status.expiresAt) {
    const days = Math.max(0, Math.ceil((Date.parse(status.expiresAt) - now()) / 86_400_000));
    return `Connected. Access lasts ${days} more day${days === 1 ? '' : 's'}.`;
  }
  return STATE[status.state] ?? 'Not connected.';
}

/** Shown outside Settings and at startup until the player replaces the code or disconnects. */
export function noticeText(status: AccessStatus): string | null {
  switch (status.notice) {
    case null: return null;
    case 'expired': return 'Feedback access expired. Your notes still save on this device. Enter a new invite code in Feedback settings to send them.';
    case 'access-required': return 'Feedback access is no longer valid. Your notes still save on this device. Enter a new invite code in Feedback settings.';
    case 'connection-uncertain': return 'Feedback could not confirm the last connection. Open Feedback settings to try the invite code again.';
    case 'enrollment-response-rejected':
      return status.noticeReason === 'wrong-game'
        ? 'That invite code is for a different game. Ask the developer for a Thimble & Thorn invite code.'
        : 'This game could not accept the feedback connection. Ask the developer for a new invite code or a newer build.';
    case 'migration-required': return 'A saved feedback connection needs a choice. Open Feedback settings.';
    default: return 'Feedback needs attention. Open Feedback settings.';
  }
}

export function enqueueErrorText(code: unknown): string {
  switch (code) {
    case 'storage-full': return 'This device’s feedback storage is full. Save your note to a file instead.';
    case 'storage-uncertain': return 'Couldn’t confirm your note was saved. Press Send again; it won’t be duplicated.';
    case 'enrollment-changed': return 'Your feedback connection changed. Check your note and press Send again.';
    case 'invalid-input': return 'Write a note first.';
    default: return 'Couldn’t save your note on this device. Try again, or save it to a file.';
  }
}
