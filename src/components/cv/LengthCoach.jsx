import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronDown, Check, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// The live page-length badge, upgraded into a tappable coach. On the resume tab it
// explains the current length and (for 2+ pages) offers one-tap LAYOUT trims that
// drive the shared `design` state — the preview re-flows and the badge re-counts
// live. On the cover-letter tab it degrades to a plain, non-interactive chip
// (page coaching is resume-only). Editorial styling: flat hairline card, font-mono
// eyebrow, font-heading verdict — no gradients/glows.

const CV_HEALTH_ROUTE = '/cv-health'; // the "healthy CV" guide
const CV_HEALTH_LENGTH_ROUTE = '/cv-health#length'; // deep-links to the length section
const POPOVER_WIDTH = 280;

// Neutral → amber → rose, keyed by page count (1 / 2 / 3+). One page is the goal
// and needs no colour (GENIUS, Dec 2026: no green while editing).
const TONE = {
  1: {
    text: 'text-slate-700 dark:text-slate-200',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-900 dark:bg-slate-100',
  },
  2: {
    text: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  3: {
    text: 'text-rose-600 dark:text-rose-400',
    border: 'border-rose-200 dark:border-rose-500/30',
    dot: 'bg-rose-500',
  },
};

// `t` is passed in rather than these becoming hooks of their own: each is a one-line
// formatter called from the render, and a hook around a string lookup is ceremony.
const chipLabel = (t, pageCount, paperLabel) =>
  pageCount === 1
    ? t('cvStudio.lengthCoach.chipFits', { paper: paperLabel })
    : t('cvStudio.lengthCoach.chipPages', { paper: paperLabel, n: pageCount });

// Compact label for small screens — drops the "{paperLabel} · " prefix. Pluralised
// through i18next, not by appending an "s", which is only ever right in English.
const countLabel = (t, pageCount) => t('cvStudio.lengthCoach.countLabel', { count: pageCount });

// Muted eyebrow → editorial micro-label.
const Eyebrow = ({ children }) => (
  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
    {children}
  </p>
);

const GuideLink = ({ to, children }) => (
  <Link
    to={to}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
  >
    {children} <ArrowRight className="w-3 h-3" />
  </Link>
);

// One-tap layout toggle: active = filled ink, inactive = hairline chip.
const FixButton = ({ active, onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`inline-flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
      active
        ? 'border-transparent bg-slate-900 text-white dark:bg-white dark:text-slate-900'
        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50'
    }`}
  >
    <span>{label}</span>
    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
  </button>
);

const LengthCoach = ({
  pageCount,
  paperLabel,
  design,
  setDesign,
  activeTab,
  onShortenSummary,
  canTrimSummary = false,
  onTrimRoles,
  canTrimRoles = false,
  onFitOnePage,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // What the last fit attempt did, or null. Held here rather than derived from pageCount
  // because the interesting outcome is the FAILURE — a success is self-evident (the badge
  // turns green and says one page), whereas "it tried and could not" has to be said.
  const [fitOutcome, setFitOutcome] = useState(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: POPOVER_WIDTH });
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);

  const isResume = activeTab === 'resume';

  // Opening or closing the popover clears the last fit result. Done here rather than in an
  // effect on `open`: resetting state in an effect is a cascading render, and this is a
  // plain consequence of the click, not a synchronisation with anything outside React.
  const togglePopover = () => {
    setOpen((v) => !v);
    setFitOutcome(null);
  };

  // Position + clamp the popover into the viewport so it never causes horizontal
  // page scroll. Portaled to <body> with fixed positioning, so coords are pure
  // viewport space (no ancestor stacking context can cover/clip it). The toolbar is
  // sticky, so the chip moves as the preview scrolls — reposition on scroll too.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const btnRect = btn.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      // Full-bleed-ish on phones (8px gutters), fixed 280 on desktop.
      const w = vw < 640 ? vw - 16 : POPOVER_WIDTH;
      const left =
        vw < 640 ? 8 : Math.max(8, Math.min(btnRect.left + btnRect.width / 2 - w / 2, vw - w - 8));
      setPos({
        top: btnRect.bottom + 8,
        left,
        width: w,
        maxHeight: Math.max(160, window.innerHeight - (btnRect.bottom + 8) - 16),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  // Close on outside-click and Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e) => {
      // The popover is portaled outside wrapRef — treat clicks inside EITHER the
      // button wrapper or the popover as "inside" so it doesn't close on its own
      // fix buttons.
      if (wrapRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  // Cover-letter tab: a plain, non-interactive chip. No coaching, no popover.
  if (!isResume) {
    return (
      <span className="inline-flex items-center font-mono text-[10px] uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-1 shrink-0">
        {t('cvStudio.lengthCoach.pdfChip', { paper: paperLabel })}
      </span>
    );
  }

  const tone = TONE[Math.min(pageCount, 3)] || TONE[1];
  const densityCompact = design.density === 'compact';
  const marginsNarrow = design.margins === 'narrow';

  const toggleDensity = () =>
    setDesign((d) => ({ ...d, density: d.density === 'compact' ? 'normal' : 'compact' }));
  const toggleMargins = () =>
    setDesign((d) => ({ ...d, margins: d.margins === 'narrow' ? 'normal' : 'narrow' }));

  // ONE TAP FOR ALL OF IT. The two toggles below are the manual version of the same
  // idea; this runs the whole ladder — section spacing, margins, line height, then text
  // size — stopping at the first combination that actually fits, so the CV gives up the
  // least it can rather than everything at once.
  //
  // It changes NOTHING when it cannot succeed. A CV compressed to its tightest setting
  // that is still two pages is the worst outcome available: now it is cramped AND long.
  const runFit = () => {
    const result = onFitOnePage?.();
    if (!result) return;
    setFitOutcome(result.fits ? 'fitted' : 'impossible');
    if (result.fits) setOpen(false);
  };

  const fitButton = onFitOnePage ? (
    <div className="mt-3">
      <button
        type="button"
        onClick={runFit}
        className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
      >
        {t('cvStudio.lengthCoach.fitAction')}
      </button>
      {fitOutcome === 'impossible' && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {t('cvStudio.lengthCoach.fitImpossible')}
        </p>
      )}
    </div>
  ) : null;

  const fixes = (
    <div className="mt-3 flex flex-col gap-2">
      <FixButton
        active={densityCompact}
        onClick={toggleDensity}
        label={t('cvStudio.lengthCoach.fixCompact')}
      />
      <FixButton
        active={marginsNarrow}
        onClick={toggleMargins}
        label={t('cvStudio.lengthCoach.fixNarrow')}
      />
    </div>
  );

  // Jump-link into the summary-trim modal — the fastest single-edit way to lose a
  // page. Only shown when the CV actually has a summary to trim.
  const shortenLink = canTrimSummary ? (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => {
          onShortenSummary?.();
          setOpen(false);
        }}
        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
      >
        {t('cvStudio.lengthCoach.shortenSummary')} <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  ) : null;

  // Hand-off to the CV Builder's Work-history step (with length context) — trim
  // bullets or drop old roles. Only shown when a linked draft exists to edit.
  const trimRolesLink = canTrimRoles ? (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => {
          onTrimRoles?.();
          setOpen(false);
        }}
        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
      >
        {t('cvStudio.lengthCoach.trimRoles')} <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  ) : null;

  return (
    <div ref={wrapRef} className="relative inline-flex shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={togglePopover}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] rounded-full border px-2.5 py-1 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${tone.text} ${tone.border}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
        {/* Compact "N page(s)" on phones; full "{paper} · verdict" from sm up. */}
        <span className="sm:hidden">{countLabel(t, pageCount)}</span>
        <span className="hidden sm:inline">{chipLabel(t, pageCount, paperLabel)}</span>
        {pageCount >= 2 && <ChevronDown className="w-3 h-3" />}
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={t('cvStudio.lengthCoach.ariaLabel')}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              overflowY: 'auto',
            }}
            className="z-[200] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-lg text-left normal-case"
          >
            {pageCount === 1 ? (
              <>
                <Eyebrow>{t('cvStudio.lengthCoach.eyebrow')}</Eyebrow>
                <h3 className="mt-1 font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('cvStudio.lengthCoach.oneTitle')}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t('cvStudio.lengthCoach.oneBody')}
                </p>
                <div className="mt-3">
                  <GuideLink to={CV_HEALTH_ROUTE}>
                    {t('cvStudio.lengthCoach.guideGreatCv')}
                  </GuideLink>
                </div>
              </>
            ) : pageCount === 2 ? (
              <>
                <Eyebrow>{t('cvStudio.lengthCoach.eyebrow')}</Eyebrow>
                <h3 className="mt-1 font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('cvStudio.lengthCoach.twoTitle')}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t('cvStudio.lengthCoach.twoBody')}
                </p>
                {fitButton}
                {fixes}
                {shortenLink}
                {trimRolesLink}
                <div className="mt-3">
                  <GuideLink to={CV_HEALTH_LENGTH_ROUTE}>
                    {t('cvStudio.lengthCoach.guideWhyPages')}
                  </GuideLink>
                </div>
              </>
            ) : (
              <>
                <Eyebrow>{t('cvStudio.lengthCoach.eyebrow')}</Eyebrow>
                <h3 className="mt-1 font-heading text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('cvStudio.lengthCoach.manyTitle')}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t('cvStudio.lengthCoach.manyBody')}
                </p>
                <div className="mt-3">
                  <Eyebrow>{t('cvStudio.lengthCoach.trimAPage')}</Eyebrow>
                </div>
                {fitButton}
                {fixes}
                {shortenLink}
                {trimRolesLink}
                <div className="mt-3">
                  <GuideLink to={CV_HEALTH_LENGTH_ROUTE}>
                    {t('cvStudio.lengthCoach.guideWhyPages')}
                  </GuideLink>
                </div>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

export default LengthCoach;
