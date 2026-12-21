import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
// `motion` is used only via <motion.*> in JSX; this eslint config lacks jsx-uses-vars so it
// reads as unused, the same false positive SectionCoach suppresses.
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Check, Minus, Plus } from 'lucide-react';
import { dockCardAnim, sheetAnim, scrimAnim } from '../../lib/ariaMotion';
import {
  AI_MODELS,
  PROVIDER_NAME,
  bulletWriters,
  costForModel,
  modelLabel,
  subscribeModelConfig,
  getModelConfigVersion,
} from '../../lib/models';
import { BULLET_MAX, BULLET_MIN } from '../../lib/bulletPrefs';
import { useAccountWallet } from '../../hooks/useAccountWallet';

const hasToken = () => {
  try {
    return Boolean(localStorage.getItem('token'));
  } catch {
    return false;
  }
};

// THE BULLETS DRAWER (GENIUS, Dec 2026, mockup 05): when ARIA has enough to write a role's
// bullets she brings this up from the bottom instead of a card in the chat. Who writes them
// (ChatGPT or Claude, priced per bullet), how many for a job and for a project, and "Use
// this every time" so she stops asking. One primary button that says what it will spend.
//
// `mode="settings"` is the same drawer opened from "Change" on a bullets card: it saves the
// choice for next time and writes nothing, so it can never spend credits by surprise.
//
// `docked`: in a typed chat it is not a drawer at all. It takes the chat box's place at the
// bottom of the chat (into `dockNode`, the slot the chat box lives in), the same panel with
// no scrim over the conversation. Only on a call does it come up as a drawer (GENIUS, Dec 21
// 2026: "on chatting with aria, it should be on the chat box, not a drawer it is when we
// are on a call with aria that it comes out as a drawer").
const BulletDrawer = ({
  open,
  mode = 'write',
  kind = 'job', // 'job' | 'project': which count the button writes now
  modelId,
  prefs,
  busy = false,
  notice = null,
  onClose,
  onConfirm,
  docked = false,
  dockNode = null,
}) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  useSyncExternalStore(subscribeModelConfig, getModelConfigVersion, getModelConfigVersion);
  const writeRef = useRef(null);
  // The balance is looked up only while the drawer is open, so a coach that never opens it
  // costs no request.
  const { displayCredits: balance } = useAccountWallet(open && hasToken());

  // Before /auth/config arrives, or if an admin hid both writers: offer whatever is live,
  // so ARIA is never stuck with nothing to write with.
  const listed = bulletWriters();
  const writers = listed.length ? listed : AI_MODELS.models;

  const [writer, setWriter] = useState(modelId);
  const [job, setJob] = useState(prefs?.job ?? 6);
  const [project, setProject] = useState(prefs?.project ?? 4);
  const [always, setAlways] = useState(!!prefs?.always);

  // Each opening starts from what is saved, not from whatever was left half-changed.
  useEffect(() => {
    if (!open) return;
    setWriter(writers.some((w) => w.id === modelId) ? modelId : writers[0]?.id || modelId);
    setJob(prefs?.job ?? 6);
    setProject(prefs?.project ?? 4);
    setAlways(!!prefs?.always);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    writeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const per = costForModel('GENERATE_BULLET', writer);
  const n = kind === 'project' ? project : job;
  const total = n * per;

  const writerName = (m) =>
    m.tier === 'flagship' ? PROVIDER_NAME[m.provider] || modelLabel(m.id) : t('bulletDrawer.basic');

  // A plain function, not a component: a component declared in render remounts on every
  // press and drops the keyboard focus off the button that was just pressed.
  const stepper = (label, value, onChange) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-[16px] text-slate-900 dark:text-slate-100 sm:text-[15px]">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={t('bulletDrawer.fewer', { what: label })}
          disabled={busy || value <= BULLET_MIN}
          onClick={() => onChange(Math.max(BULLET_MIN, value - 1))}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition-colors hover:border-slate-400 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <span
          aria-live="polite"
          className="w-5 text-center text-[17px] font-semibold tabular-nums text-slate-900 dark:text-white"
        >
          {value}
        </span>
        <button
          type="button"
          aria-label={t('bulletDrawer.more', { what: label })}
          disabled={busy || value >= BULLET_MAX}
          onClick={() => onChange(Math.min(BULLET_MAX, value + 1))}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition-colors hover:border-slate-400 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  const confirm = () => onConfirm?.({ modelId: writer, count: n, prefs: { job, project, always } });

  // What the drawer and the docked card both hold.
  const panel = (
    <>
      <div className="px-5 pt-5 sm:px-6">
        <div className="flex items-baseline justify-between gap-3">
          <h3
            id="bullet-drawer-title"
            className="ar-sheet-title text-[22px] font-semibold leading-tight text-slate-900 dark:text-white"
          >
            {t(mode === 'settings' ? 'bulletDrawer.titleSettings' : 'bulletDrawer.title')}
          </h3>
          {typeof balance === 'number' && (
            <span className="shrink-0 text-[14px] tabular-nums text-slate-400 dark:text-slate-500">
              {t('bulletDrawer.balance', { n: balance })}
            </span>
          )}
        </div>

        {notice && <div className="mt-4">{notice}</div>}

        <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          {t('bulletDrawer.whoWrites')}
        </p>
        <div role="radiogroup" aria-label={t('bulletDrawer.whoWrites')} className="mt-1">
          {writers.map((m) => {
            const on = writer === m.id;
            const cost = costForModel('GENERATE_BULLET', m.id);
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={busy}
                onClick={() => setWriter(m.id)}
                className="flex w-full items-center gap-3.5 py-3 text-left"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    on
                      ? 'border-slate-900 dark:border-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-slate-900 dark:bg-white" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold text-slate-900 dark:text-white sm:text-[15px]">
                    {writerName(m)}
                  </span>
                  <span className="block text-[13px] text-slate-500 dark:text-slate-400">
                    {modelLabel(m.id)}
                  </span>
                </span>
                <span className="shrink-0 text-[14px] text-slate-500 dark:text-slate-400">
                  {t(cost === 1 ? 'bulletDrawer.perBulletOne' : 'bulletDrawer.perBullet', {
                    n: cost,
                  })}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            {t('bulletDrawer.howMany')}
          </p>
          {stepper(t('bulletDrawer.perJob'), job, setJob)}
          {stepper(t('bulletDrawer.perProject'), project, setProject)}
        </div>

        <div className="mt-2 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
          <button
            type="button"
            role="checkbox"
            aria-checked={always}
            disabled={busy}
            onClick={() => setAlways((v) => !v)}
            className="flex w-full items-start gap-3.5 text-left"
          >
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
                always
                  ? 'border-slate-900 bg-slate-900 dark:border-white dark:bg-white'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              {always && (
                <Check className="h-3.5 w-3.5 text-white dark:text-slate-900" strokeWidth={3} />
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-[16px] font-semibold text-slate-900 dark:text-white sm:text-[15px]">
                {t('bulletDrawer.always')}
              </span>
              <span className="mt-0.5 block text-[13px] leading-snug text-slate-500 dark:text-slate-400">
                {t('bulletDrawer.alwaysHint')}
              </span>
            </span>
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2 px-5 sm:px-6">
        <button
          ref={writeRef}
          type="button"
          disabled={busy}
          onClick={confirm}
          className="btn-primary h-12 w-full rounded-full py-0 text-[16px] disabled:opacity-60"
        >
          {mode === 'settings' ? t('bulletDrawer.save') : t('bulletDrawer.write', { n, cr: total })}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="h-10 w-full rounded-full text-[15px] font-semibold text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
        >
          {t('bulletDrawer.notNow')}
        </button>
      </div>
    </>
  );

  // In a typed chat: the chat box's place, with no scrim over the conversation.
  if (docked) {
    const card = (
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="bullet-dock" {...dockCardAnim(reduce)}>
            <div className="relative shrink-0 pb-[env(safe-area-inset-bottom)]">
              <section
                data-bullet-drawer=""
                data-docked=""
                aria-labelledby="bullet-drawer-title"
                className="mx-auto max-h-[70dvh] w-full max-w-4xl overflow-y-auto scrollbar-none rounded-[24px] border border-slate-200 bg-white pb-4 shadow-md shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-800 dark:shadow-black/30"
              >
                {panel}
              </section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
    return dockNode ? createPortal(card, dockNode) : card;
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="bullet-drawer"
          {...scrimAnim}
          className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onClose?.();
          }}
        >
          <motion.div
            {...sheetAnim(reduce)}
            data-bullet-drawer=""
            role="dialog"
            aria-modal="true"
            aria-labelledby="bullet-drawer-title"
            className="ar-sheet max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto scrollbar-none rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl dark:bg-slate-900 sm:rounded-3xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />
            {panel}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default BulletDrawer;
