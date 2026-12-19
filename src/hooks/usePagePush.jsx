import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LEFT_DRAWER_WIDTH } from '../components/ariaStudio/StudioOverlay';

// THE PAGE SLIDES ASIDE WHEN THE DRAWER OPENS, the way Aria Studio's chat does (and
// Claude Duet's): the page moves right by the drawer's width, shrinks a little, rounds its
// corners and dims, so the drawer covers it instead of sitting on top of it.
//
// GENIUS (Dec 2026): "the drawers should behave like when we are on chat". Aria Studio
// does this inline because its page is a fixed full-screen frame. The other pages are
// not all like that: the CV Studio editor scrolls the document on a phone. So the card
// here is measured when the drawer opens: whatever part of the page is on screen becomes
// the card (clip-path), and it scales around the middle of what you are looking at.
//
// Use: spread `pageProps` on the page's outermost element, and render `backdrop` inside
// it. Pair with <StudioOverlay pushesPage>, which then leaves the dimming to the page.
const SLIDE =
  'transition-[transform,clip-path] duration-300 ease-out motion-reduce:transition-none';

export default function usePagePush(open) {
  const nodeRef = useRef(null);
  const [frame, setFrame] = useState(null);
  // The off-white behind the card stays a moment after closing, so the card slides back
  // over it rather than over whatever the body is painted.
  const [backdropOn, setBackdropOn] = useState(false);

  const ref = useCallback((node) => {
    nodeRef.current = node;
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const el = nodeRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const top = Math.max(0, -rect.top);
    const bottom = Math.max(0, rect.height - top - vh);
    setFrame({ top, bottom, vh });
    setBackdropOn(true);
  }, [open]);

  useEffect(() => {
    if (open) return undefined;
    const timer = window.setTimeout(() => {
      setBackdropOn(false);
      setFrame(null);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [open]);

  const pushed = open && frame;
  const style = frame
    ? {
        transform: pushed ? `translateX(${LEFT_DRAWER_WIDTH}) scale(0.96)` : 'none',
        transformOrigin: `0px ${frame.top + frame.vh / 2}px`,
        clipPath: `inset(${frame.top}px 0px ${frame.bottom}px 0px round ${pushed ? 32 : 0}px)`,
      }
    : undefined;

  const backdrop = (
    <>
      {backdropOn &&
        createPortal(
          <div
            aria-hidden="true"
            className="ar-drawer fixed inset-0 -z-10 bg-[#f9f9f9] dark:bg-slate-900"
          />,
          document.body
        )}
      {/* The card's own dim. It never takes taps: the drawer's scrim closes the drawer. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 z-[100] bg-black/40 transition-opacity duration-300 ease-out motion-reduce:transition-none"
        style={{
          top: frame ? frame.top : 0,
          height: frame ? frame.vh : '100%',
          opacity: pushed ? 1 : 0,
        }}
      />
    </>
  );

  return { pageProps: { ref, style, className: SLIDE }, backdrop };
}
