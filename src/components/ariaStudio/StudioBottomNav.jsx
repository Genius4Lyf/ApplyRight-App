import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, useReducedMotion } from 'framer-motion';
import { MessageCircle, FilePen, LayoutTemplate } from 'lucide-react';
import AriaStarMark from '../AriaStarMark';
import { useTranslation } from 'react-i18next';

// THE PHONE'S PAGE SWITCHER — a floating pill at the bottom of Aria Studio.
//
// On a phone there is no room for the working panels beside the chat, so the pages that
// are worked IN become pages of the same screen, one tap apart, the way the chat app this
// was modelled on puts Chat / Tasks / Make along the bottom:
//
//   Chat    the conversation (always there)
//   Edit    the live preview, where every line is editable
//   Studio  the CV Studio (real pages, templates, download), opened IN PLACE: the app
//           stays where it is and only the page behind the bar changes
//   Jobs    this week's jobs matched to the CV (voice plan stage 5), also in place
//
// CV health is NOT a tab. It is something you glance at, so it stays where it was: the
// heart at the top right of the chat header.
//
// The chat stays MOUNTED while another page is showing (the page hides it rather than
// unmounting it), so an answer that is streaming in, or a half-typed message, survives a
// trip to Edit and back.
//
// The bar hides while the phone's keyboard is up for the message box, and comes back as
// soon as the keyboard goes down. That decision is the page's (see usePhoneKeyboard); this
// component only animates in and out.
const JobsMark = () => <AriaStarMark size={22} className="-my-px" />;

const TABS = [
  { id: 'chat', Icon: MessageCircle, labelKey: 'ariaStudio.bottomNav.chat' },
  { id: 'preview', Icon: FilePen, labelKey: 'ariaStudio.bottomNav.edit' },
  { id: 'studio', Icon: LayoutTemplate, labelKey: 'ariaStudio.bottomNav.studio' },
  // Last, as GENIUS asked (2026-12-19). Open before there is a CV too: the list there
  // says to build one first, which is the honest answer to "where are my jobs?".
  // ARIA finds the jobs, so the tab wears her starfield mark rather than a briefcase.
  { id: 'jobs', Icon: JobsMark, labelKey: 'ariaStudio.bottomNav.jobs' },
];

// `canSwitch` is false before there is a CV: the bar still shows, so the screen looks the
// same from the first visit, but Edit and Studio are greyed out and do nothing yet. Jobs
// stays open.
const StudioBottomNav = ({ tab, onSelect, editorReady = false, canSwitch = true }) => {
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
          const locked = !canSwitch && id !== 'chat' && id !== 'jobs';
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              disabled={locked}
              aria-current={active ? 'page' : undefined}
              className={`${item(active)} ${locked ? 'opacity-40 pointer-events-none' : ''}`}
            >
              <span className="relative inline-flex">
                <Icon
                  className={`h-5 w-5 ${
                    id === 'preview' ? 'text-[#9A6608] dark:text-[#DFA83C]' : ''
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
      </div>
    </motion.nav>
  );
};

export default StudioBottomNav;
