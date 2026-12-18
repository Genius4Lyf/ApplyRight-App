import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, useReducedMotion } from 'framer-motion';
import { MessageCircle, FilePen, Heart, LayoutTemplate } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// THE PHONE'S PAGE SWITCHER — a floating pill at the bottom of Aria Studio.
//
// On a phone there is no room for the working panels beside the chat, so they used to
// open as a full-width sheet from header buttons. Edit was one of four small icons in the
// top-right capsule, and the only sign it had something new was a dot on that icon. Here
// the panels become PAGES of the same screen, one tap apart, the way the chat app this
// was modelled on puts Chat / Tasks / Make along the bottom:
//
//   Chat    the conversation (always there)
//   Edit    the live preview, where every line is editable
//   Health  CV health, the section verdicts
//   Studio  leaves for the CV Studio (real pages, templates); an action, not a page
//
// The chat stays MOUNTED while another page is showing (the page hides it rather than
// unmounting it), so an answer that is streaming in, or a half-typed message, survives a
// trip to Edit and back.
//
// The bar hides while the message box has focus: with the keyboard up, the bar would sit
// between the box and the keys and push the conversation off the screen. That decision is
// the page's (it owns the focus listener); this component only animates in and out.
const TABS = [
  { id: 'chat', Icon: MessageCircle, labelKey: 'ariaStudio.bottomNav.chat' },
  { id: 'preview', Icon: FilePen, labelKey: 'ariaStudio.bottomNav.edit' },
  { id: 'insights', Icon: Heart, labelKey: 'ariaStudio.bottomNav.health' },
];

const StudioBottomNav = ({ tab, onSelect, editorReady = false, onOpenStudio }) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();

  const item = (active) =>
    `flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-white/40 ${
      active
        ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
    }`;

  return (
    <motion.nav
      aria-label={t('ariaStudio.bottomNav.label')}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="shrink-0 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1"
    >
      <div className="mx-auto flex max-w-md items-center gap-1 rounded-full border border-slate-200/80 bg-white p-1 shadow-[0_2px_10px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-black/30">
        {/* Icon is used as <Icon />; this eslint config lacks jsx-uses-vars. */}
        {/* eslint-disable-next-line no-unused-vars */}
        {TABS.map(({ id, Icon, labelKey }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              className={item(active)}
            >
              <span className="relative inline-flex">
                <Icon
                  className={`h-5 w-5 ${
                    id === 'insights'
                      ? 'text-rose-500 dark:text-rose-400'
                      : id === 'preview'
                        ? 'text-[#9A6608] dark:text-[#DFA83C]'
                        : ''
                  }`}
                  fill={active && id === 'chat' ? 'currentColor' : 'none'}
                />
                {/* Same meaning as the dot on the header's Edit pill: the editor is
                    ready. Kept on the icon so it reads at a glance from the chat page. */}
                {id === 'preview' && editorReady && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                  />
                )}
              </span>
              {t(labelKey)}
            </button>
          );
        })}
        {onOpenStudio && (
          <button
            type="button"
            onClick={onOpenStudio}
            aria-label={t('ariaStudio.bottomNav.studioAria')}
            className={item(false)}
          >
            <LayoutTemplate className="h-5 w-5" />
            {t('ariaStudio.bottomNav.studio')}
          </button>
        )}
      </div>
    </motion.nav>
  );
};

export default StudioBottomNav;
