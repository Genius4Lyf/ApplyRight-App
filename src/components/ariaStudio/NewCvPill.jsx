import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
// eslint-disable-next-line no-unused-vars
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';

// THE NEW CV PILL, and the build pill it splits off (call-first New CV, owner Dec 19 2026:
// "user clicks it and it takes them to the cv health page, when the build comes, it splits
// like some bubble that splitted and when it closes, it joins back").
//
// While a CV is being built, the header's centre shows how far along it is: a ring, "New CV"
// and "2 of 6 done". Tapping it opens CV health. When a role or project is being built, its
// pill (portalled in by StudioChat) comes OUT of this one and travels to the header's right-
// hand corner, where the heart used to be, while the New CV pill stays in the centre (on a
// phone it keeps only its ring then). When the role is filed, the role's pill travels back
// into the centre pill and the two are one again (GENIUS, Dec 20 2026).
//
// THE BUBBLE. During those two moves only, the row is drawn through an SVG "goo" filter:
// blur, then a hard alpha threshold, so two shapes close together read as one blob with a
// neck between them that pinches and breaks. `feComposite atop` lays the real pills back
// over the blob, so text and icons stay sharp. Outside the moves there is no filter, so the
// pills keep their shadows and nothing is redrawn through it.
//
// ON EVERY CV (GENIUS, Dec 20 2026: "Pill on every CV"). Outside a build the same pill reads
// "CV health" with the CV's name under it, and the ring shows how complete the CV is. It is
// the one way into CV health, so the red heart that used to sit in the header is gone.
//
// WHY A MUTATION OBSERVER and not the `buildPillUp` flag: the flag is set in an effect
// after the role's pill has already painted once in its final place. The observer runs as a
// microtask straight after React's commit, before the browser paints, so the pill can be
// put back inside the bubble before anyone sees it anywhere else.

const RING = 22;
const STROKE = 2.5;

const ProgressRing = ({ done, total }) => {
  const r = (RING - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const frac = total ? Math.min(1, Math.max(0, done / total)) : 0;
  return (
    <svg
      width={RING}
      height={RING}
      viewBox={`0 0 ${RING} ${RING}`}
      className="shrink-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx={RING / 2}
        cy={RING / 2}
        r={r}
        fill="none"
        strokeWidth={STROKE}
        className="stroke-slate-200 dark:stroke-slate-700"
      />
      <circle
        cx={RING / 2}
        cy={RING / 2}
        r={r}
        fill="none"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
        className="ar-newcv-ring stroke-slate-900 transition-[stroke-dashoffset] duration-500 dark:stroke-white"
      />
    </svg>
  );
};

const SPLIT = { type: 'spring', stiffness: 260, damping: 22, mass: 0.9 };
const GOO_MS = 750;

const NewCvPill = ({
  show = false,
  mode = 'build', // 'build': "New CV, 2 of 6 done" | 'health': "CV health" and the CV's name
  name = '',
  done = 0,
  total = 6,
  onOpen,
  slotRef,
  pillClass = '',
}) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const rowRef = useRef(null);
  const pillRef = useRef(null);
  const slotEl = useRef(null);
  const lastSlot = useRef({ left: 0, width: 0 });
  const gooTimer = useRef(0);
  const slotControls = useAnimationControls();
  const [slotFilled, setSlotFilled] = useState(false);
  const [goo, setGoo] = useState(false);
  const [ghost, setGhost] = useState(null);

  const animate = show && !reduce;

  const runGoo = () => {
    window.clearTimeout(gooTimer.current);
    setGoo(true);
    gooTimer.current = window.setTimeout(() => setGoo(false), GOO_MS);
  };
  useEffect(() => () => window.clearTimeout(gooTimer.current), []);

  // Hand the slot to the page (which hands it to StudioChat for the portal), and watch it.
  // Stable, or React would detach and reattach it every render and the page's slot state
  // would flip to null and back, remounting the portal inside it.
  const setSlot = useCallback(
    (node) => {
      slotEl.current = node;
      slotRef?.(node);
    },
    [slotRef]
  );

  useLayoutEffect(() => {
    const node = slotEl.current;
    if (!node) return undefined;
    const measure = () => {
      if (!node.childElementCount || !rowRef.current) return;
      const row = rowRef.current.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      lastSlot.current = { left: box.left - row.left, width: box.width };
    };
    let filled = node.childElementCount > 0;
    setSlotFilled(filled);
    const mo = new MutationObserver(() => {
      const now = node.childElementCount > 0;
      if (now === filled) return;
      filled = now;
      setSlotFilled(now);
      if (!animate) return;
      if (now) {
        // Out of the New CV pill in the centre and across to the right-hand corner, where
        // the heart used to sit (GENIUS, Dec 20 2026): it starts at the pill's centre.
        const from = pillCentreX() - node.getBoundingClientRect().left;
        slotControls.set({ x: from, scale: 0.5, opacity: 0 });
        runGoo();
        slotControls.start({ x: 0, scale: 1, opacity: 1, transition: SPLIT });
      } else {
        // The role's pill has already gone from the slot, so a plain shape of the same
        // size makes the trip back in.
        const rowLeft = rowRef.current?.getBoundingClientRect().left || 0;
        const { left, width } = lastSlot.current;
        setGhost({ left, width, toX: pillCentreX() - rowLeft - left - width / 2, key: Date.now() });
        runGoo();
      }
    });
    mo.observe(node, { childList: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(node);
    measure();
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
    // slotControls is stable; `animate` decides whether the moves run at all.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate]);

  // Where the New CV pill's centre is, in the page; the split starts and the join ends here.
  function pillCentreX() {
    const box = pillRef.current?.getBoundingClientRect();
    return box ? box.left + box.width / 2 : 0;
  }

  // While a role's pill is out, a phone has no room for both at full width, so the New CV
  // pill keeps only its ring there; from `sm` up it keeps its words.
  const compact = show && slotFilled;

  return (
    <div
      ref={rowRef}
      className="relative flex min-w-0 flex-1 items-center gap-2"
      style={goo ? { filter: 'url(#ar-pill-goo)' } : undefined}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <filter id="ar-pill-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* The New CV pill sits in the centre of the row, between two equal spacers; the role's
          pill goes at the far right, where the heart used to be. */}
      <div aria-hidden="true" className="min-w-0 flex-1" />
      {show && (
        <motion.button
          ref={pillRef}
          layout={!reduce}
          transition={SPLIT}
          type="button"
          onClick={onOpen}
          aria-label={
            mode === 'health'
              ? t('ariaStudio.newCvPill.healthAria', { done, total })
              : t('ariaStudio.newCvPill.aria', { done, total })
          }
          className={`ar-newcv-pill pointer-events-auto relative z-[1] flex h-11 shrink-0 items-center rounded-full ${
            compact
              ? 'w-11 justify-center sm:w-[260px] sm:justify-start sm:gap-2.5 sm:pl-3 sm:pr-2'
              : 'min-w-0 max-w-[260px] flex-[3] gap-2.5 pl-3 pr-2 sm:w-[260px] sm:flex-none'
          } ${pillClass}`}
        >
          <motion.span layout={!reduce ? 'position' : false} className="flex shrink-0">
            <ProgressRing done={done} total={total} />
          </motion.span>
          <span
            className={`min-w-0 flex-1 flex-col items-start text-left leading-tight ${
              compact ? 'hidden sm:flex' : 'flex'
            }`}
          >
            <span className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">
              {mode === 'health'
                ? t('ariaStudio.newCvPill.healthTitle')
                : t('ariaStudio.newCvPill.title')}
            </span>
            <span className="max-w-full truncate text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
              {mode === 'health'
                ? name || t('ariaStudio.newCvPill.untitled')
                : t('ariaStudio.newCvPill.progress', { done, total })}
            </span>
          </span>
          <ChevronRight
            className={`h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500 ${
              compact ? 'hidden sm:block' : ''
            }`}
            aria-hidden="true"
          />
        </motion.button>
      )}

      <div aria-hidden="true" className="min-w-0 flex-1" />
      <motion.div
        ref={setSlot}
        animate={slotControls}
        style={{ transformOrigin: 'left center' }}
        className="flex min-w-0 max-w-[60%] shrink empty:hidden sm:max-w-[320px]"
      />

      {ghost && (
        <motion.div
          key={ghost.key}
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 h-11 rounded-full ${pillClass}`}
          style={{ left: ghost.left, width: ghost.width, transformOrigin: 'left center' }}
          initial={{ x: 0, scale: 1, opacity: 1 }}
          animate={{ x: ghost.toX, scale: 0.4, opacity: 0 }}
          transition={{ ...SPLIT, opacity: { duration: 0.45, delay: 0.15 } }}
          onAnimationComplete={() => setGhost(null)}
        />
      )}
    </div>
  );
};

export default NewCvPill;
