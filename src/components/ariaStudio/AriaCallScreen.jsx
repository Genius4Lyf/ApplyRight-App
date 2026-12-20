import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
// `motion` is used only via <motion.div> in JSX; this eslint config lacks
// jsx-uses-vars so it reads as unused — suppress the false positive.
// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { AudioLines, Check, ChevronDown, Mic, MicOff, X } from 'lucide-react';

// THE CALL, full screen.
//
// Approved design (plan doc, Dec 19, screen 3): white page, ARIA's mark on one brand-coloured
// circle, her current line as a large caption, a small "Listening" line, and three controls
// along the bottom: hands-free, hold to talk, end.
//
// ONLY ARIA'S WORDS ARE SHOWN (GENIUS, Dec 19: "let's not show what the user said on the
// screen, we can show aria's own but not the user's own"). The user's speech is still
// transcribed and handed to the bullet writer at the end; it just never appears here.
//
// On hold (ARIA has finished and the bullets are being written) the header says so and a
// sheet slides up over the controls with whatever the caller passes as `holdContent`.
//
// Like AriaLiveOrb, the audio level is read outside React: the circle's scale is written to
// the DOM from a rAF loop, so ARIA talking never re-renders the page underneath.

const mmss = (n) => {
  const s = Math.max(0, Math.round(n || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const ListeningBars = () => (
  <span className="aria-call-bars text-[var(--brand,#0f172a)] dark:text-white" aria-hidden="true">
    <span />
    <span />
    <span />
    <span />
    <span />
  </span>
);

const ControlButton = ({ label, pressed, disabled, onClick, children, strong = false }) => (
  <div className="flex w-[92px] flex-col items-center gap-2.5">
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`ar-call-ctl grid h-[68px] w-[68px] place-items-center rounded-full border transition-colors disabled:opacity-40 ${
        pressed
          ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
          : 'border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-200'
      }`}
    >
      {children}
    </button>
    <span
      className={`ar-call-label text-[14px] ${
        strong
          ? 'font-semibold text-slate-900 dark:text-white'
          : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      {label}
    </span>
  </div>
);

const AriaCallScreen = ({
  state = 'connecting',
  stream = null,
  ariaLine = '',
  entryLabel = '',
  elapsedSec = 0,
  secondsLeft = null,
  talkMode = 'hands-free',
  modePending = false,
  pressing = false,
  // Whether ARIA heard the caller's last answer (lib/ariaPipeline onHeard): 'sending',
  // 'heard', 'missed', 'failed', 'short', or null. Only ever a cue, never their words: the
  // call screen shows ARIA's words alone.
  heard = null,
  muted = false,
  holding = false,
  holdContent = null,
  onCollapse,
  onTalkModeChange,
  onPressTalk,
  onReleaseTalk,
  onToggleMute,
  onEnd,
  onCloseHold,
  footer = null,
}) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const circleRef = useRef(null);
  const rafRef = useRef(0);
  const pressedRef = useRef(false);

  // ARIA's voice moves the circle a little. Without the stream it simply stays still.
  useEffect(() => {
    if (!stream || reduce) return undefined;
    let ctx = null;
    let source = null;
    let analyser = null;
    let data = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      data = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      return undefined;
    }
    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(data);
      const level = data.reduce((a, b) => a + b, 0) / data.length / 255;
      if (circleRef.current) {
        circleRef.current.style.transform = `scale(${(1 + Math.min(level, 0.5) * 0.12).toFixed(3)})`;
      }
    };
    draw();
    return () => {
      cancelAnimationFrame(rafRef.current);
      try {
        source?.disconnect();
        ctx?.close();
      } catch {
        /* already closed */
      }
    };
  }, [stream, reduce]);

  // The page underneath must not scroll while the call covers it.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const press = (e) => {
    if (pressedRef.current) return;
    e?.preventDefault?.();
    try {
      e?.currentTarget?.setPointerCapture?.(e.pointerId);
    } catch {
      /* not a pointer event */
    }
    pressedRef.current = true;
    onPressTalk?.();
  };
  const release = () => {
    if (!pressedRef.current) return;
    pressedRef.current = false;
    onReleaseTalk?.();
  };

  const holdMode = talkMode === 'hold';
  const connecting = state === 'connecting';

  let status = null;
  if (holding) {
    status = null;
  } else if (connecting) {
    status = <span>{t('ariaStudio.ariaLive.screen.connecting')}</span>;
  } else if (holdMode && pressing) {
    status = (
      <>
        <ListeningBars />
        <span>{t('ariaStudio.ariaLive.screen.listening')}</span>
      </>
    );
  } else if (heard === 'sending' && state === 'thinking') {
    // Their answer is on its way to ARIA, so they know it went.
    status = <span data-heard="sending">{t('ariaStudio.ariaLive.screen.sending')}</span>;
  } else if (heard === 'heard') {
    status = (
      <span data-heard="heard" className="inline-flex items-center gap-1.5">
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
        {t('ariaStudio.ariaLive.screen.heardYou')}
      </span>
    );
  } else if (heard === 'missed' || heard === 'failed' || heard === 'short') {
    const key = { missed: 'missedYou', failed: 'couldntHear', short: 'keepHolding' }[heard];
    status = (
      <span data-heard={heard} className="text-amber-600 dark:text-amber-400">
        {t(`ariaStudio.ariaLive.screen.${key}`)}
      </span>
    );
  } else if (state === 'thinking' && !pressing) {
    // The cheaper engine: ARIA is working out her answer. Nothing to do yet.
    status = null;
  } else if (holdMode ? pressing : state === 'listening' && !muted) {
    status = (
      <>
        <ListeningBars />
        <span>{t('ariaStudio.ariaLive.screen.listening')}</span>
      </>
    );
  } else if (!holdMode && muted) {
    status = <span>{t('ariaStudio.ariaLive.screen.muted')}</span>;
  } else if (holdMode) {
    status = <span>{t('ariaStudio.ariaLive.screen.holdToAnswer')}</span>;
  }

  const long = ariaLine.length > 150;
  const low = secondsLeft != null && secondsLeft <= 60;

  const screen = (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={t('ariaStudio.ariaLive.screen.title')}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 34 }}
      data-aria-call-screen=""
      className="fixed inset-0 z-[80] flex select-none flex-col bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] dark:bg-slate-950"
    >
      {/* Header: collapse, who and what, minutes left. */}
      <div className="grid grid-cols-[64px_1fr_64px] items-start px-4 pt-4 sm:grid-cols-[120px_1fr_120px]">
        <div>
          {!holding && onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              aria-label={t('ariaStudio.ariaLive.screen.collapse')}
              className="ar-call-icon grid h-10 w-10 place-items-center rounded-full text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              <ChevronDown className="h-6 w-6" strokeWidth={1.75} />
            </button>
          )}
        </div>
        <div className="text-center">
          <p className="ar-call-title text-[17px] font-semibold tracking-[0.02em] text-slate-900 dark:text-white">
            ARIA
          </p>
          <p className="ar-call-sub mt-0.5 text-[14px] tabular-nums text-slate-500 dark:text-slate-400">
            {holding
              ? t('ariaStudio.ariaLive.screen.onHold')
              : [entryLabel, mmss(elapsedSec)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="pt-2 text-right">
          {holding && onCloseHold && (
            <button
              type="button"
              onClick={onCloseHold}
              className="ar-call-sub text-[15px] text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t('ariaStudio.ariaLive.screen.close')}
            </button>
          )}
          {secondsLeft != null && !holding && (
            <span
              className={`text-[14px] tabular-nums ${
                low
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'ar-call-sub text-slate-500 dark:text-slate-400'
              }`}
            >
              {secondsLeft >= 60
                ? t('ariaStudio.ariaLive.screen.minLeft', { n: Math.floor(secondsLeft / 60) })
                : t('ariaStudio.ariaLive.screen.secLeft', {
                    n: Math.max(0, Math.round(secondsLeft)),
                  })}
            </span>
          )}
        </div>
      </div>

      {/* ARIA and her words. On hold they step back, so the sheet is all there is to read. */}
      <div
        className={`flex min-h-0 flex-1 flex-col items-center overflow-hidden px-7 transition-opacity duration-300 ${
          holding ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
        aria-hidden={holding || undefined}
      >
        <div className="flex flex-[0.9] items-center justify-center">
          <div
            ref={circleRef}
            className="ar-call-orb grid h-[148px] w-[148px] place-items-center rounded-full bg-slate-900 transition-transform duration-100 sm:h-[168px] sm:w-[168px] dark:bg-slate-800"
          >
            <span className="aria-call-mark" data-speaking={state === 'speaking'}>
              <span className="aria-call-mark-ring" />
              <span className="aria-call-mark-dot" />
              <span className="aria-call-mark-sat" />
            </span>
          </div>
        </div>
        <div className="w-full max-w-[520px] flex-1">
          <p
            aria-live="polite"
            className={`ar-call-line font-sans tracking-[-0.01em] text-slate-900 dark:text-white ${
              long ? 'text-[22px] leading-[1.35]' : 'text-[27px] leading-[1.3] sm:text-[30px]'
            }`}
          >
            {ariaLine}
          </p>
          <div className="ar-call-sub mt-5 flex min-h-[22px] items-center gap-2.5 text-[16px] text-slate-500 dark:text-slate-400">
            {status}
          </div>
        </div>
      </div>

      {/* On hold: ARIA waits, small, above the sheet. A tall sheet simply covers her. */}
      {holding && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[124px] flex justify-center"
          aria-hidden="true"
        >
          <div className="ar-call-orb grid h-[72px] w-[72px] place-items-center rounded-full bg-slate-900 dark:bg-slate-800">
            <span className="aria-call-mark scale-[0.62]">
              <span className="aria-call-mark-ring" />
              <span className="aria-call-mark-dot" />
              <span className="aria-call-mark-sat" />
            </span>
          </div>
        </div>
      )}

      {/* Anything the caller adds above the controls (the job's requirements). */}
      {!holding && footer && <div className="mx-auto w-full max-w-[560px] px-5">{footer}</div>}

      {/* Controls. Hidden under the sheet while on hold. */}
      {!holding && (
        <div className="flex items-start justify-center gap-6 px-6 pb-8 pt-2 sm:gap-10">
          <ControlButton
            label={t('ariaStudio.ariaLive.screen.handsFree')}
            pressed={!holdMode}
            disabled={connecting || modePending}
            onClick={() => onTalkModeChange?.(holdMode ? 'hands-free' : 'hold')}
          >
            <AudioLines className="h-6 w-6" strokeWidth={1.75} />
          </ControlButton>

          <div className="-mt-5 flex w-[120px] flex-col items-center gap-2.5">
            {holdMode ? (
              <button
                type="button"
                aria-label={t('ariaStudio.ariaLive.screen.holdToTalk')}
                disabled={connecting || modePending}
                onPointerDown={press}
                onPointerUp={release}
                onPointerCancel={release}
                onLostPointerCapture={release}
                onContextMenu={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(e);
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') release();
                }}
                style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
                className={`ar-call-primary grid h-[104px] w-[104px] place-items-center rounded-full bg-slate-900 text-white transition-transform duration-150 disabled:opacity-40 dark:bg-white dark:text-slate-900 ${
                  pressing ? 'scale-[0.94]' : ''
                }`}
              >
                <Mic className="h-8 w-8" strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="button"
                aria-label={
                  muted
                    ? t('ariaStudio.ariaLive.screen.unmute')
                    : t('ariaStudio.ariaLive.screen.mute')
                }
                aria-pressed={muted}
                disabled={connecting}
                onClick={onToggleMute}
                className="ar-call-primary grid h-[104px] w-[104px] place-items-center rounded-full bg-slate-900 text-white transition-colors disabled:opacity-40 dark:bg-white dark:text-slate-900"
              >
                {muted ? (
                  <MicOff className="h-8 w-8" strokeWidth={1.75} />
                ) : (
                  <Mic className="h-8 w-8" strokeWidth={1.75} />
                )}
              </button>
            )}
            <span className="ar-call-title text-[15px] font-semibold text-slate-900 dark:text-white">
              {holdMode
                ? t('ariaStudio.ariaLive.screen.holdToTalk')
                : muted
                  ? t('ariaStudio.ariaLive.screen.unmute')
                  : t('ariaStudio.ariaLive.screen.mute')}
            </span>
          </div>

          <ControlButton label={t('ariaStudio.ariaLive.screen.end')} onClick={onEnd}>
            <X className="h-6 w-6" strokeWidth={1.75} />
          </ControlButton>
        </div>
      )}

      <AnimatePresence>
        {holding && holdContent && (
          <motion.div
            key="hold-sheet"
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            className="ar-call-sheet absolute inset-x-0 bottom-0 flex max-h-[calc(100%-96px)] flex-col overflow-hidden rounded-t-[28px] border-t border-slate-100 bg-white shadow-[0_-18px_40px_-24px_rgba(15,23,42,0.35)] dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex justify-center pb-1 pt-3" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
              {holdContent}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(screen, document.body) : screen;
};

export default AriaCallScreen;
