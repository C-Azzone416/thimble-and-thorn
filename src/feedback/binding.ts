export interface Binding { readonly gameId: string; readonly origins: readonly string[] }
// No approved game, origin or service. Requires owner provisioning and separate review.
// Never derive this from environment variables, URL parameters or browser storage.
export const APPROVED_BINDING: Binding | null = null;
