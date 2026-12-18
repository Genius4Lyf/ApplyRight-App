import React from 'react';
import { ArrowRight, FilePlus2, Target, ClipboardCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AriaCard from './AriaCard';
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
    // COMPACT ON PURPOSE (GENIUS, Dec 2026: "too big as well at the opener"). This used
    // to be a hero: an eyebrow, a big title, a paragraph, three numbered steps, a button,
    // a note, and the second door in a tinted footer. Now it is the question and two
    // rows, like a menu: tap the one you want. Creating keeps the filled icon because it
    // is the longer, more common job; checking a CV sits under it as the other option.
    const row =
      'group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:hover:bg-white/5 dark:focus-visible:ring-white';
    const label =
      'aria-keep-size block text-[16px] font-semibold leading-snug text-slate-900 dark:text-white sm:text-[15px]';
    const body =
      'aria-keep-size mt-0.5 block text-[14px] leading-snug text-slate-500 dark:text-slate-400 sm:text-[13.5px]';
    const arrow =
      'h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 dark:text-slate-500';

    return (
      <AriaCard cardKey="mode">
        <section className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <p className="px-4 pb-1 pt-3.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            {t('ariaStudio.modeChooser.whatAreWeDoing')}
          </p>

          <button type="button" onClick={() => onPick('build')} className={row}>
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900"
            >
              <FilePlus2 className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={label}>{t('ariaStudio.modeChooser.buildTitle')}</span>
              <span className={body}>{t('ariaStudio.modeChooser.buildShort')}</span>
            </span>
            <ArrowRight className={arrow} aria-hidden="true" />
          </button>

          <div className="mx-4 border-t border-slate-100 dark:border-slate-800" />

          <button type="button" onClick={() => onPick('prep')} className={row}>
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={label}>{t('ariaStudio.modeChooser.prepTitle')}</span>
              <span className={body}>{t('ariaStudio.modeChooser.prepShort')}</span>
            </span>
            <ArrowRight className={arrow} aria-hidden="true" />
          </button>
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
