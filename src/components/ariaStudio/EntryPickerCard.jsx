import React from 'react';
import { ChevronRight, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AriaCard from './AriaCard';
import { builderStepUrl, isDismissable, rankEntriesByGap } from '../../lib/studioFlow';

// Which role (or project) are we sharpening? Work history and projects are fixed
// per-ENTRY — "your experience is weak" isn't actionable, "this role never mentions
// pressure testing" is.
//
// Each row surfaces how many of the section's missing keywords that entry is silent
// on, so the worst offender is obvious without the user reading six job descriptions.
// `draftId` and `section` exist for the EMPTY case only: a picker with nothing to pick
// used to name a destination ("add an entry in the CV builder") and give no way to reach
// it — a dead end, on the one screen where the user is most stuck.
const EntryPickerCard = ({
  entries = [],
  missingKeywords = [],
  section,
  draftId,
  onPick,
  onCancel,
  onDismissSection,
  busy,
}) => {
  const { t } = useTranslation();
  // Worst-first, by how many of the section's missing keywords each entry is silent on.
  // The TESTED export owns that rule — this card used to carry its own identical copy,
  // which is exactly the kind of duplicate that drifts the day the ranking changes.
  // (The helper also reshapes each entry to { sortId, title, company, description };
  // for the already-shaped list this card receives that's a no-op, `sortId` falling
  // through unchanged since there's no `_sortId` on it.)
  const ranked = rankEntriesByGap(entries, missingKeywords);

  const builderUrl = builderStepUrl(draftId, section);
  const canDismiss = !!onDismissSection && isDismissable(section);

  return (
    <AriaCard cardKey="entrypicker">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-4 pt-4 pb-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            {t('ariaStudio.entryPicker.whichOne')}
          </p>

          {ranked.length === 0 && (
            <div className="mt-2">
              <p className="text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                {t('ariaStudio.entryPicker.nothingHere')}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {/* Same treatment as SectionGuidanceCard's CTA — a NEW TAB, so the Studio
                  session and everything in it survives the trip to the builder. */}
                {builderUrl && (
                  <a
                    href={builderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[14px] font-semibold px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-slate-900 hover:text-slate-950 dark:hover:border-white dark:hover:text-white transition-colors"
                  >
                    {t('ariaStudio.entryPicker.openBuilder')} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {/* The other honest answer to an empty Projects list: not everyone has side
                  projects, and this empty state is exactly where such a user lands. */}
                {canDismiss && (
                  <button
                    type="button"
                    onClick={() => onDismissSection(section)}
                    disabled={busy}
                    className="text-[14px] font-semibold text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 px-2 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {t('ariaStudio.sectionBreakdown.notApplicable')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* The entries as one list of rows, Duet-style, instead of a bordered box each. */}
        <div className="max-h-[320px] overflow-y-auto scrollbar-none border-t border-slate-100 dark:border-slate-800">
          {ranked.map(({ entry, gaps }, i) => (
            <button
              // An untitled entry has neither a _sortId nor a title to key on; the index
              // is the only thing left that stays unique across the list.
              key={entry.sortId || entry.title || i}
              type="button"
              onClick={() => onPick?.(entry)}
              className="group flex w-full items-stretch pl-4 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50 dark:hover:bg-white/5 dark:focus-visible:bg-white/5"
            >
              <span className="flex min-w-0 flex-1 items-center gap-3 border-t border-slate-100 py-3 pr-4 group-first:border-t-0 dark:border-slate-800">
                <span className="min-w-0 flex-1">
                  <span className="aria-keep-size block text-[16px] font-medium text-slate-900 dark:text-white truncate sm:text-[15px]">
                    {entry.title || t('ariaStudio.entryPicker.untitled')}
                  </span>
                  {entry.company && (
                    <span className="aria-keep-size block text-[14px] text-slate-500 dark:text-slate-400 truncate sm:text-[13px]">
                      {entry.company}
                    </span>
                  )}
                  {gaps.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {gaps.slice(0, 3).map((k) => (
                        <span
                          key={k}
                          className="aria-keep-size text-[11px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        >
                          {t('ariaStudio.entryPicker.noKeyword', { keyword: k })}
                        </span>
                      ))}
                      {gaps.length > 3 && (
                        <span className="aria-keep-size text-[11px] font-semibold px-1.5 py-0.5 text-slate-400 dark:text-slate-500">
                          +{gaps.length - 3}
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 dark:text-slate-600"
                />
              </span>
            </button>
          ))}
        </div>

        <div className="border-t border-slate-100 px-2 py-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onCancel?.()}
            className="text-[14px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 px-2 py-1.5 rounded-lg transition-colors"
          >
            {t('common.back')}
          </button>
        </div>
      </div>
    </AriaCard>
  );
};

export default EntryPickerCard;
