// How the user likes to talk on an ARIA call: push to talk ('hold', the approved default:
// the big button on the call screen) or hands-free. Kept on this device, like the call
// settings' tips flag, because it is about the room they are in as much as about them.
export const TALK_MODE_KEY = 'applyright-aria-talk-mode';
export const TALK_MODES = ['hold', 'hands-free'];
export const DEFAULT_TALK_MODE = 'hold';

export function readTalkMode() {
  try {
    const v = localStorage.getItem(TALK_MODE_KEY);
    if (TALK_MODES.includes(v)) return v;
  } catch {
    /* storage unavailable: use the default */
  }
  return DEFAULT_TALK_MODE;
}

export function writeTalkMode(mode) {
  if (!TALK_MODES.includes(mode)) return;
  try {
    localStorage.setItem(TALK_MODE_KEY, mode);
  } catch {
    /* not saved; the call still switches */
  }
}
