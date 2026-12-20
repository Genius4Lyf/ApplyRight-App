import React from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, Phone } from 'lucide-react';
import { ARIA_CALL_PACKS } from '../../lib/plans';
import AriaCard from './AriaCard';

// HOW DO YOU WANT TO BUILD IT? (call-first New CV, approved by the owner Dec 19-20 2026)
//
// The first thing ARIA puts in front of a new CV. Two halves side by side, not two stacked
// rows: stacked, each row was mostly white space (owner's note). Call is always the
// recommended one. Chat leads to the "Here's the plan" card the chat has always shown.
//
// Three states, decided by the caller:
//   ready   — they have call time; both halves are the buttons.
//   noTime  — no call time: a Get call time button, and Continue on chat with their credits.
//   paid    — they just came back from buying call time: Start call is the button.
//
// Only rendered when the whole-CV call is switched on (StudioChat checks the engine), so
// nobody is offered a call that cannot start.
const StartChoiceCard = ({
  state = 'ready',
  callMinutes = null,
  credits = null,
  onCall,
  onChat,
  onGetCallTime,
  busy = false,
}) => {
  const { t } = useTranslation();
  const noTime = state === 'noTime';
  const paid = state === 'paid';
  const cheapest = ARIA_CALL_PACKS.reduce(
    (min, p) => (min == null || p.priceNgn < min ? p.priceNgn : min),
    null
  );

  const callNote = noTime
    ? t('ariaStudio.startChoice.noCallTime')
    : callMinutes != null
      ? t('ariaStudio.startChoice.callMinutes', { n: callMinutes })
      : null;

  // The halves stay tappable in every state: in noTime, tapping Call is the same as the
  // Get call time button below it, which is what someone tapping "Call" means.
  const half =
    'group flex min-w-0 flex-col items-start gap-2 px-4 pb-4 pt-4 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50 disabled:opacity-60 dark:hover:bg-white/5 dark:focus-visible:bg-white/5';

  return (
    <AriaCard cardKey="start-choice">
      <div className="ar-start-choice w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800">
          <button
            type="button"
            className={half}
            onClick={noTime ? onGetCallTime : onCall}
            disabled={busy}
            aria-label={t('ariaStudio.startChoice.callAria')}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900">
              <Phone className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="aria-keep-size text-[17px] font-semibold leading-tight text-slate-900 dark:text-slate-50 sm:text-[16px]">
                {t('ariaStudio.startChoice.call')}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-900 dark:text-slate-200">
                {t('ariaStudio.startChoice.recommended')}
              </span>
            </span>
            <span className="aria-keep-size text-[15px] leading-snug text-slate-600 dark:text-slate-300 sm:text-[14px]">
              {t('ariaStudio.startChoice.callBody')}
            </span>
            {callNote && (
              <span className="aria-keep-size text-[14px] leading-snug text-slate-400 dark:text-slate-500 sm:text-[13px]">
                {callNote}
              </span>
            )}
          </button>

          <button
            type="button"
            className={half}
            onClick={onChat}
            disabled={busy}
            aria-label={t('ariaStudio.startChoice.chatAria')}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="aria-keep-size mt-1 text-[17px] font-semibold leading-tight text-slate-900 dark:text-slate-50 sm:text-[16px]">
              {t('ariaStudio.startChoice.chat')}
            </span>
            <span className="aria-keep-size text-[15px] leading-snug text-slate-600 dark:text-slate-300 sm:text-[14px]">
              {t('ariaStudio.startChoice.chatBody')}
            </span>
            <span className="aria-keep-size text-[14px] leading-snug text-slate-400 dark:text-slate-500 sm:text-[13px]">
              {t('ariaStudio.startChoice.usesCredits')}
            </span>
          </button>
        </div>

        {(noTime || paid) && (
          <div className="border-t border-slate-200 px-4 pb-3 pt-4 dark:border-slate-800">
            {paid && (
              <p className="aria-keep-size mb-3 text-[15px] leading-snug text-slate-700 dark:text-slate-200 sm:text-[14px]">
                {t('ariaStudio.startChoice.youreSet')}
              </p>
            )}
            <button
              type="button"
              onClick={paid ? onCall : onGetCallTime}
              disabled={busy}
              className="btn-primary aria-keep-size h-11 w-full rounded-xl py-0 text-[16px] disabled:opacity-50 sm:h-10 sm:text-[15px]"
            >
              {busy
                ? t('ariaStudio.startChoice.settingUp')
                : paid
                  ? t('ariaStudio.startChoice.startCall')
                  : t('ariaStudio.startChoice.getCallTime', {
                      price: `₦${(cheapest ?? 1000).toLocaleString('en-NG')}`,
                    })}
            </button>
            <button
              type="button"
              onClick={onChat}
              disabled={busy}
              className="aria-keep-size mt-2 h-10 w-full rounded-xl text-[15px] font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50 dark:text-slate-100 dark:hover:bg-white/5 sm:text-[14px]"
            >
              {paid || credits == null
                ? t('ariaStudio.startChoice.continueOnChat')
                : t('ariaStudio.startChoice.continueOnChatWith', { n: credits })}
            </button>
          </div>
        )}
      </div>
    </AriaCard>
  );
};

export default StartChoiceCard;
