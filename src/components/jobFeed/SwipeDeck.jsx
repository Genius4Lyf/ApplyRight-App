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
import { Bookmark, X } from 'lucide-react';
import FitDot from './FitDot';
import { fitLabel, placeOf, postedWhen } from './jobText';

// THE JOBS AS CARDS (GENIUS, 2026-12-19): one job at a time, swiped like a deck.
//
//   swipe right  saves the job (it goes to the Saved tab)
//   swipe left   skips it (nothing is saved; the job stays in the list view)
//   tap          opens the job, with its fit check
//
// The two round buttons under the card do the same as the swipes, for anyone who would
// rather tap, and for screen readers. Calm, like the rest of the tab: one white card with
// a hairline border, the title in the serif, and no colour beyond the ink of the fit mark.
const SWIPE_AT = 110;

const Card = ({ job, onDecide, onOpen, top }) => {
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
        <span className="mt-10 block text-[15px] text-slate-600 dark:text-slate-300">
          {job.company}
        </span>
        <span className="mt-1 block font-heading text-[30px] font-bold leading-tight text-slate-900 dark:text-white">
          {job.title}
        </span>
        <span className="mt-2 block text-[15px] text-slate-500 dark:text-slate-400">
          {[place, when].filter(Boolean).join(' · ')}
        </span>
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
const SwipeDeck = ({ jobs, skipped = [], onDecide, onOpen, onShowList, onShowSaved }) => {
  const { t } = useTranslation();
  const [exitDir, setExitDir] = useState('skip');
  const queue = jobs.filter((j) => !j.saved && !skipped.includes(j.id));
  const top = queue[0];

  const decide = (dir) => {
    if (!top) return;
    setExitDir(dir);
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
      <p className="mb-3 text-[14px] text-slate-500 dark:text-slate-400">
        {t('jobFeed.swipe.left', { count: queue.length })}
      </p>
      <div className="relative h-[400px] select-none touch-pan-y">
        <AnimatePresence custom={exitDir} initial={false}>
          {queue
            .slice(0, 2)
            .reverse()
            .map((job) => (
              <Card
                key={job.id}
                job={job}
                top={job.id === top.id}
                onDecide={decide}
                onOpen={onOpen}
              />
            ))}
        </AnimatePresence>
      </div>
      <div className="mt-6 flex items-center justify-center gap-6">
        <button
          type="button"
          onClick={() => decide('skip')}
          aria-label={t('jobFeed.swipe.skipAria', { title: top.title })}
          className="flex h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-[0_2px_10px_rgba(15,23,42,0.06)] hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <X className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={() => decide('save')}
          aria-label={t('jobFeed.swipe.saveAria', { title: top.title })}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1c2a5e] text-white shadow-[0_2px_10px_rgba(15,23,42,0.12)] hover:bg-[#16224d] dark:bg-white dark:text-slate-900"
        >
          <Bookmark className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
};

export default SwipeDeck;
