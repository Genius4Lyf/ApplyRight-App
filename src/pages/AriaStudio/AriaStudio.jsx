import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { trashFlash } from '../../lib/trashFlash';
import { useTranslation } from 'react-i18next';
// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Briefcase, Heart } from 'lucide-react';
import DrawerMenuIcon from '../../components/workspace/DrawerMenuIcon';
import { AriaStudioProvider, useAriaStudio } from '../../context/AriaStudioContext';
import { useStudioLayout, studioMainAttrs } from '../../hooks/useStudioLayout';
import {
  buildProgress,
  editorUnlocked,
  editorJustUnlocked,
  finishableNow,
} from '../../lib/studioFlow';
import { useAriaModel } from '../../hooks/useAriaModel';
import { useJobCoverage } from '../../hooks/useJobCoverage';
import useBodyScrollLock from '../../hooks/useBodyScrollLock';
import { bandOf } from '../../lib/applicationInsights';
import { pressable } from '../../lib/ariaMotion';
import { BAND_TEXT } from '../../lib/noteStyles';
import { STUDIO_TAILORING_ENABLED } from '../../lib/studioFeatures';
import CVService from '../../services/cv.service';
import StudioChat from '../../components/ariaStudio/StudioChat';
import EditPillFace from '../../components/ariaStudio/EditPillFace';
import NewCvPill from '../../components/ariaStudio/NewCvPill';
import ResumeSessionModal from '../../components/ariaStudio/ResumeSessionModal';
import StudioArtifactPanel from '../../components/ariaStudio/StudioArtifactPanel';
import JobTargetPanel from '../../components/ariaStudio/JobTargetPanel';
import StudioLivePreview from '../../components/ariaStudio/StudioLivePreview';
import SessionRail from '../../components/ariaStudio/SessionRail';
import StudioOverlay, { LEFT_DRAWER_WIDTH } from '../../components/ariaStudio/StudioOverlay';
import DeleteSessionModal from '../../components/ariaStudio/DeleteSessionModal';
import StudioWelcomeGuide from '../../components/ariaStudio/StudioWelcomeGuide';
import EditModeUnlockedGuide from '../../components/ariaStudio/EditModeUnlockedGuide';
import TargetJobStrip from '../../components/ariaStudio/TargetJobStrip';
import StudioBottomNav from '../../components/ariaStudio/StudioBottomNav';
import JobsPanel from '../../components/jobFeed/JobsPanel';
import ThemePickerCard from '../../components/ariaStudio/ThemePickerCard';
import AriaLoader from '../../components/ui/AriaLoader';
import usePhoneKeyboard from '../../hooks/usePhoneKeyboard';
import { signalReady } from '../../utils/splash';

import { lazyWithRetry } from '../../lib/lazyWithRetry';

// The CV Studio, for the phone's Studio tab. Loaded on first use: it is the biggest page
// in the app and most chats never open it.
const ResumeReview = lazyWithRetry(() => import('../ResumeReview'), 'ResumeReview');

const STUDIO_WELCOME_GUIDE_KEY = 'ariaStudio:welcome-guide-seen:v1';
const STUDIO_EDIT_GUIDE_KEY = 'ariaStudio:edit-mode-guide-seen:v1';
// How long the "edit mode unlocked" nudge sits on the toggle before fading. Long
// enough to be read after looking away from the chat, short enough that it never
// becomes furniture over the header.
const EDIT_UNLOCK_NUDGE_MS = 6000;

// The look every floating header control shares: a white pill that lifts off the
// transcript scrolling beneath it. Kept in one place so the left button, the job title
// and the action group never drift apart.
const FLOATING_PILL =
  'border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-black/30';

// The Studio desk. Three panes at full width — sessions · conversation · artifact —
// collapsing to ONE pane on a phone, where the rail becomes a drawer and the artifact
// panel a right sheet. Mobile isn't a fallback here: the chat goes full-bleed and the
// score stays in the top bar at every width, because on a phone the top bar is the only
// thing always on screen.
const StudioDesk = () => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  // The header slot the building pill is portalled into, and whether it is showing.
  const [buildSlot, setBuildSlot] = useState(null);
  const [buildPillUp, setBuildPillUp] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const {
    cvData,
    draftId,
    applicationId,
    loadSession,
    openApplication,
    newSession,
    flushChats,
    syncFromStudio,
    sessionNonce,
    renameCv,
    updateCvData,
    resumable,
    resumeSession,
    dismissResumable,
    pendingKind,
  } = useAriaStudio();

  // The resume offer is a fetch, so the modal's button has to be able to say so.
  const [resuming, setResuming] = useState(false);

  // The session's Aria model — the same per-draft choice the chat composers write to.
  // Only the id: the picker moved to the composer, which owns its own useAriaModel.
  const { modelId } = useAriaModel({ draftId, cvData, updateCvData });

  const layout = useStudioLayout();
  const { closePreview, setPanelOverlay, setPanelView } = layout;

  // THE PHONE'S BOTTOM NAV (see StudioBottomNav). Once there is a CV to show, a phone
  // gets Chat / Edit / Studio along the bottom, and each one is a page of this same
  // screen: the CV Studio included, which opens here rather than on its own route, so
  // the chat is one tap away and never reloads. Health is not a page; it stays the
  // heart at the top right and opens as a sheet over whichever page is showing. Before a
  // CV exists there is nothing to switch to, but the bar still shows from the first
  // moment on a phone (GENIUS noticed it missing on first entry), with Edit and Studio
  // greyed out until there is a CV to open in them. `usePhoneNav` keeps meaning "the
  // pages can be switched"; `showPhoneBar` is only whether the bar is on screen.
  const usePhoneNav = layout.isMobile && !!cvData?._id;
  const showPhoneBar = layout.isMobile;
  const [phoneTab, setPhoneTab] = useState('chat');
  // Each visit to the Studio tab mounts the Studio afresh, so it always opens on what
  // the chat just wrote rather than on what it read last time.
  const [studioVisit, setStudioVisit] = useState(0);
  const chatColRef = useRef(null);
  // The bar steps aside while the keyboard is up, and comes back when it goes down, even
  // if the message box keeps focus (phones often dismiss the keyboard without a blur).
  const keyboardUp = usePhoneKeyboard({ enabled: showPhoneBar, containerRef: chatColRef });
  // A new session, or a width that no longer has the bar, starts back on the chat.
  useEffect(() => {
    setPhoneTab('chat');
  }, [sessionNonce, usePhoneNav]);
  // Switching tabs. The Studio is a second editor of the same document, so the chat's
  // unsaved turns are written first (the Studio saves the whole application), and on the
  // way out the chat takes back what the Studio changed.
  const goToPhoneTab = useCallback(
    async (next) => {
      if (next === phoneTab) return;
      if (next === 'studio') {
        await flushChats?.();
        setStudioVisit((n) => n + 1);
      }
      if (phoneTab === 'studio') syncFromStudio?.();
      setPhoneTab(next);
    },
    [phoneTab, flushChats, syncFromStudio]
  );
  // Jobs is the one page that opens before there is a CV (its list says to build one).
  const phonePage =
    showPhoneBar && phoneTab === 'jobs'
      ? 'jobs'
      : usePhoneNav && phoneTab !== 'chat'
        ? phoneTab
        : null;
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  // The session awaiting a delete confirm, and which action is in flight.
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(null);
  // The row with a duplicate in flight, so its menu item can say so and refuse a second
  // click. The server also guards this (a repeat within seconds returns the same copy
  // rather than making another), but the cheapest place to stop a double-click is here.
  const [duplicatingId, setDuplicatingId] = useState(null);
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(false);
  // The floating theme picker over the chat (opened from the sidebar's Theme row).
  const [showThemePicker, setShowThemePicker] = useState(false);
  // The one-time teaching moment, and the lightweight recurring one. They are
  // deliberately exclusive: the modal IS the notification the first time, so firing the
  // pill underneath it would be the same news told twice.
  const [showEditGuide, setShowEditGuide] = useState(false);
  const [unlockNudge, setUnlockNudge] = useState(false);

  // This is deliberately a one-time orientation. It explains the boundary between
  // Studio (improve what's already there) and Builder (add structured CV entries)
  // before someone starts looking for an "add role" control in the live preview.
  useEffect(() => {
    try {
      setShowWelcomeGuide(!window.localStorage.getItem(STUDIO_WELCOME_GUIDE_KEY));
    } catch {
      setShowWelcomeGuide(true);
    }
  }, []);

  // Dismissing it is what marks it seen — including via Escape or the backdrop. Someone
  // who closed it has been told; re-teaching them on the next CV would be nagging.
  const completeEditGuide = useCallback(() => {
    setShowEditGuide(false);
    try {
      window.localStorage.setItem(STUDIO_EDIT_GUIDE_KEY, '1');
    } catch {
      // A privacy-restricted browser still gets the guide dismissed for this visit.
    }
  }, []);

  const completeWelcomeGuide = useCallback(() => {
    setShowWelcomeGuide(false);
    try {
      window.localStorage.setItem(STUDIO_WELCOME_GUIDE_KEY, '1');
    } catch {
      // A privacy-restricted browser can still dismiss the guide for this visit.
    }
  }, []);

  const scan = cvData?.studioScan;
  const score = scan?.fitScore;
  const band = bandOf(score);

  // Live "how much of this job can my CV defend yet?". Free, no AI, no charge, and it
  // writes nothing — see useJobCoverage. Present whenever a brief with must-haves exists,
  // which on the build track is from the moment the JD is read.
  const {
    coverage: jobCoverage,
    keywords: jobKeywords,
    ready: hasJobTarget,
  } = useJobCoverage(cvData);
  // ONE pill, never two. A scanned tailoring keeps its fit score exactly as before; the
  // tracker is for the build track, which never scans and so has shown nothing at all.
  const showJobTracker = score == null && hasJobTarget;

  // Refresh the rail. Re-run whenever the bound session changes so a brand-new
  // tailoring appears in the list the moment it's created.
  const refreshSessions = useCallback(async () => {
    try {
      const res = await CVService.studioSessions();
      setSessions(res?.sessions || []);
    } catch (err) {
      console.error('Failed to load studio sessions', err);
    } finally {
      setLoadingSessions(false);
      // RELEASE THE NATIVE SPLASH. This is home now (see lib/home.js), so on Android
      // this page is what the app boots into — and the dashboard, which used to own
      // this call, is gone. Without it every cold start would sit on the splash for
      // the full 8s safety net in App.jsx before showing a Studio that had been ready
      // for seconds. In the `finally` on purpose: a failed sessions fetch still leaves
      // a usable Studio, and holding the splash over a working page is the worse bug.
      signalReady();
    }
  }, []);

  // Re-run on either binding: a brand-new analysis has to appear in Recents the moment
  // it exists, exactly as a new CV session does.
  useEffect(() => {
    refreshSessions();
  }, [refreshSessions, draftId, applicationId]);

  // This page is `fixed inset-0` (own full-screen scroll region), but the document
  // behind it is still scrollable — on mobile that's what let a chat's exhausted
  // scroll chain drag the whole page along with it. Lock html+body while mounted.
  //
  // Goes through the SHARED counter-based lock (not an ad hoc save/restore of
  // style.overflow) because this page's own mobile rail drawer and side sheet
  // (StudioOverlay) lock the same body independently — two uncoordinated lockers
  // racing on unmount is exactly what left the page frozen after "Home" while a
  // sheet was open: whichever one unwound LAST clobbered the other's restore.
  useBodyScrollLock(true);

  // Arrived with a session already decided. Four ways that happens, all consumed ONCE
  // (the router state is cleared) so a refresh doesn't restart the session:
  //
  //   start: 'prep'   → the home page's card, which now leads here instead of unfolding
  //                     a workflow of its own.
  //   seedSource      → a tailoring whose source CV is already chosen.
  //   openApplication → an analysis to reopen, from a link outside the Studio.
  //   openDraft       → a CV Aria already wrote, sent back here by Edit in the CV Studio.
  //
  // The first three START A NEW SESSION rather than resuming the remembered one: arriving
  // through a door that names what you came to do should not drop you back into last
  // week's CV. openDraft is the deliberate exception — it names the document, so it binds
  // THAT one and restores its transcript. Starting fresh there would throw away the very
  // conversation the user came back to carry on.
  const seededRef = useRef(false);
  // Set only by the openDraft door, and consumed once the draft is actually bound.
  // It cannot act at seed time: loadSession is async, so `canPreview` is still false
  // then and the guard below would immediately close a preview opened that early.
  const previewOnOpenRef = useRef(false);
  useEffect(() => {
    if (seededRef.current) return;
    const seed = location.state?.seedSource;
    const reopen = location.state?.openApplication;
    const start = location.state?.start;
    const resume = location.state?.openDraft;
    if (!seed?.id && !reopen && !start && !resume) return;
    seededRef.current = true;
    window.history.replaceState({}, '');
    if (resume) {
      // Someone who clicked "Edit with Aria" was LOOKING AT THEIR CV a moment ago.
      // Landing on a chat with the document nowhere in sight reads as having lost it,
      // so the preview opens with the session rather than waiting to be found.
      previewOnOpenRef.current = true;
      loadSession(resume);
    } else if (reopen) openApplication(reopen);
    else if (start) newSession(start);
    else newSession('tailor', seed);
  }, [location.state, newSession, openApplication, loadSession]);

  // Back from buying call time on a brand-new CV (the opener's Get call time). The CV had
  // no draft yet, so there is nothing to resume: open a fresh New CV, and the opener there
  // reads the same marker and offers Start call. The marker is cleared by the chat once
  // they pick call or chat.
  const callReturnRef = useRef(false);
  useEffect(() => {
    if (callReturnRef.current) return;
    let intent = null;
    try {
      intent = localStorage.getItem('arCallIntent');
    } catch {
      /* storage unavailable: nothing to resume */
    }
    if (intent !== 'newcv') return;
    if (new URLSearchParams(location.search).get('paid') !== '1') return;
    callReturnRef.current = true;
    newSession('build');
  }, [location.search, newSession]);

  // The unsaved tail of a conversation is the easiest thing in this design to lose —
  // the autosave is debounced, so a tab close mid-sentence would drop it.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushChats();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushChats);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushChats);
    };
  }, [flushChats]);

  // CV agents need an active plan to create CVs (402 NEED_AGENT_SUB). The page owns the
  // router, so routing to the plans lives here rather than in the provider or the chat.
  const handlePaywall = () => {
    toast.error(t('ariaStudio.desk.toast.agentPlanRequired'));
    navigate('/upgrade');
  };

  // Recents holds two kinds of row, and they open two different ways: a CV session binds
  // a draft, an analysis binds an Application and rebuilds its conversation from the
  // record. The row itself says which, so the rail hands over the whole session rather
  // than just an id.
  const openSession = async (session) => {
    layout.setRailOverlay(false);
    if (session.kind === 'application') {
      // Deliberately NOT short-circuited on "it is already the active one". The provider
      // remembers the binding across a refresh but the chat's copy of the analysis does
      // not survive with it, so the row a user clicks to recover from that is exactly the
      // one an equality check would refuse. Reopening is a single GET; correctness is
      // worth more than saving it.
      await openApplication(session._id);
      return;
    }
    await loadSession(session._id);
  };

  // "New CV" now opens a real build session in the Studio rather than handing off to the
  // CV builder — newSession('build') unbinds and lands the chat on the roadmap, which
  // creates the draft once the user commits to starting.
  const startSession = async (kind) => {
    layout.setRailOverlay(false);
    await newSession(kind);
  };

  // Deleting the ACTIVE session has to unbind first, or the provider stays pointed at a
  // draft that no longer exists and every autosave 404s. The same applies to an analysis:
  // a bound applicationId pointing at a deleted record would 404 the next reopen.
  const finishRemoval = async (session) => {
    if (session._id === draftId || session._id === applicationId) {
      await newSession(STUDIO_TAILORING_ENABLED ? 'tailor' : 'build');
    }
    setPendingDelete(null);
    setDeleteBusy(null);
    await refreshSessions();
  };

  // Renaming from a Recents row — the only place a session can be renamed now that the
  // header no longer carries an editable title. Works on any row, not just the active
  // one, so a build session's name can be fixed without opening it first.
  const renameSession = async (session, rawTitle) => {
    const title = (rawTitle || '').trim();
    if (!title || title === (session.title || '')) return;
    if (session._id === draftId) {
      await renameCv(title);
    } else {
      try {
        await CVService.saveDraft({ _id: session._id, title });
      } catch (err) {
        console.error('Failed to rename session', err);
        toast.error(
          t('ariaStudio.desk.toast.renameFailed', { defaultValue: 'Could not save the new name.' })
        );
        return;
      }
    }
    await refreshSessions();
  };

  const removeFromStudio = async (session) => {
    setDeleteBusy('remove');
    try {
      await CVService.studioRemoveSession(session._id);
      toast.success(t('ariaStudio.desk.toast.removedFromStudio'));
      await finishRemoval(session);
    } catch (err) {
      console.error('Failed to remove session', err);
      toast.error(t('ariaStudio.desk.toast.removeFailed'));
      setDeleteBusy(null);
    }
  };

  const deleteSession = async (session) => {
    setDeleteBusy('delete');
    try {
      // Two collections behind one list — an analysis is an Application, not a DraftCV.
      if (session.kind === 'application') {
        await CVService.deleteApplication(session._id);
      } else {
        await CVService.deleteDraft(session._id);
      }
      // The row disappears from the list as this runs, which says "deleted" better than a
      // sentence can — so this is the flourish, not an announcement. Errors keep their words.
      trashFlash();
      await finishRemoval(session);
    } catch (err) {
      console.error('Failed to delete session', err);
      toast.error(t('ariaStudio.desk.toast.deleteFailed'));
      setDeleteBusy(null);
    }
  };

  // Fork a finished session so the original can be left alone. Charged.
  const duplicateSession = async (session) => {
    if (duplicatingId) return;
    setDuplicatingId(session._id);
    try {
      // FLUSH FIRST. The chat autosave is debounced, so duplicating the session you are
      // sitting in could otherwise copy a conversation missing its last few messages —
      // the server copies what is in the database, not what is on screen.
      await flushChats();
    } catch {
      // A failed flush costs the newest messages on the copy, not the copy itself.
    }
    try {
      const res = await CVService.studioDuplicateSession(session._id);
      if (typeof res?.remainingCredits === 'number') {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
      await refreshSessions();
      // Land in the copy. Wanting to work on it without touching the original is the
      // entire reason for duplicating.
      if (res?.draftId) await loadSession(res.draftId);
      toast.success(t('ariaStudio.desk.toast.duplicated'));
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === 'INSUFFICIENT_CREDITS') {
        toast.error(t('ariaStudio.desk.toast.duplicateNotEnoughCredits'));
      } else if (code === 'CV_NOT_COMPLETE') {
        toast.error(t('ariaStudio.desk.toast.duplicateNotComplete'));
      } else if (code === 'NEED_AGENT_SUB') {
        toast.error(t('ariaStudio.desk.toast.agentPlanRequired'));
        navigate('/upgrade');
      } else {
        console.error('Failed to duplicate session', err);
        toast.error(t('ariaStudio.desk.toast.duplicateFailed'));
      }
    } finally {
      setDuplicatingId(null);
    }
  };

  const railProps = {
    // `canDuplicate` on each row is the server's verdict, computed from the last SAVED
    // state — and this list only refetches when the bound session changes. So for the row
    // you are actually sitting in, ask the live document instead: someone who just
    // finished their CV should not be told to go and finish it. Same rule either way —
    // finishableNow here, its port in utils/cvCompleteness there.
    sessions: draftId
      ? sessions.map((s) => (s._id === draftId ? { ...s, canDuplicate: finishableNow(cvData) } : s))
      : sessions,
    loading: loadingSessions,
    // One of the two is always null — a session is either a document or an analysis.
    activeId: draftId || applicationId,
    onSelect: openSession,
    onRename: renameSession,
    onDelete: (s) => {
      layout.setRailOverlay(false);
      setPendingDelete(s);
    },
    onDuplicate: duplicateSession,
    duplicatingId,
    onNewTailoring: () => startSession('tailor'),
    onNewCv: () => startSession('build'),
    onOpenThemes: () => {
      // The picker floats over the CHAT, so the drawer gets out of the way and a phone
      // on the Edit or Studio page comes back to the conversation first.
      layout.setRailOverlay(false);
      if (phonePage) goToPhoneTab('chat');
      setShowThemePicker(true);
    },
    // Jobs for you (voice plan stage 5) opens as its own page on a computer. A phone has
    // Jobs in its bottom nav already, so its drawer leaves the row out (GENIUS, Dec 19).
    onOpenJobs: layout.isMobile
      ? undefined
      : async () => {
          layout.setRailOverlay(false);
          try {
            await flushChats?.();
          } catch {
            /* Leaving still works if a best-effort save fails. */
          }
          navigate('/my-jobs');
        },
    onOpenGuide: () => {
      // A guide is a foreground surface; on a phone it must replace, not sit beside,
      // the sessions drawer that launched it.
      layout.setRailOverlay(false);
      setShowWelcomeGuide(true);
    },
    onBeforeCreditStore: flushChats,
  };

  // Select a right-panel view. On a sheet width both open as the side sheet; inline,
  // clicking the ACTIVE view toggles it closed (so the chat can own the room). Opening
  // the wide preview auto-collapses the rail — that rule lives in the hook's setPanelView.
  const selectView = (view) => {
    // On a phone the panels are PAGES behind the bottom nav, not a sheet over the chat.
    // Picking the page that is already showing goes back to the chat, like the nav does.
    // On a phone the Edit page is a page behind the bottom nav; picking it while it shows
    // goes back to the chat, like the nav does. Health and the job's list open as the
    // sheet over the page, as they did before the nav existed.
    if (usePhoneNav && view === 'preview') {
      goToPhoneTab(phoneTab === 'preview' ? 'chat' : 'preview');
      return;
    }
    if (layout.panelUsesSheet) {
      layout.setPanelView(view);
      layout.setPanelOverlay(true);
      return;
    }
    // Toggling OFF the wide preview returns to the default working view (insights + rail
    // restored), not a bare chat. Insights toggles off to null (chat-only) as before.
    if (layout.panelView === view) {
      if (view === 'preview') layout.closePreview();
      else layout.setPanelView(null);
      return;
    }
    layout.setPanelView(view);
  };
  // OPENS the preview, never toggles it. selectView is a toggle, which is right for a
  // top-bar control and wrong for a card that says "Edit it here": pressing that while
  // the panel happened to be open would close it, and the card would read as broken.
  const openPreviewPanel = () => {
    if (usePhoneNav) {
      goToPhoneTab('preview');
      return;
    }
    layout.setPanelView('preview');
    if (layout.panelUsesSheet) layout.setPanelOverlay(true);
  };

  // Tapping the score chip goes straight to the section verdicts (insights view).
  const openPanel = () => selectView('insights');

  // The New CV pill: shown through a build session until every section is done, from the
  // very first card (before the draft exists, it reads 0 of 6). Same count as CV health.
  const isBuildSession = cvData?.studioKind === 'build' || (!cvData && pendingKind === 'build');
  const newCvProgress = buildProgress(cvData || {}, cvData?.coachChats?.studio || []);
  const showNewCvPill = isBuildSession && !newCvProgress.isComplete;
  // The job tracker opens its OWN view — what the job asks for, ticked off — rather than
  // the section verdicts. The two answer different questions: insights is organised by the
  // user's CV, this is organised by the employer's list.
  const openTarget = () => selectView('target');

  // The Preview toggle appears once a draft is bound (build OR tailor). Before that it
  // stays hidden — the mode chooser has no bound document to preview.
  const canPreview = !!cvData?._id;
  // A remembered view must not leak into a session that cannot show it: 'preview' before a
  // draft is bound, and 'target' on a CV with no job to target (a no-JD build, or a session
  // opened before one was set). Both fall back to insights rather than an empty panel.
  const rememberedView = layout.panelView;
  const panelView =
    (rememberedView === 'preview' && !canPreview) || (rememberedView === 'target' && !hasJobTarget)
      ? 'insights'
      : rememberedView;

  // The green dot means THE EDITOR IS READY — your CV has its core sections and every
  // line in the preview is now yours to change.
  //
  // It deliberately does NOT mean "the panel is open". The moment that matters most is the
  // one where the panel is CLOSED and the user has no idea anything changed: on a phone
  // there is no room to open it beside the chat at all, so the blinking dot on the toggle
  // is the only thing that says "there's something here now". Gating it on visibility
  // would hide it exactly when it has something to say.
  //
  // Shared gate with the panel itself (studioFlow.editorUnlocked), so the dot can never
  // advertise an editor that would still be read-only when tapped.
  const editorReady = canPreview && editorUnlocked(cvData);

  // A remembered Preview preference must not leak into a session that can't show it yet.
  // Once canPreview is true (cvData._id exists) the effect short-circuits and the panel
  // preference can be 'preview' for both build and tailor.
  useEffect(() => {
    if (canPreview || layout.panelView !== 'preview') return;
    closePreview();
    setPanelOverlay(false);
  }, [canPreview, layout.panelView, closePreview, setPanelOverlay]);

  // …and the other direction, for an arrival that came from the document itself.
  //
  // Waits for canPreview because the draft is still in flight when the door fires, and
  // the guard directly above would close anything opened before it lands. The ref is
  // cleared on use so this is strictly a WELCOME: switching sessions afterwards, or
  // closing the panel, leaves the user in charge of it from then on.
  //
  // setPanelView, never selectView — this is not a toggle, and selectView would close
  // the preview in the case where it was already the remembered view. On a phone it's
  // invisible rather than forced: no inline home means nothing renders until the toggle
  // is tapped, and burying a chat the user has not read yet under a full-screen sheet is
  // the one thing this must not do. It just makes that first tap land on the preview.
  useEffect(() => {
    if (!previewOnOpenRef.current || !canPreview) return;
    previewOnOpenRef.current = false;
    setPanelView('preview');
  }, [canPreview, setPanelView]);

  // When the editor UNLOCKS, open the preview — Aria says "I've opened the editor on the
  // right", and she should be telling the truth rather than describing a button.
  //
  // Three things this is careful about:
  //
  //  1. ONLY ON THE TRANSITION. Opening a session whose CV was already complete must not
  //     override the panel the user chose last time. The ref remembers per-draft, so a
  //     session switch can't be mistaken for an unlock either.
  //  2. INLINE WIDTHS ONLY. On a phone the panel is a full-screen sheet, so auto-opening
  //     would bury the message the user is still reading. There the blinking dot carries
  //     it instead — which is why the dot is not gated on the panel being visible.
  //  3. `setPanelView`, not `selectView` — this is not a toggle. selectView would CLOSE
  //     the preview if it happened to be the current view already.
  const editorReadyRef = useRef({ draftId: null, ready: null });
  useEffect(() => {
    if (!canPreview) return; // no document yet — nothing to judge
    const previous = editorReadyRef.current;
    const current = { draftId, ready: editorReady };
    editorReadyRef.current = current;
    if (!editorJustUnlocked(previous, current)) return;

    // Say what happened, not just show it. The auto-open below only fires at inline
    // widths, so on a phone this is the entire announcement; on desktop it names the
    // panel that just appeared, which is otherwise a silent layout change.
    let seenEditGuide = true;
    try {
      seenEditGuide = !!window.localStorage.getItem(STUDIO_EDIT_GUIDE_KEY);
    } catch {
      seenEditGuide = false;
    }
    if (seenEditGuide) setUnlockNudge(true);
    else setShowEditGuide(true);

    if (!layout.panelInline) return;
    layout.setPanelView('preview');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPreview, draftId, editorReady, layout.panelInline]);

  // One shot, like the bullet-apply pulse it is modelled on: it announces a transition,
  // and the permanent green dot is what carries the ongoing state afterwards.
  useEffect(() => {
    if (!unlockNudge) return undefined;
    const timer = window.setTimeout(() => setUnlockNudge(false), EDIT_UNLOCK_NUDGE_MS);
    return () => window.clearTimeout(timer);
  }, [unlockNudge]);

  return (
    <div
      className="ar-page fixed inset-0 flex flex-col overflow-hidden bg-white dark:bg-slate-950 origin-left transition-[transform,border-radius] duration-300 ease-out motion-reduce:transition-none"
      // While the sessions drawer is open on a phone, the page slides aside as a rounded
      // card, the way Claude Duet's does, so the drawer covers it instead of sitting on top.
      style={
        layout.railOverlay
          ? {
              transform: `translateX(${LEFT_DRAWER_WIDTH}) scale(0.96)`,
              borderRadius: 32,
            }
          : undefined
      }
      // The bottom nav takes over the home-indicator inset, so the composer above it
      // drops its own (see .studio-composer-dock in index.css).
      data-phone-nav={showPhoneBar && !keyboardUp ? 'on' : undefined}
    >
      {/* What shows around the page while it is pushed aside: the drawer's own off-white,
          so the card's rounded corners read against it, as in Claude Duet. Portalled
          under everything (-z-10) because it must not move with the page. */}
      {createPortal(
        <div
          aria-hidden="true"
          className="ar-drawer fixed inset-0 -z-10 bg-[#f9f9f9] dark:bg-slate-900"
        />,
        document.body
      )}
      {/* The pushed-aside card's own dim. It fades with the slide and never takes taps:
          the drawer's scrim above it is what closes the drawer. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[100] bg-black/40 transition-opacity duration-300 ease-out motion-reduce:transition-none"
        style={{ opacity: layout.railOverlay ? 1 : 0 }}
      />
      <main
        className="studio-main flex-1 min-h-0 w-full flex min-w-0"
        {...studioMainAttrs({
          panelView,
          panelInline: layout.panelInline,
          railInline: layout.railInline,
        })}
      >
        {/* Sessions — inline only when there's room and the user hasn't collapsed it. */}
        {layout.railInline && (
          <div className="w-[248px] shrink-0 min-h-0 border-r border-slate-200 dark:border-slate-800">
            <SessionRail {...railProps} />
          </div>
        )}

        {/* Conversation — full-bleed on a phone, so the chat owns the screen. On desktop
            it's a flex column whose grow ratio is negotiated with the preview via the
            main row's data-attrs (see .studio-col rules in index.css). */}
        {/* Hidden, never unmounted, while a phone page is showing: the conversation (and
            anything streaming into it, or half-typed) has to be there on the way back. */}
        <div
          ref={chatColRef}
          className={`studio-col-chat relative min-w-0 min-h-0 flex-col bg-white dark:bg-slate-900 ${
            phonePage ? 'hidden' : 'flex'
          }`}
        >
          {/* `relative z-10` keeps the header above the transcript that scrolls beneath
              it. The old `studio-mobile-header` hook is gone with the blurred fade it
              existed to position. */}
          {/* ONE HEIGHT AT EVERY WIDTH.
              Desktop carried 2.5 of vertical padding to the phone's 1 — 12px more air
              around the same 40px controls, on the width that has the most room and needs
              it least. It read as a band of nothing between the nav and the conversation.
              The phone's rhythm was the right one; desktop just gets the wider gutter. */}
          {/* THE HEADER FLOATS. The transcript runs the full height of the column and
              scrolls UNDER these controls, which sit on their own white pills. A plain
              gradient (no blur) hides what passes beneath them: the old blurred fade
              smeared the line scrolling under it, a gradient only fades it out. Top only;
              the composer at the bottom keeps a clean edge. `pointer-events-none` on the
              row so the gaps between pills don't swallow taps meant for the chat. */}
          <AnimatePresence>
            {showThemePicker && (
              <ThemePickerCard key="theme-picker" onClose={() => setShowThemePicker(false)} />
            )}
          </AnimatePresence>
          <div
            aria-hidden="true"
            className="studio-top-fade pointer-events-none absolute inset-x-0 top-0 z-10 h-28"
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center gap-2 px-3 pt-2 sm:px-4">
            <button
              type="button"
              onClick={() =>
                layout.isMobile ? layout.setRailOverlay(true) : layout.setRailOpen(!layout.railOpen)
              }
              aria-label={
                layout.railInline
                  ? t('ariaStudio.desk.hideSessions')
                  : t('ariaStudio.desk.showSessions')
              }
              className={`pointer-events-auto shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors ${FLOATING_PILL}`}
            >
              <DrawerMenuIcon className="w-5 h-5" />
            </button>

            {/* A SPACER, and deliberately nothing else.
                The orbit and the model picker both used to sit here. The orbit is Aria's
                mark, and she is already the entire right-hand column — repeating her badge
                above a conversation she is visibly having is decoration. The picker had a
                better home: it is also on the composer (here and in SectionCoach), which is
                where the choice is actually made — at the moment of sending, not as
                standing chrome. Two copies meant the header carried a permanent dropdown to
                duplicate a control three inches below it, and pushed JD / EDIT / health,
                the things you press, into the corner. */}
            {/* The job this CV targets, as the header's title. It used to be a second
                grey band under the header; as a pill it costs no height, and tapping it
                opens the same job editor the band's Edit did. Renders nothing before a
                job is captured, leaving this as the spacer it always was. */}
            {/* THE TOP ROW'S CENTRE: the job, and the role being built.
                With no build on, the job pill is the centre. While a role or project is
                being built, its pill (portalled in by StudioChat) takes the centre and the
                job steps back to its icon beside it. The slot hides itself while empty. */}
            <div className="min-w-0 flex-1 flex items-center gap-2 sm:justify-center">
              {/* While a CV is being built, the New CV pill leads: its progress, and a tap
                  to CV health. The role being built splits off it (see NewCvPill). */}
              <NewCvPill
                show={showNewCvPill}
                done={newCvProgress.done}
                total={newCvProgress.total}
                onOpen={openPanel}
                slotRef={setBuildSlot}
                pillClass={FLOATING_PILL}
              />
              <TargetJobStrip
                variant="pill"
                compact={buildPillUp || showNewCvPill}
                model={modelId}
              />
            </div>

            {/* Every action on the right shares ONE floating pill, so score, JD, Edit and
                health read as one set instead of a row of differently-shaped controls. */}
            <div
              className={`pointer-events-auto relative shrink-0 flex items-center gap-0.5 rounded-full p-1 ${FLOATING_PILL}`}
            >
              {/* The score stays in the top bar at EVERY width — on a phone it's the only
                thing permanently on screen, and it's the number people come back for. */}
              {score != null && (
                <button
                  type="button"
                  onClick={openPanel}
                  aria-label={t('ariaStudio.desk.fitScoreAria', { score })}
                  className="shrink-0 inline-flex h-9 items-center gap-1 rounded-full px-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span
                    className={`font-heading text-[15px] font-bold tabular-nums ${BAND_TEXT[band]}`}
                  >
                    {score}
                  </span>
                  <span className="hidden font-mono text-[9px] text-slate-400 sm:inline dark:text-slate-500">
                    {t('ariaStudio.desk.outOf100')}
                  </span>
                </button>
              )}

              {/* THE POSTING, one tap away.
                This used to carry the must-have count. It was the same figure the bar
                above the composer shows during an interview, and the panel behind it
                showed a third copy — so the number lived in three places at once and the
                quietest of them was a header pill nobody was reading it from. What it is
                actually good for is getting to the employer's own words, so it says so. */}
              {showJobTracker && (
                // It depresses, and the border answers on hover — the other header controls
                // are icons, which read as pressable on sight; a bordered word does not, and
                // this one was being read as a status chip rather than a way in.
                <motion.button
                  {...pressable(reduceMotion)}
                  type="button"
                  onClick={openTarget}
                  aria-label={t('ariaStudio.jobTarget.pillAria')}
                  title={t('ariaStudio.jobTarget.fullDescription')}
                  className="group shrink-0 inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden text-[13px] font-semibold text-slate-700 transition-colors sm:inline group-hover:text-slate-900 dark:text-slate-200 dark:group-hover:text-white">
                    {t('ariaStudio.jobTarget.pillLabel')}
                  </span>
                </motion.button>
              )}

              {/* View switch — the WIDE Live preview vs the NARROW insights. Active view
                gets the neutral active-state (matching the other header toggles); the
                score pill stays to their right. */}
              <div className="relative shrink-0 flex items-center gap-1">
                {/* On a phone with the bottom nav, Edit and Health live in the nav, so the
                  header keeps only what the nav does not: the score and the posting. */}
                {canPreview && !usePhoneNav && (
                  // THE SAME OBJECT AS THE JD PILL, because it does the same kind of thing:
                  // a bordered word that opens a panel. As a bare icon with a label that
                  // vanished below md, it read as chrome next to JD's pill — and on a phone,
                  // where the label was hidden, as an unlabelled glyph. Now it wears the
                  // pill at every width, so the two controls are visibly the same species.
                  <motion.button
                    {...pressable(reduceMotion)}
                    type="button"
                    onClick={() => selectView('preview')}
                    aria-pressed={panelView === 'preview'}
                    aria-label={
                      editorReady
                        ? t('ariaStudio.livePreview.headingEditable')
                        : t('ariaStudio.livePreview.heading')
                    }
                    className="group inline-flex shrink-0 rounded-full"
                  >
                    {/* The face is shared with EditModeUnlockedGuide, which draws a replica
                      of this control to teach it. See EditPillFace.jsx. */}
                    <EditPillFace active={panelView === 'preview'} showDot={editorReady} />
                  </motion.button>
                )}

                {/* The recurring nudge. role="status" rather than an alert: it is news, not
                  a problem, and a screen reader should hear it without being interrupted. */}
                <AnimatePresence>
                  {unlockNudge && (
                    <motion.button
                      type="button"
                      key="unlock-nudge"
                      role="status"
                      onClick={() => {
                        setUnlockNudge(false);
                        selectView('preview');
                      }}
                      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className="absolute right-0 top-full z-30 mt-1.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11.5px] font-semibold text-emerald-800 shadow-lg dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      <span
                        className="studio-live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                        aria-hidden="true"
                      />
                      {t('ariaStudio.livePreview.editModeUnlocked')}
                    </motion.button>
                  )}
                </AnimatePresence>
                {/* Hidden while the New CV pill is up (GENIUS, Dec 20 2026): the pill opens
                    CV health itself, so a second way in beside it is not needed. */}
                {!showNewCvPill && (
                  <button
                    type="button"
                    onClick={() => selectView('insights')}
                    aria-pressed={panelView === 'insights'}
                    aria-label={t('ariaStudio.desk.insights')}
                    title={t('ariaStudio.desk.sectionVerdicts')}
                    className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                      panelView === 'insights'
                        ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {/* A HEART, in red. This opens CV health, and a checklist glyph said
                      "another list" — the same thing the requirement bar and the section
                      verdicts already say. Health has one universal symbol and this is it;
                      red because that is the colour health is read in, and because it
                      separates this control from JD's emerald and Edit's gold at a glance. */}
                    <Heart className="w-5 h-5 text-rose-500 dark:text-rose-400" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Remounted per session — a stale phase or in-flight coach state from the
              previous session must never bleed into the next one. */}
          <StudioChat
            key={sessionNonce}
            onPaywall={handlePaywall}
            onNavigate={navigate}
            onOpenPanel={openPreviewPanel}
            // On a phone, "Open in CV Studio" switches to the Studio tab here instead of
            // opening a new browser tab.
            onOpenStudio={usePhoneNav ? () => goToPhoneTab('studio') : undefined}
            // While the Studio tab is mounted it owns the print surface the PDF download
            // copies; two of them would share one id.
            hidePrintSurface={phonePage === 'studio'}
            /* Passed DOWN rather than re-read inside the coach: useJobCoverage debounces
               800 ms and calls the endpoint, so a second caller would double the traffic
               and could disagree with the panel about the same word on the same screen. */
            jobCoverage={jobCoverage}
            jobKeywords={jobKeywords}
            buildSlot={buildSlot}
            onBuildPillChange={setBuildPillUp}
          />
        </div>

        {/* A phone page from the bottom nav, in the chat's place. Each panel draws its own
            header and close control; closing goes back to the chat. */}
        {phonePage && (
          <div className="ar-page flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-slate-900">
            {phonePage === 'jobs' ? (
              <JobsPanel
                onBuildCv={() => goToPhoneTab('chat')}
                onOpenMenu={() => layout.setRailOverlay(true)}
              />
            ) : phonePage === 'studio' ? (
              // `translateZ(0)` makes this box the containing block for the Studio's own
              // fixed bars (its action bar and zoom control), so they sit above the
              // bottom nav instead of underneath it.
              <div className="relative h-full overflow-hidden [transform:translateZ(0)]">
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center">
                      <AriaLoader size={40} />
                    </div>
                  }
                >
                  <ResumeReview
                    key={studioVisit}
                    embedded
                    draftId={draftId}
                    onEditHere={() => goToPhoneTab('preview')}
                  />
                </Suspense>
              </div>
            ) : (
              <StudioLivePreview onClose={() => goToPhoneTab('chat')} isSheet />
            )}
          </div>
        )}

        {/* Right panel — inline only at the widest layout. The WIDE Live preview shares
            the room with the chat (studio-col); the NARROW insights keeps its fixed width. */}
        {layout.panelInline &&
          (panelView === 'preview' ? (
            <div className="studio-col-panel min-h-0">
              <StudioLivePreview
                onClose={() => layout.closePreview()}
                isSheet={layout.panelUsesSheet}
              />
            </div>
          ) : panelView === 'target' ? (
            <div className="w-[320px] shrink-0 min-h-0">
              <JobTargetPanel onClose={() => layout.setPanelView(null)} />
            </div>
          ) : (
            <div className="w-[320px] shrink-0 min-h-0">
              <StudioArtifactPanel
                onClose={() => layout.setPanelView(null)}
                onViewCv={() => selectView('preview')}
              />
            </div>
          ))}

        {/* Slim reopen tab, so a collapsed panel is never lost — reopens the insights view. */}
        {!layout.panelInline && !layout.panelUsesSheet && (
          <button
            type="button"
            onClick={() => layout.setPanelView('insights')}
            aria-label={t('ariaStudio.desk.showPanel')}
            className="shrink-0 self-center w-6 py-6 rounded-l-lg border border-r-0 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            <span className="block [writing-mode:vertical-rl] rotate-180 font-mono text-[9px] uppercase tracking-[0.16em]">
              {t('ariaStudio.desk.panel')}
            </span>
          </button>
        )}
      </main>

      <AnimatePresence initial={false}>
        {showPhoneBar && !keyboardUp && (
          <StudioBottomNav
            key="studio-bottom-nav"
            tab={phonePage || 'chat'}
            onSelect={goToPhoneTab}
            canSwitch={usePhoneNav}
            editorReady={editorReady}
          />
        )}
      </AnimatePresence>

      {/* ── Mobile presentations ── */}
      <StudioOverlay
        open={layout.railOverlay}
        onClose={() => layout.setRailOverlay(false)}
        side="left"
        pushesPage
        label={t('ariaStudio.desk.studioSessions')}
      >
        <SessionRail {...railProps} />
      </StudioOverlay>

      <StudioOverlay
        open={layout.panelOverlay}
        onClose={() => layout.setPanelOverlay(false)}
        // A side sheet, not a bottom sheet: the preview and the insights are worked IN, not
        // glanced at, and a bottom sheet framed them as a peek. See StudioOverlay.
        side="right"
        label={
          panelView === 'preview'
            ? t('ariaStudio.livePreview.heading')
            : panelView === 'target'
              ? t('ariaStudio.jobTarget.eyebrow')
              : t('ariaStudio.desk.tailoredCopy')
        }
      >
        {panelView === 'preview' ? (
          <StudioLivePreview
            onClose={() => layout.setPanelOverlay(false)}
            isSheet={layout.panelUsesSheet}
          />
        ) : panelView === 'target' ? (
          <JobTargetPanel bare onClose={() => layout.setPanelOverlay(false)} />
        ) : (
          <StudioArtifactPanel
            bare
            onClose={() => layout.setPanelOverlay(false)}
            onViewCv={() => selectView('preview')}
          />
        )}
      </StudioOverlay>

      {/* A page load no longer reopens the last CV on its own — it asks. See the restore
          effect in AriaStudioContext for why a reload is treated differently from an
          in-app navigation back to this page. */}
      <ResumeSessionModal
        session={resumable}
        busy={resuming}
        onResume={async () => {
          setResuming(true);
          try {
            await resumeSession();
          } finally {
            setResuming(false);
          }
        }}
        onDismiss={dismissResumable}
      />

      <DeleteSessionModal
        session={pendingDelete}
        busy={deleteBusy}
        onCancel={() => setPendingDelete(null)}
        onRemove={removeFromStudio}
        onDelete={deleteSession}
      />

      <StudioWelcomeGuide open={showWelcomeGuide} onComplete={completeWelcomeGuide} />

      {/* Held back behind the welcome guide rather than dropped: a brand-new user who
          finishes a CV while the orientation is still open should still be told. */}
      <EditModeUnlockedGuide
        open={showEditGuide && !showWelcomeGuide}
        onOpenPreview={() => {
          completeEditGuide();
          if (usePhoneNav) goToPhoneTab('preview');
          else layout.setPanelView('preview');
        }}
        onComplete={completeEditGuide}
      />
    </div>
  );
};

// Aria Studio — the standalone agentic chat where Aria tailors a COPY of your CV to a
// job. Deliberately not a CV-builder step: it owns its own document via
// AriaStudioProvider and never touches CVContext.
const AriaStudio = () => (
  <AriaStudioProvider>
    <StudioDesk />
  </AriaStudioProvider>
);

export default AriaStudio;
