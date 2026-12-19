import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  // eslint-disable-next-line no-unused-vars
  motion,
  AnimatePresence,
  animate,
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

const Card = ({ job, onDecide, onOpen, top, matchedLine, leaveDir }) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-8, 8]);
  const saveHint = useTransform(x, [20, SWIPE_AT], [0, 1]);
  const skipHint = useTransform(x, [-SWIPE_AT, -20], [1, 0]);
  const place = placeOf(job, t);
  const when = postedWhen(job.postedAt, t);
  // How many requirement rows fit in the room the card has; the rest are left out whole
  // rather than cut in half on a short screen.
  const checksRef = useRef(null);
  // A drag ends with the pointer let go over the card, which the browser counts as a tap:
  // that tap must not open the job.
  const dragged = useRef(false);
  const [rowsShown, setRowsShown] = useState(99);
  useLayoutEffect(() => {
    const box = checksRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const room = box.clientHeight;
      let n = 0;
      for (const row of box.children) {
        if (row.offsetTop + row.offsetHeight > room + 1) break;
        n += 1;
      }
      setRowsShown(n);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    measure();
    return () => ro.disconnect();
  }, [top]);
  const fitLine =
    job.fit && job.fit.total
      ? t('jobFeed.detail.fitLine', { met: job.fit.met, total: job.fit.total })
      : '';

  return (
    <motion.div
      className="absolute inset-0"
      // The card being swiped stays on top of the stack while it flies off: without a
      // z-index, the card that leaves can end up under the next one in the page.
      style={{ x, rotate, zIndex: top ? 2 : 1 }}
      data-tint={tintOf(job.id)}
      drag={top ? 'x' : false}
      dragElastic={0.6}
      onPointerDown={() => {
        dragged.current = false;
      }}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={(_, info) => {
        if (info.offset.x > SWIPE_AT || info.velocity.x > 600) onDecide('save');
        else if (info.offset.x < -SWIPE_AT || info.velocity.x < -600) onDecide('skip');
        else animate(x, 0, { type: 'spring', stiffness: 500, damping: 34 });
      }}
      initial={reduce ? { opacity: 0 } : { scale: 0.96, y: 10, opacity: 0 }}
      animate={top ? { scale: 1, y: 0, opacity: 1 } : { scale: 0.96, y: 12, opacity: 1 }}
      // Which way the card leaves is read when it leaves, from the deck's ref. Read from
      // AnimatePresence's custom value, a right swipe could fly off to the left.
      exit={() =>
        reduce
          ? { opacity: 0 }
          : {
              x: leaveDir.current === 'save' ? 560 : -560,
              opacity: 0,
              zIndex: 3,
              transition: {
                x: { duration: 0.34, ease: [0.32, 0.72, 0, 1] },
                opacity: { duration: 0.34, ease: 'easeIn' },
                zIndex: { duration: 0 },
              },
            }
      }
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
    >
      <button
        type="button"
        tabIndex={top ? 0 : -1}
        aria-hidden={top ? undefined : true}
        onClick={() => {
          if (!top || dragged.current) return;
          onOpen(job.id);
        }}
        onKeyDown={(e) => {
          if (!top) return;
          if (e.key === 'ArrowRight') onDecide('save');
          if (e.key === 'ArrowLeft') onDecide('skip');
        }}
        className="relative flex h-full w-full flex-col overflow-hidden rounded-[28px] border border-black/[0.08] bg-white p-5 text-left shadow-[0_8px_28px_rgba(15,23,42,0.08)] focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40"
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
        {/* The card behind is only a shape: its words would show through the gap. */}
        {top && (
          <>
            <span className="block shrink-0 text-[13px] font-medium text-slate-400 dark:text-slate-500">
              {typeof matchedLine === 'function' ? matchedLine(job) : matchedLine}
            </span>
            <span className="mt-4 block shrink-0 text-[15px] text-slate-600 dark:text-slate-300">
              {job.company}
            </span>
            <span className="mt-1 line-clamp-3 shrink-0 font-heading text-[28px] font-bold leading-tight text-slate-900 dark:text-white">
              {job.title}
            </span>
            <span className="mt-2 block shrink-0 text-[15px] text-slate-500 dark:text-slate-400">
              {[place, when].filter(Boolean).join(' · ')}
            </span>
            {/* The first few requirements, so the card is worth reading before it is opened. */}
            {/* As many as fit: a row that would be cut is hidden whole (see rowsShown). */}
            <span
              ref={checksRef}
              className="relative mt-4 block min-h-0 flex-1 space-y-2.5 overflow-hidden"
            >
              {(job.fit?.checks || []).map((q, i) => (
                <span
                  key={q.name}
                  className={`flex items-start gap-3 text-[15.5px] ${i >= rowsShown ? 'invisible' : ''}`}
                >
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
            {job.fit && (
              <span className="mt-4 block shrink-0 border-t border-black/[0.08] pt-4 dark:border-slate-800">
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
            <span className="mt-3 block shrink-0 text-[14px] text-slate-400 dark:text-slate-500">
              {t('jobFeed.swipe.tapHint')}
            </span>
            <span className="sr-only">{t('jobFeed.swipe.keysHint')}</span>
          </>
        )}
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
  const leaveDir = useRef('skip');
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
    leaveDir.current = dir;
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
    <div className="pt-4">
      {/* How to swipe, once, the first time the cards open: one short row above the card,
          so the card itself stays in view. */}
      {showHint && (
        <div
          role="note"
          aria-label={t('jobFeed.swipe.hintTitle')}
          className="mb-3 flex items-center gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
        >
          <p className="min-w-0 flex-1 text-[14.5px] leading-snug text-slate-700 dark:text-slate-200">
            <span className="font-semibold text-slate-900 dark:text-white">
              {t('jobFeed.swipe.hintShort')}
            </span>{' '}
            {t('jobFeed.swipe.hintTap')}
          </p>
          <button
            type="button"
            onClick={closeHint}
            className="h-9 shrink-0 rounded-full bg-[#1c2a5e] px-4 text-[14px] font-semibold text-white hover:bg-[#16224d] dark:bg-white dark:text-slate-900"
          >
            {t('jobFeed.swipe.hintOk')}
          </button>
        </div>
      )}
      {/* Tall enough to reach the nav, so there is no empty band under the card. */}
      <div
        className={`relative select-none touch-pan-y ${
          showHint ? 'h-[calc(100dvh-325px)] min-h-[320px]' : 'h-[calc(100dvh-250px)] min-h-[360px]'
        } max-h-[680px]`}
      >
        <AnimatePresence initial={false}>
          {queue
            .slice(0, 2)
            .reverse()
            .map((job) => (
              <Card
                key={job.id}
                job={job}
                top={job.id === top.id}
                matchedLine={matchedLine}
                leaveDir={leaveDir}
                onDecide={decide}
                onOpen={onOpen}
              />
            ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default SwipeDeck;
