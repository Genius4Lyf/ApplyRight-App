// ARIA'S VOICE, UNLOCKED ON THE TAP THAT STARTS THE CALL.
//
// Browsers only let a page play sound, or start an audio context, in answer to a tap. A call
// connects seconds after the tap (the CV is created, the call is reserved, the microphone is
// asked for, her first line is written), and by then Safari, and Chrome in some cases, will
// no longer play her greeting: the call opened with her words on screen and no voice, then
// with "your browser blocked ARIA's voice" (GENIUS, Dec 20 2026).
//
// So the Call button calls primeCallAudio() first, while the tap still counts. It starts a
// silent clip on a fresh audio element and wakes an audio context. The call then takes them
// (takePrimedAudio) and plays her voice through the element the browser already unlocked.

// A valid WAV with no samples: plays instantly and makes no sound.
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

// Long enough for a slow network between the tap and the call; past that, it isn't this call's.
const PRIMED_FOR_MS = 60000;

let primed = null;

export const primeCallAudio = () => {
  if (typeof window === 'undefined' || typeof window.Audio === 'undefined') return;
  try {
    const audio = new window.Audio();
    // iPhone: play in the page, not full screen.
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.src = SILENT_WAV;
    const p = audio.play?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    let ctx = null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      const r = ctx.resume?.();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    }
    if (primed?.ctx) {
      try {
        primed.ctx.close?.();
      } catch {
        /* an older one nobody took */
      }
    }
    primed = { audio, ctx, at: Date.now() };
  } catch {
    primed = null;
  }
};

export const takePrimedAudio = () => {
  const p = primed;
  primed = null;
  if (!p) return null;
  if (Date.now() - p.at > PRIMED_FOR_MS) {
    try {
      p.ctx?.close?.();
    } catch {
      /* stale */
    }
    return null;
  }
  return p;
};
