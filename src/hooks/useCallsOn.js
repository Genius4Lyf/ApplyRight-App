import { useEffect, useState } from 'react';
import { isBuildCallAvailable } from '../lib/ariaLive';

/**
 * Whether ARIA calls are on for users, so call minutes and call packs only show while a
 * call can actually be started. The same check as the New CV's Call option: the server's
 * ARIA call engine (Admin > Settings). Off, or Realtime (which offers no call anywhere in
 * the app), hides them; switching to ElevenLabs brings them back (GENIUS, Dec 21 2026:
 * "Lets turn off call mode on the applyright app"). False until the server answers, so
 * nothing flashes in and out.
 */
export default function useCallsOn(enabled = true) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    isBuildCallAvailable().then((yes) => {
      if (live) setOn(!!yes);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return on;
}
