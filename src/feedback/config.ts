// Playtest feedback (#121). Private playtest only; text-only v1.
// This game's own id. Never another game's id or token; separate from every other game.
export const GAME_ID = 'thimble-and-thorn';

/** Report provenance only (not an access scope). A real 7–40 hex commit, or null when the build doesn't know it. */
export function buildShaFrom(value: unknown): string | null {
  return typeof value === 'string' && /^[a-f0-9]{7,40}$/.test(value) ? value : null;
}
export const BUILD_SHA = buildShaFrom(import.meta.env.VITE_BUILD_SHA);

/**
 * Telemetry, automatic capture and console/error capture are OFF, and there is no switch for them.
 * The SDK's telemetry module isn't vendored at all; these constants document the decision and are asserted by tests.
 */
export const TELEMETRY_ENABLED = false as const;
export const AUTOMATIC_CAPTURE_ENABLED = false as const;
export const CONSOLE_CAPTURE_ENABLED = false as const;
/** Screenshot review is deferred: the SDK has no DOM capture and v1 adds no dependency. */
export const SCREENSHOTS_ENABLED = false as const;
