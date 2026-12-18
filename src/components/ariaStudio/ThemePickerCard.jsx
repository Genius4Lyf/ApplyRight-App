import React, { useEffect, useRef } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import PalettePicker from '../PalettePicker';

// THE THEME PICKER THAT FLOATS OVER THE CHAT. Opened from the sidebar's Theme row (just
// under New CV). It sits over the conversation rather than in a menu so the person sees
// the whole screen change the moment they tap a colour, and can try another before
// closing it. Picking never closes it; Done, the X, a tap outside or Escape do.
const ThemePickerCard = ({ onClose }) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const cardRef = useRef(null);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!cardRef.current?.contains(event.target)) onClose();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    cardRef.current?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-50 flex justify-center px-3">
      <motion.div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label={t('ariaStudio.themePicker.title')}
        tabIndex={-1}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="pointer-events-auto w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.35)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {t('ariaStudio.themePicker.title')}
            </p>
            <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
              {t('ariaStudio.themePicker.hint')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('ariaStudio.themePicker.close')}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <PalettePicker variant="cards" columns={4} />
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-primary rounded-full px-5 py-2 text-sm"
          >
            {t('ariaStudio.themePicker.done')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default ThemePickerCard;
