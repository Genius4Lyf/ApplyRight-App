import { useCallback, useEffect, useRef, useState } from 'react';

// How long each cue stays on the call screen. 'sending' stays until the answer comes back.
const CUE_MS = { heard: 2500, missed: 4000, failed: 4000, short: 3000 };

/**
 * The call screen's cue for whether ARIA heard the caller (GENIUS, Dec 20 2026: "I'm
 * talking back on the browser to aria but I don't think my response is going through").
 * Feed `onHeard` to the call; pass `cue` to AriaCallScreen; call `clear` when they press
 * to talk again.
 */
export default function useHeardCue() {
  const [cue, setCue] = useState(null);
  const timer = useRef(null);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setCue(null);
  }, []);

  const onHeard = useCallback((kind) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setCue(kind || null);
    const ms = CUE_MS[kind];
    if (ms) {
      timer.current = setTimeout(() => {
        timer.current = null;
        setCue(null);
      }, ms);
    }
  }, []);

  useEffect(() => () => timer.current && clearTimeout(timer.current), []);

  return { cue, onHeard, clear };
}
