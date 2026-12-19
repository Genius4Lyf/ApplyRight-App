import React from 'react';
import DrawerMenuIcon from './DrawerMenuIcon';
import { useTranslation } from 'react-i18next';

// One affordance, four headers. The workspace sidebar is drawn OVER the page rather than
// built into it, so nothing on screen hints that a list exists — this button is the only
// thing that does, and it has to look and sit the same everywhere or it stops reading as
// the same control.
//
// It uses the same glyph as Aria Studio's own rail toggle, for the same reason.
//
// It only ever OPENS. Where the sidebar is an inline column the host does not render this
// at all — the list is already on screen and stays there.
const SidebarToggle = ({ onClick, className = '' }) => {
  const { t } = useTranslation();
  const label = t('workspace.openSidebar');
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      // The same round, floating button as Aria Studio's menu (GENIUS, Dec 2026), so every
      // page opens its drawer from one shape.
      className={`flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-[0_2px_10px_rgba(15,23,42,0.08)] transition-colors hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:shadow-black/30 dark:hover:text-white dark:focus-visible:ring-slate-100 ${className}`}
    >
      <DrawerMenuIcon className="h-5 w-5 sm:h-4 sm:w-4" />
    </button>
  );
};

export default SidebarToggle;
