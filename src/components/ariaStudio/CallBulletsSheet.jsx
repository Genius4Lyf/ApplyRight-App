import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Square, Volume2 } from 'lucide-react';
import AriaLoader from '../ui/AriaLoader';

// THE HOLD SHEET: the bullets from a call, while the call waits on hold.
//
// Approved design (plan doc, Dec 19, screen 4): a clean white sheet, the bullets as checkboxes,
// ARIA's picks marked in small text and ticked, "Listen to ARIA's picks" and "Read all aloud",
// and one button to save and continue.
//
// The same steps as the typed build run underneath (wrap-up, how many, writing, choosing);
// this is only where they show while a call is on hold. Pricing is still shown before
// anything is charged: the Write button carries the credit cost.
//
// stage: 'wrapping' | 'picking' | 'generating' | 'results'
const COUNTS = [3, 4, 5, 6, 8];

const CallBulletsSheet = ({
  title = '',
  stage = 'wrapping',
  count,
  per = 1,
  rec,
  onCount,
  onWrite,
  bullets = [],
  picks = new Set(),
  selected = new Set(),
  onToggle,
  canListen = false,
  reading = null,
  onListenPicks,
  onReadAll,
  onStopReading,
  onSave,
  applying = false,
  onReroll,
  failure = null,
}) => {
  const { t } = useTranslation();
  const [showCounts, setShowCounts] = React.useState(false);

  const heading = title
    ? t('ariaStudio.ariaLive.hold.titleFor', { title })
    : t('ariaStudio.ariaLive.hold.title');

  const sub =
    stage === 'wrapping'
      ? t('ariaStudio.ariaLive.hold.wrapping')
      : stage === 'picking'
        ? t('ariaStudio.ariaLive.hold.picking')
        : stage === 'generating'
          ? t('ariaStudio.ariaLive.hold.generating')
          : picks.size > 0
            ? t('ariaStudio.ariaLive.hold.pickedSome', { count: picks.size })
            : t('ariaStudio.ariaLive.hold.keepTrue');

  return (
    <div
      className="mx-auto w-full max-w-[560px] px-6 pb-8 pt-4 sm:px-8"
      data-call-bullets-sheet={stage}
    >
      <h2 className="text-[30px] leading-[1.15] sm:text-[32px]">{heading}</h2>
      <p className="mt-2 text-[17px] leading-snug text-slate-600 dark:text-slate-300">{sub}</p>

      {failure && <div className="mt-5">{failure}</div>}

      {(stage === 'wrapping' || stage === 'generating') && !failure && (
        <div className="flex justify-center py-14">
          <AriaLoader size={30} label={sub} />
        </div>
      )}

      {stage === 'picking' && !failure && (
        <div className="mt-7">
          <button
            type="button"
            onClick={onWrite}
            className="btn-primary h-14 w-full rounded-full py-0 text-[17px]"
          >
            {t('ariaStudio.ariaLive.hold.write', { n: count, cr: count * per })}
          </button>
          <div className="mt-4 text-center">
            <button
              type="button"
              aria-expanded={showCounts}
              onClick={() => setShowCounts((v) => !v)}
              className="text-[15px] text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t('ariaStudio.ariaLive.hold.changeCount')}
            </button>
          </div>
          {showCounts && (
            <div className="mt-4 grid grid-cols-5 gap-2">
              {COUNTS.map((n) => {
                const active = count === n;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onCount?.(n)}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2.5 transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                        : 'border-slate-200 text-slate-900 hover:border-slate-400 dark:border-slate-700 dark:text-slate-100'
                    }`}
                  >
                    <span className="text-[18px] font-semibold leading-none tabular-nums">{n}</span>
                    <span
                      className={`text-[11px] ${
                        active ? 'text-white/70 dark:text-slate-900/60' : 'text-slate-400'
                      }`}
                    >
                      {n === rec ? t('ariaStudio.ariaLive.hold.suggested') : `${n * per} cr`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {stage === 'results' && bullets.length > 0 && (
        <>
          {canListen && (
            <div className="mt-6 flex items-center justify-between gap-4">
              {reading === 'picks' ? (
                <button
                  type="button"
                  onClick={onStopReading}
                  className="inline-flex items-center gap-2 text-[17px] font-semibold text-slate-900 dark:text-white"
                >
                  <Square className="h-4 w-4" fill="currentColor" />
                  {t('ariaStudio.ariaLive.hold.stop')}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!picks.size}
                  onClick={onListenPicks}
                  className="inline-flex items-center gap-2 text-[17px] font-semibold text-[var(--brand,#0f172a)] disabled:opacity-40 dark:text-white"
                >
                  <Volume2 className="h-5 w-5" strokeWidth={1.9} />
                  {t('ariaStudio.ariaLive.hold.listenPicks')}
                </button>
              )}
              {reading === 'all' ? (
                <button
                  type="button"
                  onClick={onStopReading}
                  className="inline-flex items-center gap-2 text-[16px] text-slate-900 dark:text-white"
                >
                  <Square className="h-3.5 w-3.5" fill="currentColor" />
                  {t('ariaStudio.ariaLive.hold.stop')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onReadAll}
                  className="text-[16px] text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {t('ariaStudio.ariaLive.hold.readAll')}
                </button>
              )}
            </div>
          )}

          <ul className="mt-5 border-t border-slate-100 dark:border-white/[0.07]">
            {bullets.map((b, i) => {
              const on = selected.has(i);
              const pick = picks.has(i);
              return (
                <li key={i} className="group">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => onToggle?.(i)}
                    className="flex w-full items-start gap-4 py-4 text-left"
                  >
                    <span
                      className={`mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md transition-colors ${
                        on
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'border-[1.5px] border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1 border-b border-slate-100 pb-4 group-last:border-b-0 dark:border-white/[0.07]">
                      <span className="block text-[17px] leading-[1.45] text-slate-900 dark:text-slate-100">
                        {b}
                      </span>
                      {pick && (
                        <span className="mt-1.5 block text-[14px] font-semibold text-[var(--brand,#0f172a)] dark:text-slate-300">
                          {t('ariaStudio.ariaLive.hold.ariasPick')}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={onSave}
            disabled={applying || selected.size === 0}
            className="btn-primary mt-4 h-14 w-full rounded-full py-0 text-[17px] disabled:opacity-50"
          >
            {applying
              ? t('cvBuilder.askAria.applying')
              : t('ariaStudio.ariaLive.hold.save', { count: selected.size })}
          </button>
          {onReroll && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={onReroll}
                disabled={applying}
                className="text-[15px] text-slate-500 transition-colors hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {t('ariaStudio.sectionCoach.tryAnotherAngle')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default CallBulletsSheet;
