import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
// eslint-disable-next-line no-unused-vars
import { motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// A ROOM, NOT A DROPDOWN.
//
// The role being built used to open as a panel hanging off a card in the middle of the
// conversation: half the screen, the chat still scrolling behind it, the composer still
// docked under it. That is a peek. When someone taps "Accounting Intern · SLB" they want
// to look at the role, so they get the whole screen for it: no chat box, no side panel
// button, no heart. The X is the only way back, and it puts all of those back exactly as
// they were (nothing underneath is unmounted, so a half-typed answer is still there).
//
// One shell for every room — the role being built and the job description share it — so
// the two read as the same kind of place, and so the X, the scroll and the safe areas
// are written once.
//
// Portalled to <body> because it has to cover chrome that lives OUTSIDE the chat column:
// the header pills, and on a phone the bottom nav.
const FocusRoom = ({ open, onClose, eyebrow, icon, title, subtitle, footer, children, label }) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const closeRef = useRef(null);

  // Escape closes, like every other sheet in the Studio. Focus lands on the X so a
  // keyboard user arrives somewhere and the room can be left without hunting.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    window.requestAnimationFrame?.(() => closeRef.current?.focus());
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={label || title}
      data-focus-room=""
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.22, ease: 'easeOut' }}
      className="fixed inset-0 z-[150] flex flex-col bg-white pt-[env(safe-area-inset-top)] dark:bg-slate-900"
    >
      {/* The top row has the same shape as the Studio header it replaces: a round
          control on the left at the same size and position as the side panel button,
          so the X sits where the thumb already is. */}
      <div className="flex shrink-0 items-center gap-3 px-3 pt-2 sm:px-4">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_10px_rgba(15,23,42,0.08)] transition-colors hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:shadow-black/30 dark:hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        {eyebrow && (
          <span className="ar-room-eyebrow inline-flex min-w-0 items-center gap-1.5 rounded-full border border-emerald-200/80 px-2.5 py-1 text-[12.5px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-400">
            {icon}
            <span className="truncate">{eyebrow}</span>
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-[600px] px-5 pb-8 pt-6">
          <h2 className="ar-room-title text-[26px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1.5 text-[15px] text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
          <div className="mt-6">{children}</div>
        </div>
      </div>

      {footer && (
        <div className="ar-room-footer shrink-0 border-t border-black/[0.06] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto w-full max-w-[600px]">{footer}</div>
        </div>
      )}
    </motion.div>,
    document.body
  );
};

export default FocusRoom;
