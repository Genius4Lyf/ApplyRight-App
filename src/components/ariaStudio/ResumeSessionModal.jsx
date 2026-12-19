import React, { useEffect } from 'react';
import AriaStarMark from '../AriaStarMark';
import { useTranslation, Trans } from 'react-i18next';

// "Pick up where you left off?"
//
// A page load used to re-bind the last draft on its own, which dropped you back into the
// middle of a conversation you may have reloaded to get OUT of. Now the Studio comes up at
// its home and asks.
//
// THE FRAMING MATTERS MORE THAN THE BUTTONS. Nothing here is destructive and the copy has
// to say so plainly, or "Start fresh" reads as "throw my CV away". Declining only stops
// the Studio pointing at that draft; the CV, and the whole conversation on it, stay on the
// server and in the CV list either way.
//
// Continuing is the default action and takes the primary button: it is what someone who
// refreshed by accident wants, and it is the answer that costs nothing to change your
// mind about.
const ResumeSessionModal = ({ session, busy, onResume, onDismiss }) => {
  const { t } = useTranslation();

  // Escape declines. On DOCUMENT rather than the dialog: an onKeyDown on an unfocused div
  // never fires, so the handler would have looked right and done nothing.
  useEffect(() => {
    if (!session) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onDismiss?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [session, onDismiss]);

  if (!session) return null;

  const name = session.title || t('ariaStudio.resumeSession.untitled');

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-resume-title"
    >
      {/* Scrim — a real button, so dismissing by clicking outside is keyboard- and
          screen-reader-coherent rather than a click handler on a plain div. */}
      <button
        type="button"
        aria-label={t('ariaStudio.resumeSession.startFresh')}
        onClick={onDismiss}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      {/* The same calm card as sign out: ARIA's mark, the question, the CV by name, and two
          clear choices. No icon tile, no grey. */}
      <div className="ar-sheet relative w-full max-w-[380px] rounded-[28px] bg-white p-6 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.35)] dark:bg-slate-800 dark:shadow-black/50">
        <AriaStarMark size={36} />
        <h3
          id="studio-resume-title"
          className="ar-sheet-title mt-4 text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white"
        >
          {t('ariaStudio.resumeSession.title')}
        </h3>
        <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
          <Trans
            i18nKey="ariaStudio.resumeSession.body"
            values={{ name }}
            components={{
              b: <span className="font-semibold text-slate-900 dark:text-white" />,
            }}
          />
        </p>
        {/* The reassurance is the point of this modal, not a footnote to it. */}
        <p className="mt-2 text-[14px] leading-relaxed text-slate-500 dark:text-slate-400">
          {t('ariaStudio.resumeSession.safeEitherWay')}
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            disabled={busy}
            className="h-12 w-full rounded-full bg-slate-900 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-slate-900"
          >
            {busy ? t('ariaStudio.resumeSession.opening') : t('ariaStudio.resumeSession.continue')}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            disabled={busy}
            className="h-12 w-full rounded-full text-[15px] font-semibold text-slate-600 transition-colors hover:bg-slate-900/[0.04] disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/[0.06]"
          >
            {t('ariaStudio.resumeSession.startFresh')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResumeSessionModal;
