import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, Mic, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ModelPicker from '../ModelPicker';
import { isSpeechRecognitionSupported, startDictation } from '../../lib/speech';
import { costForActionTier, tierOf, tierAlwaysMeters, tierLabelKey } from '../../lib/models';
import { pressable } from '../../lib/ariaMotion';

// THE Aria composer — one docked input shared by every Aria chat surface (the builder's
// AriaChat + AskAriaGenerate, the Target step's inert parity row, StudioChat, and
// SectionCoach's portaled dock). It used to be five near-identical copies; a change to
// the input meant five edits, so it lives here now.
//
// Shape: ONE row inside a rounded rectangle — textarea · model chip · send — mirroring the
// reference chat's input bar (soft shadow instead of a hard border, generous height,
// the model chip trailing on the right rather than leading on the left). A second
// footer row would double the resting height (~86px vs ~48px), which is real estate a
// phone can't spare, so it stays single-row.
//
// Two things that look broken if they drift:
//   · `items-end`, never items-center — the textarea auto-grows, and centred controls
//     float to the middle of a 3-line box instead of sitting on its bottom edge.
//   · the focus treatment belongs to the CONTAINER via `focus-within`; a ring on the
//     textarea would outline the text alone, not the box.
// Ink throughout, including the focus ring — no indigo anywhere in this component.
//
// Props:
//   value/onChange(string)/onSend  the controlled input and its submit
//   inputRef                       forwarded to the textarea — callers reset its height
//                                  after a send and focus it when inserting a starter
//   disabled  the textarea is inert (a card owns the stream); it dims, the control row
//             stays live so the model/theme are still switchable
//   busy      a turn is in flight — blocks send without dimming the input
//   inert     permanently decorative (the Target step, which is driven by its form)
//   modelId/onSelectModel  the per-CV Aria model (see hooks/useAriaModel)
//   showModelPicker  set false when the caller already surfaces the model chip elsewhere
//                     (Aria Studio's header) — keeps the input row from duplicating it
//   sendLabel  render a text send button instead of the round arrow
//   note/footer  optional lines above the box / below it
//   hideDisclaimer  omit the "AI can make mistakes" line — reclaims the row on a cramped mobile keyboard view
const AriaComposer = ({
  value = '',
  onChange,
  onSend,
  inputRef,
  placeholder,
  disabled = false,
  busy = false,
  inert = false,
  modelId,
  onSelectModel,
  showModelPicker = true,
  showModelNotice = false,
  sendLabel = null,
  sendAriaLabel,
  note = null,
  footer = null,
  className = '',
  hideDisclaimer = false,
  // CLAUDE DUET'S MESSAGE BOX (GENIUS, Dec 2026: "i want it exactly like yours"). One slim
  // line at rest (52px, not 68), nearly the full width of the phone, a hairline border and
  // no drop shadow, and the send arrow only once there is something to send — the mic
  // holds that corner until then. Aria Studio's chat and its interview box use it; the
  // other composers keep their roomier box.
  compact = false,
}) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [listening, setListening] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [modelNotice, setModelNotice] = useState(null);
  const textareaRef = useRef(null);
  const stopDictationRef = useRef(null);
  const dictatedPrefixRef = useRef('');
  // Defaults resolve to i18n at render — a caller-supplied string still wins.
  const resolvedPlaceholder = placeholder ?? t('cvBuilder.ariaComposer.placeholder');
  const resolvedSendAriaLabel = sendAriaLabel ?? t('cvBuilder.ariaComposer.send');
  const inputInert = disabled || inert;
  const canSend = !inputInert && !busy && value.trim().length >= 2;
  const canDictate = !inputInert && !busy && isSpeechRecognitionSupported();
  const hasText = value.trim().length > 0;
  // The resting height of the text field: 44px inside the compact box, 56px otherwise.
  const restH = compact ? 44 : 56;
  const showSend = !compact || hasText || !!sendLabel;

  useEffect(() => {
    if (!showModelNotice) return undefined;
    const onModelSelected = (event) => setModelNotice(event.detail?.modelId || null);
    window.addEventListener('aria:model-selected', onModelSelected);
    return () => window.removeEventListener('aria:model-selected', onModelSelected);
  }, [showModelNotice]);

  useEffect(() => {
    if (!modelNotice) return undefined;
    const timeout = window.setTimeout(() => setModelNotice(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [modelNotice]);

  const resizeTextarea = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const filled = value.trim().length > 0;
    // Match the chat-composer behavior: once the field has expanded, retain that
    // roomy full-width edit state while any text remains. It resets only when the
    // user clears the message entirely.
    const wrapped = filled && textarea.scrollHeight > restH;
    // Placeholder-only composers always return to their true compact resting height.
    textarea.style.height = filled
      ? `${Math.max(restH, Math.min(textarea.scrollHeight, 240))}px`
      : `${restH}px`;
    // Derive the sticky expanded state from the previous value inside the setter.
    // Keeping `expanded` out of this callback's dependencies prevents a resize →
    // setState → resize loop in the layout effect.
    setExpanded((wasExpanded) => {
      const shouldExpand = wrapped || (wasExpanded && filled);
      return wasExpanded === shouldExpand ? wasExpanded : shouldExpand;
    });
  }, [value, restH]);

  // Resize before paint. A regular effect briefly displayed the temporary `auto`
  // height, which looked like a vertical jump during live transcription.
  // It also runs when `expanded` flips: the padding changes then, so a long paste
  // measured in the narrow layout would otherwise keep extra blank height.
  useLayoutEffect(() => {
    resizeTextarea();
  }, [resizeTextarea, expanded]);

  useEffect(
    () => () => {
      stopDictationRef.current?.();
    },
    []
  );

  const stopDictation = () => {
    stopDictationRef.current?.();
    stopDictationRef.current = null;
    setListening(false);
  };

  const toggleDictation = () => {
    if (listening) {
      stopDictation();
      return;
    }

    // Preserve typed text; each interim transcript replaces only its live tail.
    dictatedPrefixRef.current = value.trimEnd();
    setListening(true);
    stopDictationRef.current = startDictation({
      onText: (transcript) => {
        const prefix = dictatedPrefixRef.current;
        onChange?.([prefix, transcript].filter(Boolean).join(prefix && transcript ? ' ' : ''));
      },
      onEnd: () => {
        stopDictationRef.current = null;
        setListening(false);
      },
      onError: () => {
        stopDictationRef.current = null;
        setListening(false);
      },
    });
  };

  const send = () => {
    // Reset immediately; a late browser `onend` cannot restore sent text.
    if (listening) stopDictation();
    onSend?.();
  };

  const handleTextChange = (event) => {
    // A physical keyboard (or paste) means the user has taken over from voice.
    // Stop first so a delayed recognition result cannot overwrite their typing.
    if (listening) stopDictation();
    onChange?.(event.target.value);
  };

  const setTextareaRef = (node) => {
    textareaRef.current = node;
    if (typeof inputRef === 'function') inputRef(node);
    // The documented contract forwards the DOM textarea to the caller.
    // eslint-disable-next-line react-hooks/immutability
    else if (inputRef) inputRef.current = node;
  };

  return (
    <div className={className}>
      {note}

      {/* Capped and centered — on a wide desktop the pill stays chat-width, it doesn't
          stretch edge to edge with the column (matches the reference chat). */}
      <div
        className={
          // Compact: the dock's own 16px gutter less 4px, so the box sits 12px from the
          // phone's edges like Duet's, instead of 28px.
          compact ? 'max-w-4xl -mx-1 sm:mx-auto' : 'w-full max-w-4xl mx-auto px-3 sm:px-0'
        }
      >
        <div
          // A ROUNDED RECTANGLE AT REST, not a capsule. It used to be a full pill that
          // switched to a rounded box once the text wrapped, so the shape jumped mid-word.
          // Now it is one shape throughout: it grows with the message (see resizeTextarea),
          // stops at 240px, and scrolls inside after that.
          className={`relative border bg-white dark:bg-slate-900 transition-[border-color,box-shadow] ${
            compact
              ? 'rounded-[22px] p-1'
              : 'rounded-[24px] shadow-md shadow-slate-900/10 dark:shadow-black/30 p-1.5'
          } ${
            listening
              ? 'border-rose-300/80 dark:border-rose-400/40'
              : compact
                ? 'border-slate-300/80 dark:border-slate-700'
                : 'border-slate-200/70 dark:border-slate-700/80'
          }`}
        >
          <AnimatePresence>
            {modelNotice && (
              <motion.div
                key={modelNotice}
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: 5, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.98 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                // THE NOTICE HAS TO BE TRUE OF THE MODEL THAT IS ACTUALLY SELECTED.
                //
                // This asked `tier === 'flagship'` and treated everything else as free —
                // so the moment a third, metered tier existed, someone on Advanced was
                // told "this back-and-forth is free" while being charged 2 credits a
                // message. Reported from use. Amber now means "this costs", whichever
                // metered tier it is, and the number comes from that tier's own price
                // rather than a hardcoded flagship lookup.
                className={`pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[8px] uppercase tracking-wide shadow-sm ${
                  tierAlwaysMeters(tierOf(modelNotice))
                    ? 'border-amber-200 bg-amber-50/95 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'border-emerald-200 bg-emerald-50/95 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                }`}
              >
                {tierAlwaysMeters(tierOf(modelNotice))
                  ? t('ariaStudio.sectionCoach.meteredTurnCost', {
                      tier: t(tierLabelKey(tierOf(modelNotice))),
                      n: costForActionTier('ARIA_CHAT_MESSAGE', tierOf(modelNotice)),
                    })
                  : t('ariaStudio.sectionCoach.freeBackAndForth')}
              </motion.div>
            )}
          </AnimatePresence>
          <textarea
            ref={setTextareaRef}
            value={value}
            disabled={inputInert}
            onChange={handleTextChange}
            // Auto-grow to the content, capped at a roomy Google-like height (where the textarea's own
            // scrollbar takes over — hidden via scrollbar-none).
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder={resolvedPlaceholder}
            // Prose, not a credential field — keeps password managers / AutoFill from
            // claiming a row of the keyboard accessory bar, while predictive text stays on.
            name="aria-message"
            autoComplete="off"
            autoCorrect="on"
            autoCapitalize="sentences"
            spellCheck="true"
            enterKeyHint="send"
            data-1p-ignore="true"
            data-lpignore="true"
            data-bwignore="true"
            data-form-type="other"
            // min-w-0 is load-bearing: without it flex refuses to shrink the textarea and
            // the send button gets pushed out of a narrow row.
            // py-4 + leading-6 fills the 56px resting field exactly, vertically centering
            // the text line with the 44px control buttons rather than leaving it top-heavy.
            className={`block w-full bg-transparent border-0 outline-none resize-none overscroll-none [touch-action:pan-y] text-[17px] leading-6 text-slate-800 dark:text-slate-100 placeholder:text-[17px] placeholder:font-normal placeholder-slate-400 dark:placeholder-slate-500 scrollbar-none max-h-[240px] ${
              compact ? 'min-h-11 py-2.5' : 'min-h-14 py-4'
            } ${
              expanded
                ? 'px-3'
                : compact
                  ? `${showModelPicker ? 'pl-11 sm:pl-32' : 'pl-3'} ${showSend ? 'pr-[88px]' : 'pr-12'}`
                  : showModelPicker
                    ? 'pl-12 pr-28 sm:pl-32'
                    : 'pl-3 pr-28'
            } ${inputInert ? 'opacity-50' : ''} ${inert ? 'cursor-not-allowed' : ''}`}
          />

          <div
            className={
              expanded
                ? `pointer-events-none flex ${compact ? 'h-9' : 'h-11'} items-center gap-2 px-1 ${
                    showModelPicker ? 'justify-between' : 'justify-end'
                  }`
                : `pointer-events-none absolute top-1/2 flex -translate-y-1/2 items-center gap-2 ${
                    compact ? 'inset-x-1 h-9' : 'inset-x-1.5 h-11'
                  } ${showModelPicker ? 'justify-between' : 'justify-end'}`
            }
          >
            {/* The model chip trails the text, right of the input — mirrors the reference
              chat's layout. Its menu drops UP since the composer is docked at the bottom
              of the viewport. Omitted entirely when the caller already shows the model
              elsewhere (Aria Studio's header). */}
            {showModelPicker && (
              <div className="pointer-events-auto">
                <ModelPicker
                  value={modelId}
                  onSelect={onSelectModel}
                  drop="up"
                  align="right"
                  compact
                />
              </div>
            )}

            <div className="pointer-events-auto flex items-center gap-2">
              {canDictate && (
                <button
                  type="button"
                  onClick={toggleDictation}
                  aria-label={
                    listening
                      ? t('cvBuilder.ariaComposer.stopDictation')
                      : t('cvBuilder.ariaComposer.startDictation')
                  }
                  aria-pressed={listening}
                  className={`relative shrink-0 ${compact ? 'h-9' : 'h-11'} rounded-full transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-white/40 ${
                    listening
                      ? 'w-[92px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      : `${compact ? 'w-9' : 'w-11'} text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100`
                  }`}
                >
                  {listening ? (
                    <span
                      className="flex h-full items-center justify-center gap-[3px]"
                      aria-hidden="true"
                    >
                      {[12, 19, 27, 16, 23, 13, 20].map((height, index) => (
                        <span
                          key={index}
                          className="w-[2px] rounded-full bg-current animate-pulse"
                          style={{ height: `${height}px`, animationDelay: `${index * 90}ms` }}
                        />
                      ))}
                      <span
                        className={`ml-1 flex ${compact ? 'h-7 w-7' : 'h-8 w-8'} items-center justify-center rounded-full bg-rose-500 text-white`}
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </span>
                    </span>
                  ) : (
                    <Mic className="mx-auto h-5 w-5" />
                  )}
                </button>
              )}

              {/* Sending is the one press in here that commits something, and it had no
              physical answer at all — the button changed colour and that was it. It
              depresses now, so the tap lands. */}
              {showSend && (
                <motion.button
                  {...pressable(reduce)}
                  type="button"
                  onClick={send}
                  disabled={!canSend}
                  aria-label={resolvedSendAriaLabel}
                  className={`shrink-0 ${compact ? 'h-9' : 'h-11'} flex items-center justify-center rounded-full transition-colors ${
                    sendLabel
                      ? 'px-4 text-[13px] font-semibold'
                      : `${compact ? 'w-9' : 'w-11'} aspect-square`
                  } ${
                    inert
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40'
                  }`}
                >
                  {sendLabel || <ArrowUp className={compact ? 'h-[18px] w-[18px]' : 'w-5 h-5'} />}
                </motion.button>
              )}
            </div>
          </div>
        </div>

        {!hideDisclaimer && (
          <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
            {t('cvBuilder.ariaComposer.aiDisclaimer')}
          </p>
        )}
      </div>

      {footer}
    </div>
  );
};

export default AriaComposer;
