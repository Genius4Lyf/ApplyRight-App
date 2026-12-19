import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, FileUp } from 'lucide-react';
import { BUILD_SECTIONS } from '../../lib/studioFlow';
import { CREDIT_COSTS } from '../../lib/credits';
import AriaCard from './AriaCard';
import CardEyebrow from './CardEyebrow';
import SectionIcon from './SectionIcon';
import { CardRow, CardRows } from './CardRows';

// What building a CV with Aria actually involves, shown up front.
//
// The order mirrors the CV builder's steps rather than inventing a Studio-specific one:
// someone who has used the builder should recognise the shape, and contact-first →
// summary-last is the right order regardless (the summary is easiest to write once
// everything it summarises exists).
//
// Section states come from the live document via getCompletionStatus, so a session
// resumed halfway shows what's genuinely done — there is no separate "steps completed"
// flag that could disagree with the CV itself.
// `onUploadInstead` is optional — the card renders exactly as it always did without it,
// so any surface that only offers building from scratch is unaffected.
const BuildRoadmapCard = ({ status = {}, onStart, starting, onUploadInstead }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="roadmap">
      {/* Duet-style (GENIUS, Dec 2026): one white card, the plan and its button up top,
          and the other way in as a row along the bottom edge rather than a second bordered
          box with an OR divider above it. */}
      <div className="ar-build w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 pb-4 pt-4">
          <CardEyebrow>{t('ariaStudio.buildRoadmap.heresThePlan')}</CardEyebrow>
          <p className="aria-keep-size mt-1.5 text-[16px] leading-snug text-slate-700 dark:text-slate-200 sm:text-[15px]">
            {t('ariaStudio.buildRoadmap.sixSections')}
          </p>

          {/* THE PLAN — two per row at every width: three even rows, short enough for a
              phone. The marker is the section's icon, or a tick once it is done. */}
          <ol className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
            {BUILD_SECTIONS.map((s) => {
              const done = !!status[s.key];
              return (
                <li key={s.key} className="flex min-w-0 items-center gap-2">
                  <span
                    className={`shrink-0 ${
                      done
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {done ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <SectionIcon section={s.key} className="h-4 w-4" />
                    )}
                  </span>
                  <span
                    className={`aria-keep-size min-w-0 text-[15px] leading-snug sm:text-[14px] ${
                      done
                        ? 'text-slate-400 line-through decoration-1 dark:text-slate-500'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {t(s.labelKey)}
                  </span>
                </li>
              );
            })}
          </ol>

          <button
            type="button"
            onClick={onStart}
            disabled={starting}
            className="btn-primary aria-keep-size mt-4 h-11 w-full rounded-xl py-0 text-[16px] disabled:opacity-50 sm:h-10 sm:text-[15px]"
          >
            {starting
              ? t('ariaStudio.buildRoadmap.settingUp')
              : t('ariaStudio.buildRoadmap.startBuilding')}
          </button>
        </div>

        {/* The other way in: bring the CV you already have. A quiet row, with the price
            on the row itself rather than discovered after the file is chosen. */}
        {onUploadInstead && (
          <CardRows>
            <CardRow
              icon={<FileUp className="h-[18px] w-[18px]" />}
              label={t('ariaStudio.buildRoadmap.uploadTitle')}
              hint={t('ariaStudio.buildRoadmap.uploadBody')}
              meta={t('ariaStudio.buildRoadmap.uploadCost', { n: CREDIT_COSTS.CREATE_FROM_UPLOAD })}
              onClick={onUploadInstead}
              disabled={starting}
            />
          </CardRows>
        )}
      </div>
    </AriaCard>
  );
};

export default BuildRoadmapCard;
