import React from 'react';
import { Check } from 'lucide-react';
import { BUILD_SECTIONS } from '../../lib/studioFlow';
import SectionIcon from './SectionIcon';

// THE TOP OF AN ARIA CARD, the way Claude Duet draws one (GENIUS, Dec 19 2026: "one icon
// for a card", options "listed one by one").
//
// One drawn line icon, larger than anything else on the card and in the text's own colour,
// then a title that says what is being asked in plain words, then a line of text under it.
// The choices follow as rows (CardRows) with no icon of their own: the card has one icon,
// so the rows read as a list rather than a second set of pictures.
//
// This replaces two things: the mono uppercase eyebrow, which read as a label on a form,
// and the illustrated SVG band across the top of some cards, which the owner asked to
// remove ("remove the svg card designs on aria cards").
// The same top, without the padding, for cards that already pad themselves (the forms).
// `section` draws that CV section's own icon; `icon` takes any lucide icon.
export const CardHeading = ({ icon: Icon, section, title, meta, body, children }) => (
  <>
    {Icon ? (
      <Icon
        aria-hidden="true"
        strokeWidth={1.5}
        className="ar-card-icon mb-3 h-7 w-7 text-slate-900 dark:text-white"
      />
    ) : section ? (
      <SectionIcon
        section={section}
        strokeWidth={1.5}
        className="ar-card-icon mb-3 h-7 w-7 text-slate-900 dark:text-white"
      />
    ) : null}
    {(title || meta) && (
      <div className="flex items-baseline justify-between gap-3">
        {title && (
          <p className="ar-card-title aria-keep-size min-w-0 text-[17px] font-semibold leading-snug text-slate-900 dark:text-white sm:text-[16px]">
            {title}
          </p>
        )}
        {meta && (
          <span className="aria-keep-size shrink-0 text-[14px] tabular-nums text-slate-400 dark:text-slate-500 sm:text-[13px]">
            {meta}
          </span>
        )}
      </div>
    )}
    {body && (
      <p className="aria-keep-size mt-1 text-[15px] leading-snug text-slate-600 dark:text-slate-300 sm:text-[14px]">
        {body}
      </p>
    )}
    {children}
  </>
);

export const CardTop = ({ className = '', ...props }) => (
  <div className={`px-4 pb-3 pt-4 ${className}`}>
    <CardHeading {...props} />
  </div>
);

// A quiet way out along the card's bottom edge: Skip for now, I'll type it out instead.
export const CardQuietLink = ({ onClick, disabled, children }) => (
  <div className="border-t border-slate-100 px-4 py-2.5 text-center dark:border-slate-800">
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="aria-keep-size text-[14px] font-semibold text-slate-500 transition-colors hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-100"
    >
      {children}
    </button>
  </div>
);

// THE SIX SECTIONS AS A STEPPER, for the section cards: every icon shows, spaced evenly
// across the card's width so no white space gathers at one end (GENIUS, Dec 19: "all of
// them are to show and the gap should be equal"). Done sections are ticked, the current
// one is filled, the rest are quiet. A line runs between them, solid up to the current one.
// With no `current` (the finished CV) the line runs the whole way and nothing is marked
// as the one being worked on.
export const SectionStepper = ({ current = null, status = {} }) => {
  const sections = BUILD_SECTIONS;
  const none = current == null;
  const at = none
    ? sections.length - 1
    : Math.max(
        0,
        sections.findIndex(
          (s) => s.key === current || (current === 'project' && s.key === 'projects')
        )
      );
  return (
    <ol className="ar-stepper relative flex items-center justify-between" aria-hidden="true">
      <span className="absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-slate-200 dark:bg-slate-700" />
      <span
        className="absolute left-4 top-1/2 h-px -translate-y-1/2 bg-slate-900 dark:bg-white"
        style={{ width: `calc((100% - 2rem) * ${at / (sections.length - 1)})` }}
      />
      {sections.map((s, i) => {
        const here = !none && i === at;
        const done = !!status[s.key] && !here;
        return (
          <li
            key={s.key}
            className={`relative z-[1] grid h-8 w-8 place-items-center rounded-full ${
              here
                ? 'ar-stepper-here bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : done
                  ? 'ar-stepper-done border border-slate-900 bg-white text-slate-900 dark:border-white dark:bg-slate-900 dark:text-white'
                  : 'border border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500'
            }`}
          >
            {done ? (
              <Check className="h-4 w-4" strokeWidth={2} />
            ) : (
              <SectionIcon section={s.key} className="h-4 w-4" />
            )}
          </li>
        );
      })}
    </ol>
  );
};
