import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation, Trans } from 'react-i18next';

// What deleting a row actually destroys depends entirely on which kind it is, so the
// confirm does too:
//
//   TAILORING   → a disposable copy, regenerable in two minutes from its source. Plain
//                 delete, named so they know which one.
//   BUILD       → the master CV they may have spent twenty minutes writing. Deleting it
//                 from a hover trash icon would be a trap, so the SAFE option
//                 ("Remove from Studio" — keeps the CV, drops it from the rail) is the
//                 default, with the real delete demoted to a secondary destructive action.
//   APPLICATION → a job analysis. It costs credits to run again, which is worth saying,
//                 but it holds no writing of the user's — so a plain delete, and no
//                 "remove from Studio": an analysis has no life outside the Studio to be
//                 removed to.
//
// The asymmetry is deliberate: the three objects genuinely differ in value, and a single
// uniform confirm would either over-warn on copies or under-warn on masters.
const DeleteSessionModal = ({ session, busy, onCancel, onRemove, onDelete }) => {
  const { t } = useTranslation();
  // Escape closes it. On DOCUMENT, not the scrim: an onKeyDown on an unfocused div
  // never fires, so the handler would have looked right and done nothing.
  const cancelRef = useRef(null);
  useEffect(() => {
    if (!session) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [session, onCancel]);

  if (!session || typeof document === 'undefined') return null;

  const isBuild = session.kind === 'build';
  const isApplication = session.kind === 'application';
  const name = session.jobTitle || session.title || t('ariaStudio.deleteSession.untitledSession');

  const bold = <span className="font-semibold text-slate-800 dark:text-slate-100" />;
  const title = isBuild
    ? t('ariaStudio.deleteSession.removeThisCv')
    : isApplication
      ? t('ariaStudio.deleteSession.deleteThisAnalysis')
      : t('ariaStudio.deleteSession.deleteThisTailoring');

  // Pill buttons, as on the sign-out card: dark for the action we lead with, red text for
  // the one that destroys work when it is not the lead, quiet text for Cancel.
  const pill =
    'h-12 w-full rounded-full text-[15px] font-semibold transition disabled:opacity-50 focus:outline-none focus-visible:ring-2';
  const deleteLabel =
    busy === 'delete'
      ? t('ariaStudio.deleteSession.deleting')
      : isBuild
        ? t('ariaStudio.deleteSession.deleteEverywhere')
        : isApplication
          ? t('common.delete')
          : t('ariaStudio.deleteSession.deleteOnly');

  // DRAWN LIKE THE SIGN-OUT CARD (GENIUS, Dec 20: "the confirm delete modal on a cv needs
  // a redesign"). The old box had a red bin in a pink circle, a bold heading and square
  // buttons side by side, which read as an alarm. Now: a calm rounded card in the middle
  // of the screen, the question, one or two plain sentences, and the choices stacked as
  // full-width pills. A master CV still leads with the safe choice (take it out of the
  // Studio, keep the CV); a copy or an analysis leads with a red Delete.
  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-5 animate-in fade-in duration-200"
      data-delete-session=""
    >
      {/* Scrim: a real button, so a tap outside cancels for keyboard and screen readers
          too, not only for a pointer. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={t('common.cancel')}
        onClick={busy ? undefined : onCancel}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="studio-delete-title"
        aria-describedby="studio-delete-body"
        className="ar-sheet relative w-full max-w-[380px] rounded-[28px] bg-white p-6 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.35)] dark:bg-slate-800 dark:shadow-black/50"
      >
        <h3
          id="studio-delete-title"
          className="ar-sheet-title text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white"
        >
          {title}
        </h3>
        <p
          id="studio-delete-body"
          className="mt-1.5 text-[15px] leading-relaxed text-slate-500 dark:text-slate-400"
        >
          {isApplication ? (
            <>
              <Trans
                i18nKey="ariaStudio.deleteSession.applicationBody"
                values={{ name }}
                components={{ b: bold }}
              />{' '}
              {t('ariaStudio.deleteSession.cannotUndo')}
            </>
          ) : isBuild ? (
            <Trans
              i18nKey="ariaStudio.deleteSession.buildBodyShort"
              values={{ name }}
              components={{ b: bold }}
            />
          ) : (
            <>
              <Trans
                i18nKey="ariaStudio.deleteSession.tailorBody"
                values={{ name }}
                components={{ b: bold }}
              />
              {session.sourceTitle ? (
                <>
                  {' '}
                  <Trans
                    i18nKey="ariaStudio.deleteSession.originalNotAffected"
                    values={{ source: session.sourceTitle }}
                    components={{ b: bold }}
                  />
                </>
              ) : null}{' '}
              {t('ariaStudio.deleteSession.cannotUndo')}
            </>
          )}
        </p>

        <div className="mt-6 flex flex-col gap-2">
          {isBuild ? (
            <>
              <button
                type="button"
                onClick={() => onRemove?.(session)}
                disabled={!!busy}
                className={`${pill} bg-slate-900 text-white active:scale-[0.98] focus-visible:ring-slate-900/30 dark:bg-white dark:text-slate-900 dark:focus-visible:ring-white/40`}
              >
                {busy === 'remove'
                  ? t('ariaStudio.deleteSession.removing')
                  : t('ariaStudio.deleteSession.removeFromStudio')}
              </button>
              <button
                type="button"
                onClick={() => onDelete?.(session)}
                disabled={!!busy}
                className={`${pill} text-rose-600 hover:bg-rose-600/[0.06] focus-visible:ring-rose-400/40 dark:text-rose-400 dark:hover:bg-rose-400/[0.08]`}
              >
                {deleteLabel}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDelete?.(session)}
              disabled={!!busy}
              className={`${pill} bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.98] focus-visible:ring-rose-400/50`}
            >
              {deleteLabel}
            </button>
          )}
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={!!busy}
            className={`${pill} text-slate-600 hover:bg-slate-900/[0.04] focus-visible:ring-slate-900/20 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:focus-visible:ring-white/30`}
          >
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DeleteSessionModal;
