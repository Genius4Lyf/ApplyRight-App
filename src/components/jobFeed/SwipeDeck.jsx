import React, { useState } from 'react';
import {
  // eslint-disable-next-line no-unused-vars
  motion,
  AnimatePresence,
  useMotionValue,
  useTransform,
  useReducedMotion,
} from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import FitDot from './FitDot';
import { fitLabel, placeOf, postedWhen } from './jobText';

// THE JOBS AS CARDS (GENIUS, 2026-12-19): one job at a time, swiped like a deck.
//
//   swipe right  saves the job (it goes to the Saved tab)
//   swipe left   skips it (nothing is saved; the job stays in the list view)
//   tap          opens the job, with its fit check
//
// No buttons under the card (GENIUS, 2026-12-19): the first time the cards open, a short
// note says how to swipe. On a keyboard, the right and left arrow keys do the same.
// Calm, like the rest of the tab: one white card with a hairline border, the title in the
// serif, and no colour beyond the ink of the fit mark.
const SWIPE_AT = 110;
const HINT_KEY = 'arJobsSwipeHintSeen';
const hintSeen = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true;
  }
};

// A steady colour per job (themes such as ApplyRight give each card its own tint),
// taken from the id so a card keeps its colour as the deck moves.
const tintOf = (id = '') => [...String(id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 4;

const Card = ({ job, onDecide, onOpen, top, matchedLine }) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-8, 8]);
  const saveHint = useTransform(x, [20, SWIPE_AT], [0, 1]);
  const skipHint = useTransform(x, [-SWIPE_AT, -20], [1, 0]);
  const place = placeOf(job, t);
  const when = postedWhen(job.postedAt, t);
  const fitLine =
    job.fit && job.fit.total
      ? t('jobFeed.detail.fitLine', { met: job.fit.met, total: job.fit.total })
      : '';

  return (
    <motion.div
      className="absolute inset-0"
      data-tint={tintOf(job.id)}
      style={top ? { x, rotate } : undefined}
      drag={top ? 'x' : false}
      dragSnapToOrigin
      dragElastic={0.6}
      onDragEnd={(_, info) => {
        if (info.offset.x > SWIPE_AT || info.velocity.x > 600) onDecide('save');
        else if (info.offset.x < -SWIPE_AT || info.velocity.x < -600) onDecide('skip');
      }}
      initial={reduce ? { opacity: 0 } : { scale: 0.96, y: 10, opacity: 0 }}
      animate={top ? { scale: 1, y: 0, opacity: 1 } : { scale: 0.96, y: 12, opacity: 1 }}
      exit={(dir) =>
        reduce
          ? { opacity: 0 }
          : { x: dir === 'save' ? 420 : -420, opacity: 0, transition: { duration: 0.22 } }
      }
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
    >
      <button
        type="button"
        tabIndex={top ? 0 : -1}
        aria-hidden={top ? undefined : true}
        onClick={() => top && onOpen(job.id)}
        onKeyDown={(e) => {
          if (!top) return;
          if (e.key === 'ArrowRight') onDecide('save');
          if (e.key === 'ArrowLeft') onDecide('skip');
        }}
        className="relative flex h-full w-full flex-col rounded-[28px] border border-black/[0.08] bg-white p-6 text-left shadow-[0_8px_28px_rgba(15,23,42,0.08)] focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40"
      >
        {top && (
          <>
            <motion.span
              aria-hidden="true"
              style={{ opacity: saveHint }}
              className="absolute right-5 top-5 rounded-full border border-[#1c2a5e] px-3 py-1 text-[13px] font-semibold text-[#1c2a5e] dark:border-white dark:text-white"
            >
              {t('jobFeed.swipe.save')}
            </motion.span>
            <motion.span
              aria-hidden="true"
              style={{ opacity: skipHint }}
              className="absolute left-5 top-5 rounded-full border border-slate-300 px-3 py-1 text-[13px] font-semibold text-slate-500 dark:border-slate-600 dark:text-slate-400"
            >
              {t('jobFeed.swipe.skip')}
            </motion.span>
          </>
        )}
        <span className="block text-[13px] font-medium text-slate-400 dark:text-slate-500">
          {matchedLine}
        </span>
        <span className="mt-7 block text-[15px] text-slate-600 dark:text-slate-300">
          {job.company}
        </span>
        <span className="mt-1 block font-heading text-[30px] font-bold leading-tight text-slate-900 dark:text-white">
          {job.title}
        </span>
        <span className="mt-2 block text-[15px] text-slate-500 dark:text-slate-400">
          {[place, when].filter(Boolean).join(' · ')}
        </span>
        {/* The first few requirements, so the card is worth reading before it is opened. */}
        {job.fit?.checks?.length > 0 && (
          <span className="mt-6 block space-y-2.5">
            {job.fit.checks.map((q) => (
              <span key={q.name} className="flex items-start gap-3 text-[15.5px]">
                <span className="mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                  {q.met ? (
                    <Check className="h-[18px] w-[18px] text-slate-900 dark:text-white" />
                  ) : (
                    <span className="h-3.5 w-3.5 rounded-full border-[1.5px] border-slate-400 dark:border-slate-500" />
                  )}
                </span>
                <span
                  className={`min-w-0 flex-1 ${q.met ? 'text-slate-900 dark:text-slate-50' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  {q.name}
                  <span className="sr-only">
                    {' '}
                    {q.met ? t('jobFeed.detail.onCv') : t('jobFeed.detail.notOnCv')}
                  </span>
                </span>
              </span>
            ))}
          </span>
        )}
        {job.fit && (
          <span className="mt-auto block border-t border-black/[0.08] pt-5 dark:border-slate-800">
            <span className="flex items-center gap-2 text-[16px] font-semibold text-slate-900 dark:text-white">
              <FitDot level={job.fit.level} />
              {fitLabel(job.fit, t)}
            </span>
            {fitLine && (
              <span className="mt-1 block text-[15px] text-slate-600 dark:text-slate-300">
                {fitLine}
              </span>
            )}
          </span>
        )}
        <span className="mt-4 block text-[14px] text-slate-400 dark:text-slate-500">
          {t('jobFeed.swipe.tapHint')}
        </span>
        <span className="sr-only">{t('jobFeed.swipe.keysHint')}</span>
      </button>
    </motion.div>
  );
};

/**
 * @param jobs      this week's jobs, best fit first
 * @param skipped   ids already passed on this week
 * @param onDecide  (job, 'save' | 'skip') => void
 * @param onOpen    (id) => void
 * @param onShowList () => void
 */
const SwipeDeck = ({
  jobs,
  skipped = [],
  matchedLine = '',
  onDecide,
  onOpen,
  onShowList,
  onShowSaved,
}) => {
  const { t } = useTranslation();
  const [exitDir, setExitDir] = useState('skip');
  const [showHint, setShowHint] = useState(() => !hintSeen());
  const closeHint = () => {
    setShowHint(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* Shown again next visit. */
    }
  };
  const queue = jobs.filter((j) => !j.saved && !skipped.includes(j.id));
  const top = queue[0];

  const decide = (dir) => {
    if (!top) return;
    setExitDir(dir);
    if (showHint) closeHint();
    onDecide(top, dir);
  };

  if (!top) {
    return (
      <div className="py-14">
        <p className="text-[17px] font-semibold text-slate-900 dark:text-white">
          {t('jobFeed.swipe.doneTitle')}
        </p>
        <p className="mt-1 text-[16px] text-slate-600 dark:text-slate-300">
          {t('jobFeed.swipe.doneBody')}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onShowSaved}
            className="h-11 rounded-full bg-[#1c2a5e] px-5 text-[15px] font-semibold text-white dark:bg-white dark:text-slate-900"
          >
            {t('jobFeed.swipe.openSaved')}
          </button>
          <button
            type="button"
            onClick={onShowList}
            className="h-11 rounded-full border border-slate-200 px-5 text-[15px] font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100"
          >
            {t('jobFeed.swipe.seeList')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-5">
      {/* Tall enough to reach the nav, so there is no empty band under the card. */}
      <div className="relative h-[calc(100dvh-290px)] min-h-[440px] max-h-[680px] select-none touch-pan-y">
        <AnimatePresence custom={exitDir} initial={false}>
          {queue
            .slice(0, 2)
            .reverse()
            .map((job) => (
              <Card
                key={job.id}
                job={job}
                top={job.id === top.id}
                matchedLine={matchedLine}
                onDecide={decide}
                onOpen={onOpen}
              />
            ))}
        </AnimatePresence>
        {/* How to swipe, once, the first time the cards open. */}
        {showHint && (
          <div
            role="dialog"
            aria-label={t('jobFeed.swipe.hintTitle')}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[28px] border border-black/[0.08] bg-white px-8 text-center shadow-[0_8px_28px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:bg-slate-900"
          >
            <p className="font-heading text-[24px] font-bold text-slate-900 dark:text-white">
              {t('jobFeed.swipe.hintTitle')}
            </p>
            <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-4 text-[15px]">
              <div>
                <p className="text-[26px] leading-none text-slate-400" aria-hidden="true">
                  ←
                </p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">
                  {t('jobFeed.swipe.skip')}
                </p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                  {t('jobFeed.swipe.hintSkip')}
                </p>
              </div>
              <div>
                <p
                  className="text-[26px] leading-none text-[#1c2a5e] dark:text-white"
                  aria-hidden="true"
                >
                  →
                </p>
                <p className="mt-2 font-semibold text-slate-900 dark:text-white">
                  {t('jobFeed.swipe.save')}
                </p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                  {t('jobFeed.swipe.hintSave')}
                </p>
              </div>
            </div>
            <p className="mt-6 text-[15px] text-slate-600 dark:text-slate-300">
              {t('jobFeed.swipe.hintTap')}
            </p>
            <button
              type="button"
              onClick={closeHint}
              className="mt-6 h-11 rounded-full bg-[#1c2a5e] px-7 text-[15px] font-semibold text-white hover:bg-[#16224d] dark:bg-white dark:text-slate-900"
            >
              {t('jobFeed.swipe.hintOk')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SwipeDeck;
