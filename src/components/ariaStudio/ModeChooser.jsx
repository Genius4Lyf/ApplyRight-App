import React from 'react';
import { FilePlus2, Target, ClipboardCheck, Signpost } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AriaCard from './AriaCard';
import { CardRow, CardRows } from './CardRows';
import { CardTop } from './CardTop';
import { STUDIO_TAILORING_ENABLED } from '../../lib/studioFeatures';

// The Studio's first fork: what are we here to do?
//
// Two doors. BUILD creates a brand-new CV in-chat. PREP analyses a CV you already have
// against a job you're going for, and hands back the three things worth doing about the
// result. They are deliberately unequal: building is the longer, more common piece of
// work, so it keeps the full composition and prep sits beneath it as a second offer
// rather than a matching tile — a 50/50 split would imply they take the same kind of
// time.
//
// Tailoring is a third mode behind STUDIO_TAILORING_ENABLED; with the flag off
// pickMode('tailor') stays wired up but unreachable.
const ModeChooser = ({ onPick }) => {
  const { t } = useTranslation();

  // With tailoring disabled, this is not really a choice: it is the opening moment of
  // the build conversation. Giving it its own composition makes the Studio feel like it
  // is ready to help someone begin, rather than presenting a lone item in a menu.
  if (!STUDIO_TAILORING_ENABLED) {
    // THE FIRST THING SOMEONE SEES AFTER SIGNING IN, drawn like every other ARIA card now
    // (GENIUS, Dec 20: the opener "hasn't been redesigned yet"). Claude Duet's card: one
    // drawn icon, the question in plain words, a line under it, then the two choices as
    // rows with no icon of their own. It replaces the mono "WHAT ARE WE DOING?" label and
    // the filled and outlined circles, which made the two rows look like two more cards.
    // Creating still comes first, as the longer and more common job.
    return (
      <AriaCard cardKey="mode">
        <section className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <CardTop
            icon={Signpost}
            title={t('ariaStudio.modeChooser.openerTitle')}
            body={t('ariaStudio.modeChooser.openerBody')}
          />
          <CardRows>
            <CardRow
              label={t('ariaStudio.modeChooser.buildTitle')}
              hint={t('ariaStudio.modeChooser.buildShort')}
              onClick={() => onPick('build')}
            />
            <CardRow
              label={t('ariaStudio.modeChooser.prepTitle')}
              hint={t('ariaStudio.modeChooser.prepShort')}
              onClick={() => onPick('prep')}
            />
          </CardRows>
        </section>
      </AriaCard>
    );
  }

  return (
    <AriaCard cardKey="mode">
      <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
          {t('ariaStudio.modeChooser.whatAreWeDoing')}
        </p>

        {STUDIO_TAILORING_ENABLED && (
          <button
            type="button"
            onClick={() => onPick('tailor')}
            className="mt-3 w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-100 bg-white dark:bg-slate-900 p-3.5 flex items-start gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
          >
            {/* Decorative — it illustrates the mode, it isn't an action. Neutral chip,
                matching the builder's entry cards (Education's GraduationCap). */}
            <span className="shrink-0 mt-0.5 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                {t('ariaStudio.modeChooser.tailorTitle')}
              </span>
              <span className="block mt-0.5 text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                {t('ariaStudio.modeChooser.tailorBody')}
              </span>
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onPick('build')}
          className="mt-2 w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-100 bg-white dark:bg-slate-900 p-3.5 flex items-start gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
        >
          <span className="shrink-0 mt-0.5 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center">
            <FilePlus2 className="w-4 h-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-slate-800 dark:text-slate-100">
              {t('ariaStudio.modeChooser.buildTitle')}
            </span>
            <span className="block mt-0.5 text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('ariaStudio.modeChooser.buildBody')}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onPick('prep')}
          className="mt-2 w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-100 bg-white dark:bg-slate-900 p-3.5 flex items-start gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
        >
          <span className="shrink-0 mt-0.5 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center">
            <ClipboardCheck className="w-4 h-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-slate-800 dark:text-slate-100">
              {t('ariaStudio.modeChooser.prepTitle')}
            </span>
            <span className="block mt-0.5 text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('ariaStudio.modeChooser.prepBody')}
            </span>
          </span>
        </button>
      </div>
    </AriaCard>
  );
};

export default ModeChooser;
