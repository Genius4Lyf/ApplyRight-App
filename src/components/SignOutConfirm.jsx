import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// The sign-out confirmation dialog — a single shared implementation so every place
// sign-out can be triggered (the top navbar's account menu, the Aria Studio sidebar's
// profile popover) shows the exact same confirm, rather than each mount owning its own
// copy. Each caller owns its own `open` boolean; this component is purely controlled.
//
// Calm on purpose: no red alarm icon, just the question and two clear choices. On a
// phone it rises from the bottom as a sheet, where the thumb already is; on a wider
// screen it sits in the middle. Escape or a tap outside cancels.
const SignOutConfirm = ({ open, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] animate-in fade-in duration-200 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label={t('common.cancel')}
        onClick={onCancel}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sign-out-title"
        aria-describedby="sign-out-body"
        className="ar-sheet relative w-full max-w-[380px] rounded-[28px] bg-white p-6 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.35)] dark:bg-slate-800 dark:shadow-black/50"
      >
        <h3
          id="sign-out-title"
          className="ar-sheet-title text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white"
        >
          {t('nav.logout.title')}
        </h3>
        <p
          id="sign-out-body"
          className="mt-1.5 text-[15px] leading-relaxed text-slate-500 dark:text-slate-400"
        >
          {t('nav.logout.body')}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className="h-12 w-full rounded-full bg-slate-900 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] dark:bg-white dark:text-slate-900"
          >
            {t('nav.logout.confirm')}
          </button>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="h-12 w-full rounded-full text-[15px] font-semibold text-slate-600 transition-colors hover:bg-slate-900/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:focus-visible:ring-white/30"
          >
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SignOutConfirm;
