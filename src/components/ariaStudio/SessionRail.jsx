import React, { useEffect, useRef, useState } from 'react';
import { formatRelative } from '../../lib/relativeDate';
import {
  Plus,
  Trash2,
  Pencil,
  Copy,
  MoreHorizontal,
  Palette,
  BriefcaseBusiness,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { bandOf } from '../../lib/applicationInsights';
import { BAND_TEXT, TAG_TONE } from '../../lib/noteStyles';
import { STUDIO_TAILORING_ENABLED } from '../../lib/studioFeatures';
import { CREDIT_COSTS } from '../../lib/credits';
import AriaOrbit from '../cv/AriaOrbit';
import useOrbitSize from '../../hooks/useOrbitSize';
import StudioSidebarNav, { SidebarWallet } from './StudioSidebarNav';
import StudioSidebarProfile from './StudioSidebarProfile';
import RailFilter from '../workspace/RailFilter';

// The Studio sidebar, top to bottom: the ARIA mark, new-session actions, destinations +
// wallet, the scrolling session list, and the pinned profile row. Recents is the ONLY
// region that scrolls; everything else stays put.
//
// Recents holds TWO kinds of row — CV sessions and job analyses — because to the person
// looking at it they are two kinds of the same thing: work they did here, most recent
// first. They are told apart by their tag, not by being filed separately.
//
// Renaming a session lives HERE (per Recents row) now — the chat's own top bar dropped
// its editable title in favour of the model picker, so this is the only place a CV's
// name can be changed.
//
// Presentational only: it takes rows and callbacks (plus the stateful nav/profile
// sub-components), so the same component serves both the inline rail (≥820px) and the
// mobile drawer without a second implementation.
// The tag's SHAPE, shared by both kinds; only the colour differs (TAG_TONE). Type alone —
// no fill, no padding, no radius. See TAG_TONE for why.
const TAG = 'shrink-0 text-[12px] sm:text-[10.5px] font-medium';

// A start-something row, the way a calm sidebar draws one: a soft round glyph, then the
// word. Shared by New CV and (when enabled) New tailoring.
const ACTION_ROW =
  'w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[16px] sm:text-[13.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/[0.04] dark:hover:bg-slate-800/60 transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100';
const ACTION_ICON =
  'flex h-7 w-7 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full bg-black/[0.09] text-slate-700 dark:bg-slate-700 dark:text-slate-200';

const SessionRail = ({
  sessions = [],
  loading,
  activeId,
  onSelect,
  onRename,
  onDelete,
  onDuplicate,
  duplicatingId,
  onNewTailoring,
  onNewCv,
  onOpenThemes,
  onOpenJobs,
  onOpenGuide,
  onBeforeCreditStore,
}) => {
  const { t } = useTranslation();
  const orbitSize = useOrbitSize(44);
  // Which row is mid-rename, and its draft text.
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openActionId, setOpenActionId] = useState(null);
  const renameInputRef = useRef(null);
  const actionMenuRef = useRef(null);
  const actionTriggerRefs = useRef(new Map());
  // Which kinds of work Recents is showing.
  //
  // NOT persisted, deliberately: this rail is the only place a session can be found
  // again, so a filter that survived a reload would hide work behind a choice nobody
  // remembers making.
  const [filter, setFilter] = useState('all');

  const filterOptions = [
    { key: 'all', label: t('ariaStudio.sessionRail.filters.all') },
    { key: 'cv', label: t('ariaStudio.sessionRail.filters.cvs') },
    { key: 'application', label: t('ariaStudio.sessionRail.filters.applications') },
  ];

  // 'cv' is everything that ISN'T an analysis rather than an allow-list of CV kinds, so a
  // future session kind lands with the CVs instead of falling out of both slices.
  const matchesFilter = (s) =>
    filter === 'all' ||
    (filter === 'application' ? s.kind === 'application' : s.kind !== 'application');

  const visible = sessions.filter(matchesFilter);

  // Creating or opening a session while a narrower filter is on would make it vanish at
  // the moment it appeared. The list follows what you just did, not what you last picked.
  useEffect(() => {
    if (filter === 'all' || !activeId) return;
    const active = sessions.find((s) => s._id === activeId);
    if (active && !matchesFilter(active)) setFilter('all');
    // matchesFilter is derived from `filter`, which is already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, sessions, filter]);

  useEffect(() => {
    if (renamingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingId]);

  useEffect(() => {
    if (!openActionId) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!actionMenuRef.current?.contains(event.target)) setOpenActionId(null);
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setOpenActionId(null);
      actionTriggerRefs.current.get(openActionId)?.focus();
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openActionId]);

  const beginRename = (session, heading) => {
    setOpenActionId(null);
    setRenameDraft(heading);
    setRenamingId(session._id);
  };
  const commitRename = (session) => {
    const id = renamingId;
    setRenamingId(null);
    if (id !== session._id) return;
    onRename?.(session, renameDraft);
  };

  return (
    <div className="ar-page h-full min-h-0 flex flex-col">
      {/* ARIA mark + wordmark — the rail's only branding. Plain sans, sentence weight:
        the calm a sidebar gets from type that doesn't shout. */}
      <div className="shrink-0 flex items-center gap-2.5 px-4 pt-4 pb-2">
        <AriaOrbit size={20} className="shrink-0" />
        <span className="text-[18px] sm:text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          {t('ariaStudio.desk.title')}
        </span>
      </div>

      {/* The one way to start something: a quiet row, not a filled button. The old CV
        builder and "Check a job" were taken out of here on 2026-12-18 — a new CV is
        built with Aria, full stop. */}
      <div className="shrink-0 px-2 pt-1 pb-1 space-y-0.5">
        {STUDIO_TAILORING_ENABLED && (
          <button type="button" onClick={onNewTailoring} className={ACTION_ROW}>
            <span className={ACTION_ICON}>
              <Plus className="h-4 w-4" />
            </span>
            {t('ariaStudio.sessionRail.newTailoring')}
          </button>
        )}
        <button
          type="button"
          onClick={onNewCv}
          aria-label={t('workspace.newCv.aria')}
          className={ACTION_ROW}
        >
          <span className={ACTION_ICON}>
            <Plus className="h-4 w-4" />
          </span>
          {t('workspace.newCv.label')}
        </button>
        {/* Theme sits right under New CV (GENIUS, 2026-12-18): it opens a picker that
          floats over the chat, so the whole screen changes as a colour is tapped. */}
        {onOpenThemes && (
          <button type="button" onClick={onOpenThemes} className={ACTION_ROW}>
            <span className={ACTION_ICON}>
              <Palette className="h-4 w-4" />
            </span>
            {t('ariaStudio.sessionRail.theme')}
          </button>
        )}
        {/* Jobs for you (voice plan stage 5): the same list as the phone's Jobs tab. */}
        {onOpenJobs && (
          <button type="button" onClick={onOpenJobs} className={ACTION_ROW}>
            <span className={ACTION_ICON}>
              <BriefcaseBusiness className="h-4 w-4" />
            </span>
            {t('ariaStudio.sessionRail.jobs')}
          </button>
        )}
      </div>

      <StudioSidebarNav
        onBeforeNavigate={onBeforeCreditStore}
        surface="studio"
        showWallet={false}
      />

      {/* The list heading: a plain word, and the filter as a glyph at its end. */}
      <div className="shrink-0 flex items-center justify-between gap-2 pl-4 pr-2 pt-3 pb-2">
        <span className="text-[22px] sm:text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {t('ariaStudio.sessionRail.recents')}
        </span>
        {sessions.length > 0 && (
          <RailFilter
            variant="icon"
            value={filter}
            onChange={setFilter}
            options={filterOptions}
            ariaLabel={t('ariaStudio.sessionRail.filterAria')}
          />
        )}
      </div>

      {/* Recents — the ONLY scrolling region. `chat-scroll` contains overscroll so
        exhausting this list can't chain-scroll the page behind it. */}
      <div
        className={`flex-1 min-h-0 chat-scroll pb-3 ${
          loading || visible.length === 0 ? 'flex items-center justify-center' : ''
        }`}
      >
        {loading && (
          <div role="status" aria-label={t('ariaStudio.sessionRail.loading')}>
            <span className="aria-orbit-slow inline-block">
              <AriaOrbit size={orbitSize} working />
            </span>
          </div>
        )}

        {/* First run — an invitation, not an empty box. */}
        {!loading && sessions.length === 0 && (
          <div className="flex flex-col items-center px-4 text-center">
            <span className="aria-orbit-slow inline-block">
              <AriaOrbit size={orbitSize} working />
            </span>
            <p className="mt-3 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('ariaStudio.sessionRail.noSessionsYet')}
            </p>
          </div>
        )}

        {/* Empty because of the FILTER, not because there's nothing here. Saying which
          slice is empty beats showing the first-run invitation to someone who plainly
          isn't on their first run. */}
        {!loading && sessions.length > 0 && visible.length === 0 && (
          <p className="px-4 text-center text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {filter === 'application'
              ? t('ariaStudio.sessionRail.noApplicationsYet')
              : t('ariaStudio.sessionRail.noCvsYet')}
          </p>
        )}

        {visible.length > 0 && (
          <ul className="px-2 space-y-0.5">
            {visible.map((s) => {
              const active = s._id === activeId;
              const isBuild = s.kind === 'build';
              const isApplication = s.kind === 'application';
              const band = bandOf(s.fitScore);
              const when = s.updatedAt ? formatRelative(new Date(s.updatedAt)) : '';
              const heading =
                s.jobTitle || s.title || t('ariaStudio.deleteSession.untitledSession');
              const meta = [
                s.company,
                s.sourceTitle && t('ariaStudio.sessionRail.fromSource', { source: s.sourceTitle }),
                when,
              ]
                .filter(Boolean)
                .join(' · ');

              const isRenaming = renamingId === s._id;
              const canRename = isBuild && !!onRename;
              // Duplicate is offered on any CV session but never on an analysis, which is
              // an Application rather than a DraftCV and has nothing to fork. `canDuplicate`
              // is the SERVER's verdict on whether the CV is finished (see
              // studio.controller.sessions) — the row itself cannot work that out, because
              // completeness is a question about the CV body and this list never carries it.
              const showDuplicate = !isApplication && !!onDuplicate;
              const duplicateReady = s.canDuplicate !== false;
              const duplicating = duplicatingId === s._id;

              return (
                <li key={s._id} className="group relative">
                  {isRenaming ? (
                    <div className="rounded-xl bg-black/[0.07] px-3 py-2.5 dark:bg-slate-800">
                      <input
                        ref={renameInputRef}
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => commitRename(s)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setRenamingId(null);
                          }
                        }}
                        aria-label={t('ariaStudio.desk.cvName')}
                        className="w-full text-[16px] sm:text-[13.5px] text-slate-900 dark:text-slate-50 leading-tight bg-transparent border-0 outline-none p-0"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelect?.(s)}
                      aria-current={active ? 'true' : undefined}
                      className={`w-full text-left rounded-xl pl-3 pr-10 py-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100 ${
                        active
                          ? 'bg-black/[0.07] dark:bg-slate-800'
                          : 'hover:bg-black/[0.04] dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {/* gap-1.5, not 2: the tag, the dash and the score read as one
                        phrase — "Analysis – 63" — and 8px between each turns a phrase
                        into three separate marks. */}
                      <span className="flex items-baseline gap-1.5">
                        <span
                          className={`min-w-0 flex-1 truncate text-[16px] sm:text-[13.5px] ${
                            active
                              ? 'font-medium text-slate-900 dark:text-slate-50'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {heading}
                        </span>

                        {/* Every row is a CV unless tagged otherwise, so only an analysis carries a tag,
                        with its fit score beside it. */}
                        {isApplication && (
                          <span className={`${TAG} ${TAG_TONE.analysis}`}>
                            {t('ariaStudio.sessionRail.applicationTag')}
                          </span>
                        )}
                        {!isBuild && s.fitScore != null && (
                          <>
                            {/* Separator, not decoration — and aria-hidden, so a screen
                                reader hears "Analysis 63" as one phrase rather than
                                spelling out a dash between them. Only when there IS a tag
                                in front of it to separate from. */}
                            {isApplication && (
                              <span
                                aria-hidden="true"
                                className="shrink-0 text-slate-300 dark:text-slate-600"
                              >
                                –
                              </span>
                            )}
                            <span
                              className={`shrink-0 text-[12px] sm:text-[10.5px] font-semibold tabular-nums ${BAND_TEXT[band]}`}
                            >
                              {s.fitScore}
                            </span>
                          </>
                        )}
                      </span>
                      {meta && (
                        <span className="mt-0.5 block truncate text-[13px] sm:text-[11.5px] text-slate-500 dark:text-slate-400">
                          {meta}
                        </span>
                      )}
                    </button>
                  )}

                  {/* Secondary row actions live behind one predictable overflow control so
                  the list stays quiet and the actions remain available on touch. */}
                  {!isRenaming && (canRename || showDuplicate || onDelete) && (
                    <div
                      ref={openActionId === s._id ? actionMenuRef : undefined}
                      className="absolute right-1 top-2 z-20"
                    >
                      <button
                        ref={(node) => {
                          if (node) actionTriggerRefs.current.set(s._id, node);
                          else actionTriggerRefs.current.delete(s._id);
                        }}
                        type="button"
                        onClick={() =>
                          setOpenActionId((current) => (current === s._id ? null : s._id))
                        }
                        aria-label={t('ariaStudio.sessionRail.actionsFor', { heading })}
                        aria-haspopup="menu"
                        aria-expanded={openActionId === s._id}
                        title={t('ariaStudio.sessionRail.actions')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>

                      {openActionId === s._id && (
                        <div
                          role="menu"
                          className="absolute right-0 top-9 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30"
                        >
                          {canRename && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => beginRename(s, heading)}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none dark:text-slate-200 dark:hover:bg-slate-800 dark:focus:bg-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              {t('ariaStudio.sessionRail.rename')}
                            </button>
                          )}
                          {showDuplicate && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={!duplicateReady || duplicating}
                              aria-disabled={!duplicateReady || duplicating}
                              onClick={() => {
                                if (!duplicateReady || duplicating) return;
                                setOpenActionId(null);
                                onDuplicate(s);
                              }}
                              className={`flex w-full items-start gap-2.5 px-3 py-2 text-left text-[13px] font-medium ${
                                duplicateReady
                                  ? 'text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none dark:text-slate-200 dark:hover:bg-slate-800 dark:focus:bg-slate-800'
                                  : // Shown rather than hidden, and it says WHY. A missing item
                                    // teaches nothing; this answers "why can't I copy this one?"
                                    // at the moment the question gets asked.
                                    'cursor-not-allowed text-slate-400 dark:text-slate-500'
                              } disabled:opacity-100`}
                            >
                              <Copy
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${duplicateReady ? '' : 'opacity-40'}`}
                              />
                              <span className="min-w-0">
                                <span className="flex items-center gap-1.5">
                                  {duplicating
                                    ? t('ariaStudio.sessionRail.duplicating')
                                    : t('ariaStudio.sessionRail.duplicate')}
                                  {/* Only when it actually costs something. Duplicating is
                                      free now, and a "0 cr" badge is worse than no badge:
                                      it puts the idea of a price in front of someone who
                                      is not being charged one. The chip stays wired to the
                                      configured cost so it reappears by itself if the
                                      price is ever turned back on from the admin panel. */}
                                  {duplicateReady &&
                                    !duplicating &&
                                    CREDIT_COSTS.DUPLICATE_CV > 0 && (
                                      <span className="shrink-0 rounded border border-slate-200 px-1 py-px font-mono text-[9px] uppercase tracking-[0.08em] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                        {t('cvBuilder.common.creditChip', {
                                          n: CREDIT_COSTS.DUPLICATE_CV,
                                        })}
                                      </span>
                                    )}
                                </span>
                                {!duplicateReady && (
                                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-400 dark:text-slate-500">
                                    {t('ariaStudio.sessionRail.duplicateLocked')}
                                  </span>
                                )}
                              </span>
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenActionId(null);
                                onDelete(s);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50 focus:bg-rose-50 focus:outline-none dark:text-rose-400 dark:hover:bg-rose-500/10 dark:focus:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {t('common.delete')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* A hairline, not a box: it keeps the last CV in the list from running into the
        wallet as it scrolls under it. */}
      <SidebarWallet
        surface="studio"
        onBeforeNavigate={onBeforeCreditStore}
        className="shrink-0 mx-4 border-t border-black/[0.08] pt-3 pb-2 dark:border-slate-800"
      />
      <StudioSidebarProfile onOpenGuide={onOpenGuide} onBeforeNavigate={onBeforeCreditStore} />
    </div>
  );
};

export default SessionRail;
