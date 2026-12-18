import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, Plus, LayoutTemplate } from 'lucide-react';
import AriaOrbit from '../cv/AriaOrbit';
import { useTranslation } from 'react-i18next';
import { useAccountWallet } from '../../hooks/useAccountWallet';
import { homePathFor } from '../../lib/home';

// A sidebar's destination rows + wallet block — every place in the app you might go from
// wherever you are. Shared by Aria Studio's rail and the workspace sidebar, so the way
// OUT is the same set of doors in the same order on every surface.
//
// ONE RULE decides which rows appear: a workspace's row is hidden when you are already
// standing in that workspace. A row that reloads the page you are on reads as broken, and
// the list it would take you to is the one already open beside it.
//
// THIS IS THE WHOLE NAV NOW. It used to be three rows, because a dashboard sat behind
// Home holding cards for everywhere else. The dashboard is gone (see lib/home.js), which
// makes this list the only index of the app there is — so the row that was removed on
// the grounds that "the dashboard carries it" is back:
//
//   CV Studio — otherwise reachable from NOTHING. Its own address is /resume/:id, a
//               document rather than a place, so /cv-studio had exactly one inbound
//               link in the app and it was on the page being deleted.
//
// There is NO "My CVs" row, anywhere. It pointed at /cv-builder — the older of two CV
// homes — and it was already hidden on every surface whose panel lists CVs (the builder,
// CV Studio, Aria Studio). What was left of it was a row on the account pages and on
// interview prep, which is where it was retired: Aria Studio is where CVs are made now.
// Its cost is real and accepted: the builder's in-progress drafts are listed only inside
// the builder, so they are reachable by an old /my-cvs link or /cv-builder directly.
//
// For a job seeker there is no separate Home row: home IS Aria Studio, and two rows to
// one address is the thing the rule above exists to prevent. Agents keep Home, because
// theirs is a different workspace and they are held out of the Studio entirely.
//
// Dark mode moved into the profile drop-up. It is a setting, and these are destinations;
// sitting among them it read as a fourth place to go. Account-management links (view profile, manage account, credits & billing)
// live in StudioSidebarProfile's drop-up popover instead, alongside sign-out and
// language — everything you'd go looking for by clicking your own name at the bottom,
// rather than mixed in with the primary destinations up here. Reuses the SAME
// useAccountWallet hook the navbar uses so there is only ever one wallet fetch/
// localStorage-writer active on a page, and the shared homePathFor (lib/home.js) the
// navbar also uses, rather than re-deriving it.
// `surface` says which room this rail is standing in: 'studio' shows Aria call minutes,
// anything else shows interview minutes. Defaulted rather than required so no existing
// mount changes behaviour by accident.
// `hideCvStudio`: Aria Studio on a phone, where the bottom nav's Studio tab is the way
// into the CV Studio. Two doors to one room, one of them in a drawer, is the clutter.
// `showWallet`: Aria Studio's sidebar renders the wallet itself, low in the panel above
// the profile row (see SidebarWallet below), so its nav is destinations only.
const StudioSidebarNav = ({
  onBeforeNavigate,
  surface = 'prep',
  hideCvStudio = false,
  showWallet = true,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const isAuthenticated = !!localStorage.getItem('token');
  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('user') || '{}');
  } catch (e) {
    console.error('Failed to parse user from local storage', e);
  }
  const isAgent = user?.role === 'agent';
  const homePath = homePathFor(user);

  // MINUTES ONLY WHERE THEY CAN BE SPENT.
  //
  // This component is mounted twice — by SessionRail in Aria Studio and by
  // WorkspaceSidebar for Interview Prep. Aria call minutes are spent in the Studio, so
  // the Studio rail shows that balance. Interview Prep used to show live-interview
  // minutes, but the live voice interview was removed on 2026-12-17, so outside the
  // Studio the rail shows credits alone.

  const at = (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`);
  const inAriaStudio = at('/aria-studio');
  // Two addresses, one workspace: /cv-studio is the list frame, /resume/:id is the studio
  // itself. Standing in either one, a row pointing at the other reads as a door back into
  // the room you are in.
  const inCvStudio = at('/cv-studio') || at('/resume');

  const rowClass =
    'w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[16px] sm:text-[13.5px] text-slate-700 dark:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors text-left';

  if (!isAuthenticated) return null;

  const hasRows = isAgent || (!isAgent && !inAriaStudio) || (!inCvStudio && !hideCvStudio);
  if (!hasRows && !showWallet) return null;

  return (
    <div className="shrink-0 px-2 pb-3 space-y-3">
      {hasRows && (
        <nav>
          {/* Agents only. A seeker's home is Aria Studio, which has its own row below —
              and the rule says one workspace, one row. */}
          {isAgent && (
            <button type="button" onClick={() => navigate(homePath)} className={rowClass}>
              <Home className="w-[18px] h-[18px] sm:w-4 sm:h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              {t('nav.mobile.home')}
            </button>
          )}
          {/* Agents are held out of the Studio entirely. */}
          {!isAgent && !inAriaStudio && (
            <button type="button" onClick={() => navigate('/aria-studio')} className={rowClass}>
              <AriaOrbit size={16} className="shrink-0" />
              {t('nav.ariaStudio')}
            </button>
          )}
          {!inCvStudio && !hideCvStudio && (
            <button type="button" onClick={() => navigate('/cv-studio')} className={rowClass}>
              <LayoutTemplate className="w-[18px] h-[18px] sm:w-4 sm:h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              {t('workspace.cvStudio.title')}
            </button>
          )}
        </nav>
      )}

      {showWallet && <SidebarWallet surface={surface} onBeforeNavigate={onBeforeNavigate} />}
    </div>
  );
};

// The wallet, as quiet text rather than a card: what you have, and one way to get more.
// No coloured figures and no filled pill — in a sidebar this is reference, not a call to
// action, and it sat louder than the CVs it shares the panel with.
export const SidebarWallet = ({ surface = 'prep', onBeforeNavigate, className = 'px-2.5' }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = !!localStorage.getItem('token');
  const { displayCredits, ariaMinutesLeft } = useAccountWallet(isAuthenticated);
  const isStudioSurface = surface === 'studio';
  const minutes = ariaMinutesLeft ?? 0;

  const openCredits = async () => {
    try {
      await onBeforeNavigate?.();
    } catch {
      // Checkout navigation remains available if a best-effort chat flush fails.
    }
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    try {
      localStorage.setItem('arPostCheckout', returnTo);
      localStorage.setItem('arCheckoutIntent', 'credits');
    } catch {
      /* Router state still carries the return destination for this visit. */
    }
    navigate('/credits', { state: { returnTo } });
  };

  if (!isAuthenticated) return null;

  const line = 'flex items-center justify-between text-[15px] sm:text-[12.5px]';

  return (
    <div className={`space-y-1 ${className}`}>
      <div className={line}>
        <span className="text-slate-500 dark:text-slate-400">{t('nav.account.credits')}</span>
        <span className="tabular-nums text-slate-800 dark:text-slate-100">
          {t('nav.account.creditsLeft', { count: displayCredits ?? 0 })}
        </span>
      </div>
      {isStudioSurface && (
        <div className={line}>
          <span className="text-slate-500 dark:text-slate-400">
            {t('nav.account.ariaCallMinutes')}
          </span>
          {/* At zero the slot becomes the way out instead of a dead "0 min": /credits
              sells Aria call packs to anyone. */}
          {minutes > 0 ? (
            <span className="tabular-nums text-slate-800 dark:text-slate-100">
              {t('nav.account.minutesShort', { n: minutes })}
            </span>
          ) : (
            <button
              type="button"
              onClick={openCredits}
              className="text-slate-800 underline underline-offset-2 hover:text-slate-950 dark:text-slate-100"
            >
              {t('nav.account.getMinutes')}
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={openCredits}
        className="group flex w-full items-center justify-between pt-1 text-[15px] sm:text-[12.5px] text-slate-800 transition-colors hover:text-slate-950 dark:text-slate-100 dark:hover:text-white"
      >
        {t('nav.account.topUpCredits')}
        {/* The + sits at the far end in its own circle, the same shape as New CV's, so
            the way to add credits reads as a control rather than a line of text. */}
        <span
          aria-hidden="true"
          className="flex h-7 w-7 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-slate-200/70 text-slate-700 transition-colors group-hover:bg-slate-300/70 dark:bg-slate-800 dark:text-slate-200 dark:group-hover:bg-slate-700"
        >
          <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </span>
      </button>
    </div>
  );
};

export default StudioSidebarNav;
