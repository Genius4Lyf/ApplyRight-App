// Is this a Netlify deploy preview or local dev? Only there does /__chat-look exist.
export const isChatLookPreviewHost = () =>
  typeof window !== 'undefined' &&
  (import.meta.env.DEV || /^deploy-preview-\d+--/.test(window.location.hostname));
