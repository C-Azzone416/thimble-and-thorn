declare const __PRIVATE_FEEDBACK__: boolean;
declare module 'virtual:thimble-feedback-sdk' {
  export const sdk: import('./runtime').FeedbackSdk | null;
}
