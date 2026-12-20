import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { bandOf } from '../../lib/applicationInsights';
import { BAND_TEXT } from '../../lib/noteStyles';
import { finishSummary } from '../../lib/studioFlow';
import { STUDIO_TAILORING_ENABLED } from '../../lib/studioFeatures';
import AriaCard from './AriaCard';
import { SectionStepper } from './CardTop';

// The end of a CV: it's done, here's what's in it, and the two ways to keep going.
//
// COMPACT ON PURPOSE (GENIUS, Dec 2026: "must it be a card that big"). It used to be a
// tall stack of paragraphs — the score, a line of contents, where the file was saved, a
// paragraph selling the CV Studio, then two full-width buttons, one with a note under it.
// On a phone, where every line in an Aria card grows to 17px, it filled the screen.
// Now it is one header row (tick, title, contents, the figure on the right), any note
// that changes what someone does next, and the two doors side by side. Everything it
// dropped was explanation, not information.
//
// The figures are honest either way. Build mode has no job to match against, so it shows
// how COMPLETE the CV is, never a match score. A tailoring shows the before → after from
// the baseline captured on the first scan, and says plainly when nothing moved rather
// than manufacturing a "+0 improvement".
//
// `aria-keep-size` lets the card set its own phone sizes (see index.css): without it the
// big figure and the one-line notes would all be forced to the same 17px.
const FinishCard = ({
  scan,
  draftId,
  onOpenEditor,
  busy,
  mode = 'tailor',
  progress, // buildProgress(cvData)
  contents, // { roles, projects, skills }
  onTailor, // start a NEW tailoring session from this CV
  onScan, // only when a job WAS supplied at build-start
  scanCost,
  // Open the live preview panel IN PLACE. Distinct from onOpenEditor, which opens the
  // CV Studio.
  onOpenPanel,
}) => {
  const { t } = useTranslation();
  const isBuild = mode === 'build';
  const summary = finishSummary(scan, t);
  const score = scan?.fitScore;
  const band = bandOf(score);

  const title =
    scan?.title ||
    t(isBuild ? 'ariaStudio.finishCard.yourNewCv' : 'ariaStudio.finishCard.yourTailoredCopy');

  const contentsLine = isBuild
    ? [
        contents?.roles
          ? t('ariaStudio.finishCard.contentsRoles', { count: contents.roles })
          : null,
        contents?.projects
          ? t('ariaStudio.finishCard.contentsProjects', { count: contents.projects })
          : null,
        contents?.skills ? t('ariaStudio.finishCard.contentsSkills', { n: contents.skills }) : null,
      ]
        .filter(Boolean)
        .join(' · ') || t('ariaStudio.finishCard.cvSaved')
    : null;

  const note = 'aria-keep-size text-[14px] leading-snug text-slate-500 dark:text-slate-400';
  const nextLink =
    'aria-keep-size inline-flex items-center gap-1 text-[14px] font-semibold text-slate-700 underline-offset-4 hover:text-slate-950 hover:underline disabled:opacity-50 dark:text-slate-200 dark:hover:text-white';

  return (
    <AriaCard cardKey="finish">
      <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {/* A finished build shows the six sections, ticked, where other cards show their
            one icon (Duet-style cards, GENIUS Dec 19 2026). */}
        {isBuild && progress?.status && (
          <div className="mb-4">
            <SectionStepper status={progress.status} />
          </div>
        )}
        <div className="flex items-start gap-3">
          {/* No tick badge here (GENIUS, Dec 2026: remove the green mark). "Ready to send"
              and the figure on the right already say it is finished. */}
          <div className="min-w-0 flex-1">
            <p className="ar-card-title aria-keep-size text-[17px] font-semibold leading-snug text-slate-900 dark:text-white sm:text-[16px]">
              {t('ariaStudio.finishCard.readyToSend')}
            </p>
            <p className="aria-keep-size mt-0.5 truncate text-[15px] leading-snug text-slate-600 dark:text-slate-300 sm:text-[14px]">
              {title}
            </p>
            {contentsLine && <p className={`${note} mt-0.5`}>{contentsLine}</p>}
          </div>

          {/* The one figure, on the right where the eye ends the row. */}
          <div className="shrink-0 text-right">
            {isBuild ? (
              <>
                <p
                  className={`aria-keep-size font-heading text-[26px] font-bold leading-none tabular-nums ${
                    BAND_TEXT[bandOf(progress?.percent ?? 0)]
                  }`}
                >
                  {progress?.percent ?? 0}
                  <span className="aria-keep-size text-[15px]">%</span>
                </p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  {t('ariaStudio.finishCard.completeLabel')}
                </p>
              </>
            ) : summary ? (
              <p className="aria-keep-size flex items-baseline justify-end gap-1.5 leading-none tabular-nums">
                <span className="aria-keep-size font-heading text-[16px] font-bold text-slate-400 line-through decoration-1 dark:text-slate-500">
                  {summary.from}
                </span>
                <span className="aria-keep-size text-[13px] text-slate-400 dark:text-slate-500">
                  →
                </span>
                <span
                  className={`aria-keep-size font-heading text-[26px] font-bold ${BAND_TEXT[band]}`}
                >
                  {summary.to}
                </span>
              </p>
            ) : (
              <>
                <p
                  className={`aria-keep-size font-heading text-[26px] font-bold leading-none tabular-nums ${BAND_TEXT[band]}`}
                >
                  {score ?? '—'}
                </p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  {t('ariaStudio.common.outOf100')}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Notes — only the ones that change what someone does next. */}
        {isBuild && progress && progress.done < progress.total && (
          <p className={`${note} mt-3`}>
            {t('ariaStudio.finishCard.sectionsEmpty', { count: progress.total - progress.done })}
          </p>
        )}
        {!isBuild && summary?.newlyGreen?.length > 0 && (
          <p className={`${note} mt-3`}>
            <span className="aria-keep-size font-semibold text-emerald-600 dark:text-emerald-400">
              {summary.newlyGreen.join(', ')}
            </span>{' '}
            {t('ariaStudio.finishCard.movedIntoGreen')}
          </p>
        )}
        {!isBuild && summary && summary.moved === 0 && (
          <p className={`${note} mt-3`}>{t('ariaStudio.finishCard.scoreNotMoved')}</p>
        )}
        {!isBuild && summary?.stillWeak?.length > 0 && (
          <p className={`${note} mt-1.5`}>
            {t('ariaStudio.finishCard.stillWorthLook', { list: summary.stillWeak.join(', ') })}
          </p>
        )}

        {/* The two doors, side by side: the CV Studio (look at it as real pages, pick a
            template) and editing right here. Filled says which one we would pick. */}
        {draftId && (
          <div className={`mt-4 grid gap-2 ${onOpenPanel ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={onOpenEditor}
              className="aria-keep-size inline-flex h-11 items-center justify-center rounded-xl bg-slate-900 px-3 text-[15px] font-semibold text-white transition-colors hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 dark:focus-visible:ring-white dark:focus-visible:ring-offset-slate-900 sm:h-10 sm:text-[14px]"
            >
              {t('ariaStudio.finishCard.openInStudio')}
            </button>
            {onOpenPanel && (
              <button
                type="button"
                onClick={onOpenPanel}
                className="aria-keep-size inline-flex h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-semibold text-slate-800 transition-colors hover:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-white dark:focus-visible:ring-white sm:h-10 sm:text-[14px]"
              >
                {t('ariaStudio.finishCard.editHere')}
              </button>
            )}
          </div>
        )}

        {/* Build mode — where to go next, as quiet links rather than more buttons. The
            match check is offered only when a job WAS given at the start; otherwise there
            is nothing to match against. */}
        {isBuild && ((STUDIO_TAILORING_ENABLED && onTailor) || onScan) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            {STUDIO_TAILORING_ENABLED && onTailor && (
              <button type="button" onClick={onTailor} disabled={busy} className={nextLink}>
                {t('ariaStudio.finishCard.tailorToJob')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {onScan && (
              <button type="button" onClick={onScan} disabled={busy} className={nextLink}>
                {t('ariaStudio.finishCard.seeHowItMatches', { cost: scanCost ?? 10 })}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Where it lives — the answer to "where did it go?", in one short line. */}
        <p className="aria-keep-size mt-3 text-[12.5px] leading-snug text-slate-400 dark:text-slate-500">
          {isBuild
            ? t('ariaStudio.finishCard.savedShortBuild')
            : t('ariaStudio.finishCard.savedShortTailor')}
        </p>
      </div>
    </AriaCard>
  );
};

export default FinishCard;
