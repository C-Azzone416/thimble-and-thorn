// Local type declarations for the vendored enrollment-store.mjs (not upstream; see MANIFEST.json localTypes).
// Tests use only the scoped storage name; the game never constructs a store directly.
export function createEnrollmentStore(options: {
  endpoint: string;
  gameId: string;
  indexedDB?: unknown;
  BroadcastChannel?: unknown;
}): { readonly name: string; close(): void };
