import { useEffect, useState } from 'react';

// How much the visible viewport has to shrink before we call it a keyboard. A phone
// keyboard takes 250px or more; the browser's own toolbars moving in and out take well
// under 100. Anything between is treated as "no keyboard".
export const KEYBOARD_MIN_PX = 150;

// Is the phone's keyboard up for a message box inside `containerRef`?
//
// Focus alone is not the answer. Closing the keyboard on a phone often does NOT blur the
// field: iOS's keyboard-down key, Android's back button and a swipe all hide the keys and
// leave the cursor where it was. Anything that waited for a blur (the bottom nav, here)
// stayed hidden until the next tap somewhere else, with nothing on screen to say why.
//
// So this follows the keyboard itself, through the VISUAL viewport, which shrinks by the
// keyboard's height on both iOS and Android while the layout viewport may not:
//
//   focus lands in the box     -> up straight away (the keys are on their way, and hiding
//                                 the bar now stops it jumping up with them)
//   viewport shrinks           -> still up
//   viewport grows back        -> down, even though the box still has focus
//   tap the same box again     -> the keys come back, the viewport shrinks, up again
//   focus leaves the box       -> down
//
// The height read is the smaller of the visual viewport and the window, and both resize
// events are followed: iOS shrinks only the visual viewport, Android can shrink either,
// and a desktop browser emulating a phone may resize only the window.
// Where there is no visualViewport (old browsers, jsdom), it falls back to focus alone,
// which is what it did before.
const usePhoneKeyboard = ({ enabled, containerRef }) => {
  const [up, setUp] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const isMessageBox = (el) =>
      el instanceof HTMLTextAreaElement && !!containerRef.current?.contains(el);

    let focused = isMessageBox(document.activeElement);
    // The viewport's height with no keyboard. Learned while nothing is focused, and only
    // ever raised while something is, so the keyboard's own height never becomes it.
    const height = () => Math.min(vv.height, window.innerHeight || vv.height);
    let base = vv ? height() : 0;
    let keysSeen = false;

    const onFocusIn = (e) => {
      // Moving straight from one box to another fires focusin on the next one, so this
      // is also where leaving for something that is not a message box is noticed.
      focused = isMessageBox(e.target);
      keysSeen = false;
      setUp(focused);
    };
    const onFocusOut = (e) => {
      if (!isMessageBox(e.target)) return;
      focused = false;
      keysSeen = false;
      setUp(false);
    };
    const onResize = () => {
      if (!vv) return;
      const h = height();
      if (!focused) {
        base = h;
        return;
      }
      base = Math.max(base, h);
      const keyboard = h < base - KEYBOARD_MIN_PX;
      if (keyboard) {
        keysSeen = true;
        setUp(true);
      } else if (keysSeen) {
        // The keys were up and have gone, with the box still focused: the keyboard was
        // dismissed without a blur. Only after they were SEEN, so the resize events that
        // arrive before the keyboard finishes opening don't flash the bar back in.
        setUp(false);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    vv?.addEventListener('resize', onResize);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      vv?.removeEventListener('resize', onResize);
      // Off with the listeners: a bar that comes back later must not start hidden.
      setUp(false);
    };
  }, [enabled, containerRef]);

  return enabled && up;
};

export default usePhoneKeyboard;
