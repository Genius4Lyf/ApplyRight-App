import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { primeCallAudio } from '../../lib/callAudio';
import { createPortal } from 'react-dom';
// `motion` is used only via <motion.div> in JSX; this eslint config lacks
// jsx-uses-vars so it reads as unused — suppress the false positive.
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Mic, RotateCw } from 'lucide-react';
import { bubbleAnim } from '../../lib/ariaMotion';
import { FAILURE_TEXT, failureReason } from '../../lib/ariaFailure';
import AriaMessageText from '../cv/AriaMessageText';
import { ARIA_BUBBLE, USER_BUBBLE } from '../../lib/chatBubbles';
import CopyMessageButton from '../cv/CopyMessageButton';
import AriaMessageActions from '../cv/AriaMessageActions';
import AriaAnswerCard from '../cv/AriaAnswerCard';
import { costForActionTier, tierOf } from '../../lib/models';
import { isUnnamedCv, firstNameFrom } from '../../lib/cvTitle';
import {
  derivePhase,
  phaseForNewSession,
  openFix,
  buildProgress,
  resolvePinnedEntry,
  pinnedSortId,
  pinnedSection,
  pinCancellable,
  resolveProjectType,
  SECTION_LIST,
  PROJECT_TYPES,
  roleStage,
  entryProgress,
  bulletCount,
  FIX_MODE,
  ENTRY_SOURCE,
  sectionLabel,
  sectionNote,
  hasSubstance,
  scoreDelta,
  scoreSignature,
  isDismissable,
  finishableNow,
  withoutBlankEntries,
} from '../../lib/studioFlow';
import { CV_SECTIONS } from '../../lib/cvCompleteness';
import { screenContext, stepIdForPhase } from '../../lib/ariaScreen';
import { STUDIO_PROJECT_IDEAS_ENABLED } from '../../lib/studioFeatures';

import { useAriaModel } from '../../hooks/useAriaModel';
import { useGenerationModel } from '../../hooks/useGenerationModel';
import { useAriaStudio } from '../../context/AriaStudioContext';
import { toast } from 'sonner';
import api from '../../services/api';
import CVService from '../../services/cv.service';
import { decodeEntities } from '../../lib/decodeEntities';
import AriaComposer from '../cv/AriaComposer';
import AriaOrbit from '../cv/AriaOrbit';
import useOrbitSize from '../../hooks/useOrbitSize';
import AriaThinking from '../cv/AriaThinking';
import RewriteRoleCard from './RewriteRoleCard';
import ProjectIdeasCard from './ProjectIdeasCard';
import ModeChooser from './ModeChooser';
import PrepAnalyzingCard from './PrepAnalyzingCard';
import PrepCvCard from './PrepCvCard';
import PrepResultsCard from './PrepResultsCard';

import JobCaptureCard from './JobCaptureCard';
import RoleBriefCard from './RoleBriefCard';
import CvPickerCard from './CvPickerCard';
import AriaCard, { CardCollapseProvider } from './AriaCard';
import ScoreCard from './ScoreCard';
import SectionBreakdownCard from './SectionBreakdownCard';
import FinishCard from './FinishCard';
import StudioPrintSurface from './StudioPrintSurface';
import { DEFAULT_TEMPLATE_ID } from '../../lib/cvDownload';
import { generateMarkdownFromDraft } from '../../utils/markdownUtils';
import EntryPickerCard from './EntryPickerCard';
import SectionCoach from './SectionCoach';
import SummaryFixCard from './SummaryFixCard';
import SectionGuidanceCard from './SectionGuidanceCard';
import SectionIntroCard from './SectionIntroCard';
import BuildCall from './BuildCall';
import {
  CALL_CREDITS_PER_MINUTE,
  isAriaLiveSupported,
  isBuildCallAvailable,
} from '../../lib/ariaLive';
import SectionIcon from './SectionIcon';
import ContactSaveCard from './ContactSaveCard';
import UserService from '../../services/user.service';
import {
  contactSaveAllowed,
  contactSavePayload,
  unsavedContactDetails,
} from '../../lib/contactSave';
import BuildRoadmapCard from './BuildRoadmapCard';
import StartChoiceCard from './StartChoiceCard';
import { useAccountWallet } from '../../hooks/useAccountWallet';
import StudioUploadCard from './StudioUploadCard';
import TargetJobAskCard from './TargetJobAskCard';
import CareerStageAskCard from './CareerStageAskCard';
import EducationSavedCard from './EducationSavedCard';
import ContactConfirmCard from './ContactConfirmCard';
import PinnedEntryCard from './PinnedEntryCard';
import CancelInterviewConfirm from './CancelInterviewConfirm';
import { parseBullets } from '../../lib/studioPreview';
import EntryCaptureCard from './EntryCaptureCard';
import ProjectTypeCard from './ProjectTypeCard';
import ExperienceTypeCard from './ExperienceTypeCard';
import CertificationsCard from './CertificationsCard';
import SkillsBuildCard from './SkillsBuildCard';
import { SKILL_COUNT_DEFAULT } from '../cv/SkillsGenerationOptions';
import HuntOfferCard from './HuntOfferCard';
import { SelectedAnswerBubble, StudioPhaseDivider, StudioReceipt } from './StudioTranscriptEvent';

// Aria's opening line in the Studio. Flagged `_opening` so it's regenerated on every
// mount and never persisted — same contract as the coach panel's step openers.
// Key, not text — resolved via t() where used, since this is module scope with no
// react-i18next context.
const OPENER_KEY = 'ariaStudio.chat.opener';

// cvCompleteness calls the contact section 'name' (it only checks the full name); the
// Studio calls that step 'contact'. One entry, so the imported-CV message can name a
// missing section in the same words the rest of the Studio uses for it.
const COMPLETENESS_SECTION_KEY = { name: 'contact' };

// Phase-0 transcript home. Retired the moment a draft exists: the array migrates into
// `cvData.coachChats.studio` (identical shape) and the context autosave takes over.
const LS_KEY = 'ariaStudio:session';

// How long to wait after a CONTENT change before the automatic re-score. Long enough
// that a drag, a delete and a field edit in the same burst coalesce into ONE call;
// short enough that the score is current by the time anyone looks at it.
const AUTO_RESCORE_MS = 1500;

const loadSession = () => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

// The intake state machine. Each step's card renders as the LAST item in the stream;
// completing it lands a persisted MARKER message in `messages` and advances `phase`.
// On reload the markers re-render from history and `phase` is rebuilt from them
// (see derivePhase), so a refresh mid-flow resumes exactly where it left off.
//
//   greeting → mode → job form → (brief-preview) → brief confirm → cv
//     → (tailor-start) → scan offer → (scan, −10cr) → results → done
//
// NOTE ON ORDER: the brief comes BEFORE the CV pick. Aria's read is the thing most
// likely to be wrong — a mis-pasted or truncated JD produces a bad brief — so the user
// checks and corrects it while correcting is still free. /studio/brief-preview builds a
// brief from raw JD text with NO draft attached, so nothing is created until the read is
// confirmed; an Edit at that point just re-previews. The confirmed brief is then handed
// to tailor-start, which persists it as-is rather than re-extracting.
//
// The brief rides on the `jobcard` marker, so a refresh at the brief step re-renders
// Aria's read from history instead of re-fetching it.

// The scan snapshot lives on the DRAFT (studioScan), not in the transcript — a scan
// marker only records that one happened, so the cards always render the current
// snapshot (including after a free recompute) rather than a stale copy of it.

// `onPaywall` and `onNavigate` are both here for the same reason: THE PAGE OWNS THE
// ROUTER. The chat knows when a cover letter is ready to read or an interview prep has
// been generated, but it does not know how this app moves between pages — and reaching
// for a router hook in here would put a Router requirement on a component that is
// otherwise pure conversation.
// `onOpenStudio`, when given, opens the CV Studio in place (the phone's Studio tab)
// instead of in a new browser tab. `hidePrintSurface` takes the off-screen print copy out
// while that Studio is on screen: both carry #resume-content, and a download there must
// find the Studio's own copy, not this hidden one.
const StudioChat = ({
  onPaywall,
  onNavigate,
  onOpenPanel,
  onOpenStudio,
  hidePrintSurface = false,
  jobCoverage,
  jobKeywords,
  // The Studio header's slot for the building pill (a DOM node), and the callback that
  // tells the header when that pill is showing. Both optional.
  buildSlot = null,
  onBuildPillChange,
}) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const {
    draftId,
    cvData,
    setCvData,
    updateCvData,
    loading,
    applyRoleBulletDiff,
    applyEntryEdit,
    applySummary,
    applySkills,
    updateTargetJob,
    startBuild,
    newSession,
    addRole,
    addProject,
    addEducation,
    pendingKind,
    setPendingKind,
    pendingSource,
    setPendingSource,
    pendingApplicationId,
    setPendingApplicationId,
    pendingJob,
    setPendingJob,
    setApplicationId,
    applicationId,
    // The delete/undo pair, and the command channel the Live Preview asks through.
    removeEntry,
    restoreEntry,
    studioCommand,
    clearStudioCommand,
    // Focus mode runs the OTHER way down the same wire: this component publishes which
    // entry Aria is working on, and the Live Preview marks + locks that row.
    setActiveEntry,
    setStudioPhase,
  } = useAriaStudio();

  // The session's Aria CHAT model — the SAME per-draft choice the Studio header picker and
  // the builder's coach chat show; the composer's picker writes through this.
  const { modelId, selectModel } = useAriaModel({ draftId, cvData, updateCvData });
  // The GENERATION model — independent of the chat model above. A per-user
  // localStorage preference, defaulting to whatever the chat model is.
  const { genModelId, setGenModelId } = useGenerationModel(modelId);

  // The scan cost, priced at the SESSION's selected model tier (flagship scan costs more).
  const scanCost = costForActionTier('FIT_ANALYSIS', tierOf(cvData?.studioModelId)) ?? 10;
  // The prep analysis is priced at the LIGHT tier and always: /analysis/analyze takes no
  // model, so the session's flagship pick can't reach it and quoting the flagship rate
  // would over-charge on the label.
  const analysisCost = costForActionTier('FIT_ANALYSIS', 'light') ?? 10;

  // A session started from the rail already declared its kind, so it opens on that
  // kind's FIRST STEP — the mode chooser would be asking a question already answered.
  // Both openers below are `_opening`, so neither is ever persisted.
  const kindOpener =
    pendingKind === 'build'
      ? t('ariaStudio.chat.kindOpenerBuild')
      : pendingKind === 'tailor'
        ? t('ariaStudio.chat.kindOpenerTailor')
        : pendingKind === 'prep'
          ? t('ariaStudio.chat.kindOpenerPrep')
          : t(OPENER_KEY);

  // Is the PRE-DRAFT transcript this session's to read?
  //
  // Only when there is genuinely no draft in play. `LS_KEY` holds a conversation that has
  // nowhere else to live yet; a draft-backed session's belongs on the draft, in
  // coachChats.studio, and reading the shared key there is how the last analysis ended up
  // displayed — and then saved — under a CV's name.
  //
  // Three conditions, each covering a different way in:
  //   · pendingKind — a session declared from the rail starts clean by definition.
  //   · draftId     — available synchronously here: loadSession sets cvData BEFORE it
  //                   bumps sessionNonce, so the remounted chat already sees the draft.
  //   · loading     — the cold-refresh case, where a remembered draft is still being
  //                   fetched and draftId has not arrived yet (the provider seeds this
  //                   from ACTIVE_KEY, so it is true on the very first render).
  const ownsLocalTranscript = !pendingKind && !draftId && !loading;

  // The draft's OWN thread, in hand at mount for a session opened from the rail —
  // loadSession sets cvData before bumping sessionNonce.
  const savedThread =
    !pendingKind && draftId && Array.isArray(cvData?.coachChats?.studio)
      ? cvData.coachChats.studio
      : null;

  // Seeded here rather than in the rehydrate effect below, for the same reason the phase
  // is: an effect cannot run until after the first paint, so opening a saved CV painted
  // the WELCOME message first and swapped in the conversation a frame later. That swap is
  // the flicker. The effect still runs and still owns the cold-refresh path — it lands on
  // the identical array here, so React bails out of the re-render.
  const [messages, setMessages] = useState(() => {
    if (savedThread?.length) return savedThread;
    // A remembered draft is still being fetched, so we do not yet know whether this
    // session HAS a conversation. Opening with the welcome line and swapping it for the
    // thread a moment later is the flicker you get just by opening the Studio, so nothing
    // is said until the answer arrives. An empty chat for the length of a fetch is
    // honest; a wrong one is not. The effect below covers the draft that never comes.
    if (loading && !draftId) return [];

    const restored = ownsLocalTranscript ? loadSession() : [];

    // THE MODE CHOOSER SPEAKS FOR ITSELF.
    //
    // A cold start with no declared kind opens on the chooser — a card that already
    // carries an eyebrow, a title, the "I'll build it with you section by section" line
    // and the three steps. The welcome message sat directly above it saying the same
    // thing in prose, so the first thing a new user met was one idea told twice before
    // they could do anything about it.
    //
    // Kept for every session that DOES declare a kind (`kindOpenerBuild` and friends):
    // those open on a working step, not on an introduction, so the greeting is the only
    // thing framing what is about to happen.
    if (!pendingKind && !restored.length) return [];

    return [{ who: 'aria', text: kindOpener, _opening: true }, ...restored];
  });
  // Decided at MOUNT, not in an effect. A session opened from the rail already has its
  // draft — loadSession sets cvData before bumping sessionNonce — so waiting for an effect
  // to work out the phase meant painting one frame of the DEFAULT first. That default is
  // the mode chooser, which is why opening any saved CV flashed "create a CV / prepare me
  // for a job" before settling. Deriving it here means the first paint is already right.
  const [phase, setPhase] = useState(() => {
    if (pendingKind) return phaseForNewSession(pendingKind);
    if (ownsLocalTranscript) return derivePhase(loadSession());
    if (draftId) return derivePhase(cvData?.coachChats?.studio || [], cvData);
    // Still fetching a remembered draft. `ready` holds every card back until it lands, so
    // this value is never painted; it only has to be a phase.
    return 'mode';
  });

  // The remembered draft never arrived — deleted, or belonging to someone else, so the
  // provider cleared it. This is a cold start after all, and it needs the opening line
  // that was deliberately withheld above. Guarded on an EMPTY transcript, so it can never
  // speak over a session that has one.
  useEffect(() => {
    if (loading || draftId) return;
    // `pendingKind` for the same reason as above: with no kind declared this lands on the
    // mode chooser, which needs no introduction. Without this guard the effect would put
    // back the very message the initialiser just withheld.
    if (!pendingKind) return;
    setMessages((prev) =>
      prev.length ? prev : [{ who: 'aria', text: kindOpener, _opening: true }]
    );
  }, [loading, draftId, kindOpener, pendingKind]);

  // Publish the already-derived chat phase for sibling UI. The transcript remains the
  // source of truth; this merely prevents contextual chrome from guessing where Aria is.
  useEffect(() => {
    setStudioPhase?.(phase);
  }, [phase, setStudioPhase]);
  // The cold-start splash: the Studio opening on nothing in particular. It runs on a
  // fixed timer, so it must only ever be ARMED for a session that has nothing to wait for
  // — otherwise it outlives whatever it was covering and comes back on top of it.
  //
  // An ANALYSIS being opened is the case that broke: it unbinds the draft and clears the
  // pre-draft transcript, which is exactly the shape of a cold start, so the splash armed
  // itself. The analysis then loaded, its own cover came down, and the splash reappeared
  // OVER the finished analysis for the remainder of its two seconds.
  //
  // These are restoreTarget's two id sources spelled out rather than read off it, because
  // restoreTarget is declared below and a hook cannot be reordered around its neighbours
  // for a one-line read. Its third source — a `prepresult` marker in the pre-draft
  // transcript — needs no term here: a transcript holding one is not empty.
  const [openingStudio, setOpeningStudio] = useState(
    () =>
      !loading && !draftId && !pendingApplicationId && !applicationId && loadSession().length === 0
  );

  // A source handed over from a finished build ("now tailor it"). Kept in a ref because
  // the provider's copy is cleared immediately below — this session owns it from here.
  const preSourceRef = useRef(pendingSource);
  // A job to carry INTO a build — handed over exactly once by the provider and owned by
  // this session from here, for the same reason preSourceRef exists: the provider clears
  // its copy on the very next effect.
  const preJobRef = useRef(pendingJob);

  // WHICH analysis this session should be showing, decided once at mount. Two ways in:
  //
  //   · `pendingApplicationId` — the rail (or a deep link) handed one over. Nothing is on
  //     screen yet, so the conversation is REBUILT from the record.
  //   · a `prepresult` marker in the restored transcript — this is a refresh. The
  //     conversation came back on its own; only its subject needs re-attaching, because
  //     `prepApp` is component state and did not survive with it.
  //
  // Resolved in a lazy initialiser rather than inside the effect so that StrictMode's
  // double-invoke sees the same answer both times — see the note on the effect below.
  const [restoreTarget] = useState(() => {
    // Scanned only when the local transcript is this session's to read. A draft-backed
    // session must NEVER restore an analysis: a stale `prepresult` marker left in the
    // shared key by the last prep session was being taken as "restore this", which is
    // what set the orbit spinning over a CV nobody had asked an analysis about.
    const marker = ownsLocalTranscript
      ? [...loadSession()].reverse().find((m) => m?.who === 'prepresult')
      : null;
    return {
      id: pendingApplicationId || marker?.applicationId || applicationId || null,
      // Rebuild only when there is no transcript describing this analysis already. A
      // refresh HAS one, and replacing it would throw away the user's own history to say
      // the same thing back to them.
      rebuild: !marker,
    };
  });

  // The kind + source are consumed once — a refresh after this point re-derives from
  // markers, and a pre-selected source that was never used simply lapses.
  useEffect(() => {
    if (pendingKind) setPendingKind(null);
    if (pendingSource) setPendingSource(null);
    if (pendingApplicationId) setPendingApplicationId(null);
    if (pendingJob) setPendingJob(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!openingStudio) return undefined;
    const timer = setTimeout(() => setOpeningStudio(false), reduce ? 300 : 2000);
    return () => clearTimeout(timer);
  }, [openingStudio, reduce]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [working, setWorking] = useState(false); // tailor-start in flight
  const [reading, setReading] = useState(false); // keyword + brief-preview in flight
  const [scanning, setScanning] = useState(false); // scan or recompute in flight
  // WHICH of the two is in flight — for the two busy LABELS only. `scanning` stays the
  // "either is running" gate (ready, the composer, the thinking indicator), because both
  // ops should lock the stream; this only decides which button gets to say it's working,
  // so the FREE re-score can no longer make the PAID re-check look like it's running.
  const [scanKind, setScanKind] = useState(null); // null | 'recompute' | 'rescan'

  // ─── Prepare me for an interview ───
  //
  // A prep session runs a job analysis and binds no draft, so none of this lives on
  // cvData: the CV under analysis, the analysis itself, and the in-flight state of the
  // three things you can do with it.
  // { source: { draftCVId } | { resumeId }, title }. The id is kept in its own object
  // because it is spread STRAIGHT into the analyze request — a display title sitting
  // beside it would ride along into the payload as a phantom field.
  const [prepCv, setPrepCv] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  // Fetching a STORED analysis, which is a read — deliberately not `analyzing`, which
  // means "a charged analysis is running" and gates the entire card surface on it.
  // Seeded from restoreTarget rather than starting false. The effect that does the
  // restoring cannot run until AFTER the first paint, so starting false meant one frame
  // where nothing was loading and nothing had loaded — which rendered the opening welcome
  // message, then replaced it with the orbit a frame later. That flash is the "blinking
  // message" you see when you tap an analysis in Recents.
  const [restoringPrep, setRestoringPrep] = useState(() => !!restoreTarget.id);
  const [prepApp, setPrepApp] = useState(null);
  const [generatingCoverLetter, setGeneratingCoverLetter] = useState(false);
  const [coverLetterFreeRemaining, setCoverLetterFreeRemaining] = useState(0);
  // ─── Auto re-score plumbing (the silent path) ───
  //
  // A SILENT recompute deliberately does not touch `scanning`: that flag gates `ready`,
  // which unmounts every card in the stream. Fine for a button the user just pressed,
  // wrong for a background heal after a preview edit. These two refs are what let the
  // silent path stay out of React state entirely.
  //
  //   silentRecomputeRef — one silent recompute at a time. Two overlapping calls would
  //     race to write studioScan, and the loser could land an older snapshot.
  //   lastScoredSigRef   — the content signature as of the last SUCCESSFUL scan or
  //     recompute. The auto effect fires only when the live signature differs from it,
  //     which is also what stops it firing on mount (it is seeded to match).
  const silentRecomputeRef = useRef(false);
  const lastScoredSigRef = useRef(null);

  // Generic "step confirmed, moving on" beat — hides the current/next card behind a
  // short labeled thinking indicator instead of swapping cards instantly.
  const [transitionLabel, setTransitionLabel] = useState(null);
  const [pickBusyId, setPickBusyId] = useState(null);
  // Set while re-opening the job form to Edit an already-captured job.
  const [editingJob, setEditingJob] = useState(false);
  // Fix-loop transients. The CONVERSATION lives in `messages` (persisted); these are
  // in-flight flags only, so a refresh restores the thread and the phase, not a
  // half-finished network call.
  const [applyingFix, setApplyingFix] = useState(false);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [summaryWasReroll, setSummaryWasReroll] = useState(false);
  // Whether the build's job question has opened the capture form. Transient by design:
  // the ANSWER is a marker, so a refresh mid-typing returns to the question rather than
  // an empty form pretending to hold something.
  const [buildJobOpen, setBuildJobOpen] = useState(false);
  // Contact details on this CV that the account doesn't have yet. Session-only: "Not now"
  // just empties it, and the persisted refusal is settings.hideContactSavePrompt.
  const [contactSaveRows, setContactSaveRows] = useState([]);
  const [contactSaving, setContactSaving] = useState(false);
  // 'next' | 'field' | 'done' | null — which pinned-card action is in flight.
  const [roleBusy, setRoleBusy] = useState(null);
  // ARIA voice mode, stage 3: one call that builds the CV, opened from the section menu.
  // Offered only when the three-part engine is on (the server says so) and this browser can
  // record.
  const [buildCallOn, setBuildCallOn] = useState(false);
  const [buildCallOpen, setBuildCallOpen] = useState(false);
  // Whether the answer above is in yet. The New CV's first card waits for it, so the plan
  // card doesn't flash up and then swap for the call-or-chat opener.
  const [buildCallKnown, setBuildCallKnown] = useState(false);

  // The call-or-chat card on a New CV (call-first New CV, Dec 2026). It comes AFTER "How do
  // you want to start?": tapping Start fresh there sets 'fresh' and brings it up (GENIUS,
  // Dec 20 2026: "it needs to start after a user clicks start fresh"). Chat then starts the
  // typed build; Call starts it and opens the call over the chat.
  const [startChoice, setStartChoice] = useState(null);
  // Set when they left to buy call time from the opener, so the opener they come back to
  // can say they're set and offer Start call. Cleared the moment they pick either way.
  const [callIntent, setCallIntent] = useState(() => {
    try {
      return localStorage.getItem('arCallIntent');
    } catch {
      return null;
    }
  });
  const [cameBackPaid] = useState(
    () => new URLSearchParams(window.location.search).get('paid') === '1'
  );
  const { entitlement: walletEntitlement, displayCredits } = useAccountWallet(
    !!localStorage.getItem('token')
  );
  const [pinMessage, setPinMessage] = useState({ sortId: null, nonce: 0 });
  const [appliedReceipt, setAppliedReceipt] = useState(null);
  const [buildRoundNonce, setBuildRoundNonce] = useState(0);
  const [reviewHint, setReviewHint] = useState(null);
  // Generated skill suggestions awaiting a pick, or null. Transient: the ANSWER (what
  // was added) lives on the CV, so a refresh returns to the consent card rather than
  // showing suggestions the user never paid attention to.
  const [skillsData, setSkillsData] = useState(null);
  // The role whose bullets are being rewritten: { section, sortId, entry, rows }. Mirrors
  // the persisted studioPending — the rows are PAID output, so the pending copy is what
  // survives a refresh and this is just the render-time handle on it.
  const [rewriteTarget, setRewriteTarget] = useState(null);
  // Aria's project PROPOSALS, or null. Also PAID output, so the persisted studioPending
  // is the copy of record and this is the render-time handle on it.
  const [projectIdeas, setProjectIdeas] = useState(null);
  const [ideasBusy, setIdeasBusy] = useState(false);
  // One suggestion attempt per session for the FIX entry point, which fetches on mount.
  // Without this, a fetch that came back empty (or 403) would re-fire on every render —
  // a paid endpoint in a render loop.
  const ideasAskedRef = useRef(false);
  // Running total added via the free manual-entry loop this session. StudioChat
  // remounts on sessionNonce, so this resets per session automatically.
  const [manualSkillsAdded, setManualSkillsAdded] = useState(0);
  // The SAME two pieces of state again, for the FIX path. A session is only ever on one
  // phase at a time, so one pair could technically serve both — but the two flows CLOSE
  // differently (build advances to the section hub, a fix runs finishFix), and sharing the
  // counters is how a leftover build total ends up in a fix's receipt. Parallel and
  // explicitly separate: `skillsData`/`manualSkillsAdded` are build's, these are the fix's.
  // How many skills to look for. Shared by build and fix: a user who wants twenty
  // wants twenty in both places. A CEILING, clamped again server-side.
  const [skillCount, setSkillCount] = useState(SKILL_COUNT_DEFAULT);
  const [fixSkillsData, setFixSkillsData] = useState(null);
  const [fixSkillsAdded, setFixSkillsAdded] = useState(0);

  // Charged output must survive refresh until the user applies or explicitly discards it.
  const persistStudioPending = async (pending) => {
    updateCvData({ studioPending: pending });
    if (!draftId) return true;
    try {
      await CVService.saveDraft({ _id: draftId, studioPending: pending });
      return true;
    } catch (err) {
      console.error('Failed to persist pending Studio generation', err);
      toast.error(t('ariaStudio.chat.toast.saveFailed'));
      return false;
    }
  };

  useEffect(() => {
    const pending = cvData?.studioPending;
    // Skills generation is PAID on both tracks, so both rehydrate — into their OWN state,
    // routed by the same `workflow` flag derivePhase reads. Restoring into the wrong one
    // would put the user back on a consent card offering to sell them what they just
    // bought. A pending written before `workflow` existed is a build one.
    if (pending?.kind === 'skills') {
      if (pending.workflow === 'fix') setFixSkillsData(pending.data || null);
      else setSkillsData(pending.data || null);
    }

    if (pending?.kind === 'summary') {
      setSummaryDraft(pending.draft || '');
      setSummaryWasReroll(!!pending.wasReroll);
    }
    // Rewrite rows are a PAID result. Rehydrating them is what stops a refresh from
    // charging the user a second time for the same before/after list.
    if (pending?.kind === 'rewrite') setRewriteTarget(pending);
    // Same reasoning for the ideas: they cost a credit, so a refresh must return the
    // list the user already paid for rather than quietly buying it again.
    // Flag-gated with the phase resolution in studioFlow: with project ideas retired,
    // a pending saved before the switch must not repopulate the card.
    if (STUDIO_PROJECT_IDEAS_ENABLED && pending?.kind === 'projectideas') {
      setProjectIdeas(pending.ideas || []);
      ideasAskedRef.current = true;
    }
  }, [draftId, cvData?.studioPending]);

  const chatRef = useRef(null);

  // HOW TALL THIS SCROLLER ACTUALLY IS, published for whatever hangs inside it.
  //
  // The pinned card's body hangs off the top of this area and has to be bounded, or its
  // "Next role" / "Done with work history" row falls off the bottom and the user is left
  // with no visible way to move on. That bound used to be written in `vh` — and `vh` is
  // the wrong unit for it. The dock BELOW this scroller (the requirement bar, the
  // composer, the AI notice, the two call chips) is a real and variable slice of the
  // window that `vh` knows nothing about, so on a laptop at 100% the two decisions sat
  // behind the composer.
  //
  // A custom property rather than a prop: the card stays presentational and needs no idea
  // what it is mounted inside, and this is the one element whose box is the answer.
  // Skipped while the height reads zero (an unmounted or hidden moment, and jsdom), where
  // publishing it would collapse the very panel this exists to keep reachable.
  useEffect(() => {
    const el = chatRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const publish = () => {
      const h = el.clientHeight;
      if (h > 0) el.style.setProperty('--studio-chat-h', `${h}px`);
      else el.style.removeProperty('--studio-chat-h');
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const inputRef = useRef(null);
  // The docked slot the ACTIVE coach's composer portals into, so a focused-section input
  // stays pinned below the scroll instead of scrolling away with the messages. A callback
  // ref into state (not a plain ref) so SectionCoach re-renders and portals the moment the
  // slot is attached. See the dock in the render + SectionCoach's `dockNode`.
  const [coachDock, setCoachDock] = useState(null);

  // ONE FLOATING PANEL AT A TIME.
  //
  // The pinned entry card hangs over the top of the conversation and the requirement bar
  // rises from the bottom of it. Opened together on a phone they meet in the middle and
  // bury the question being answered. Each signal only ever CLOSES the other panel, never
  // opens it, so there is no way for the two to fight over who is showing.
  const [pinCollapse, setPinCollapse] = useState(0);
  const [barCollapse, setBarCollapse] = useState(0);
  const closePinnedCard = useCallback(() => setPinCollapse((n) => n + 1), []);
  const closeRequirementBar = useCallback(() => setBarCollapse((n) => n + 1), []);

  // WHICH FLOATING PANEL IS SHOWING. Both of them hang over the conversation — the pinned
  // BUILDING card drops down from the top of the scroll area, the requirement bar rises
  // from the dock — and while either is open the thread behind it is something you are
  // reading PAST, not reading. A backdrop says so; without one the two sheets sit on live
  // text and the eye keeps trying to finish the sentence underneath.
  const [barOpen, setBarOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const floatingOpen = barOpen || pinOpen;
  // One-shot guard for the localStorage → coachChats migration.
  const migratedRef = useRef(false);
  // Did this mount START a session (rail click), as opposed to OPENING an existing one?
  // Captured because `pendingKind` is consumed and nulled by an effect on mount, so by the
  // time the rehydration effect runs it is gone.
  const declaredKindRef = useRef(pendingKind);

  // DOM nodes for the plain typed/response bubbles, keyed by their `messages` index —
  // populated by the two bubble branches below. Cards/markers don't register here, so
  // a turn that's all cards (no free-form text yet) naturally falls through to the
  // bottom-scroll fallback in the effect below.
  const msgDomRef = useRef({});
  // Which messages are done "typing" and should render as plain static text — seeded
  // with the CURRENT length so nothing already on screen at mount replays, and bulk-
  // filled by the rehydrate effect so restored history never replays either.
  const revealedRef = useRef(new Set(messages.map((_, i) => i)));
  const prevMsgLenRef = useRef(messages.length);
  const turnAnchorIndexRef = useRef(0);
  // Set by the rehydrate effect right before it bulk-loads a returning session's saved
  // thread — that's a history LOAD, not a new turn, so it should land at the bottom
  // (the most recent point) instead of anchoring to the top of the oldest restored
  // message the way a live reply does.
  // True when the transcript on screen is restored history rather than a live turn, so
  // the scroll lands at the BOTTOM of it. Seeded for the mount-time restore above.
  const hydratingRef = useRef(!!savedThread?.length);

  // Anchors the view to the TOP of whatever just arrived — your own message when you
  // send it, then Aria's reply when it lands — rather than chasing every new line with
  // a scroll-to-bottom. Re-runs on the loading-state flags too (not just `messages`) so
  // the anchor holds steady through a turn's whole lifecycle instead of drifting once
  // the thinking indicator appears or clears.
  useEffect(() => {
    const el = chatRef.current;
    if (!el) return undefined;

    if (messages.length > prevMsgLenRef.current) {
      turnAnchorIndexRef.current = prevMsgLenRef.current;
    }
    prevMsgLenRef.current = messages.length;
    const landOnBottom = hydratingRef.current;
    hydratingRef.current = false;

    const behavior = reduce ? 'auto' : 'smooth';
    const doScroll = () => {
      const anchorNode = !landOnBottom && msgDomRef.current[turnAnchorIndexRef.current];
      if (anchorNode) {
        el.scrollTo({ top: Math.max(0, anchorNode.offsetTop - 12), behavior });
      } else {
        el.scrollTo({ top: el.scrollHeight, behavior: landOnBottom ? 'auto' : behavior });
      }
    };
    doScroll();
    const raf = requestAnimationFrame(doScroll); // catch entrance layout
    const settle = setTimeout(doScroll, 340); // after header slide / card mount settles
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, [messages, thinking, working, reading, transitionLabel, phase, editingJob, reduce]);

  const advance = (fn, label, delay = 700) => {
    setTransitionLabel(label);
    setTimeout(() => {
      setTransitionLabel(null);
      fn();
    }, delay);
  };

  // Rehydrate the flow from the draft's saved thread once one is loaded from the
  // backend (a returning session). Only runs when we have a draft AND nothing local.
  useEffect(() => {
    if (!draftId) return;
    const saved = cvData?.coachChats?.studio;
    if (!Array.isArray(saved) || !saved.length) {
      // A bound build draft with NO conversation is, in practice, one whose thread was
      // just repaired (lib/studioThread) — the analysis that had overwritten it has been
      // taken off. Falling through to the default phase would put the mode chooser in
      // front of a CV that plainly already exists; the roadmap is the honest landing,
      // and it reads its section status from the DOCUMENT, so it is accurate with no
      // transcript at all.
      //
      // Not for a session started from the rail: startBuild binds its draft mid-flow
      // without remounting the chat, so this effect fires while a build is already
      // underway and would drag it back to the roadmap.
      if (!declaredKindRef.current) setPhase(derivePhase([], cvData));
      return;
    }
    setMessages((prev) => {
      const localPersisted = prev.filter((m) => !m._opening);
      // "Local wins" is for ONE case: an intake conversation that began before any draft
      // existed and created one mid-flow. That is precisely what `ownsLocalTranscript`
      // describes, so it is the condition — not "there happen to be messages in memory",
      // which is how a stale analysis transcript held the floor here and was then written
      // over the draft's real thread by the migration below.
      //
      // A session that arrived already bound to a draft has no intake to protect: the
      // draft is the authority on its own history.
      if (localPersisted.length && ownsLocalTranscript) return prev;
      migratedRef.current = true; // came FROM the backend — don't migrate back over it
      setPhase(derivePhase(saved, cvData));
      hydratingRef.current = true; // land the scroll at the bottom, not the top of history
      for (let idx = 0; idx < saved.length; idx += 1) revealedRef.current.add(idx); // no typewriter replay
      return saved;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);

  // Persistence. Before a draft exists the transcript lives in localStorage; the moment
  // `draftId` goes live it migrates ONCE into coachChats.studio and the context's
  // debounced autosave becomes the sole writer (localStorage is cleared and never
  // written again). The Phase-0 TODO is retired here.
  useEffect(() => {
    // While the remembered draft is still being fetched we don't yet know the real
    // thread — writing now would clobber localStorage with an empty transcript.
    if (loading) return;
    const persisted = messages.filter((m) => !m._opening);

    if (!draftId) {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(persisted));
      } catch (err) {
        console.error('Failed to persist Aria Studio session:', err);
      }
      return;
    }

    if (!migratedRef.current) {
      migratedRef.current = true;
      try {
        localStorage.removeItem(LS_KEY);
      } catch {
        /* storage unavailable — nothing to clean up */
      }
    }

    // Echo guard: only write when the thread actually differs from what's on the draft,
    // so this effect can't ping-pong with the context autosave.
    if (JSON.stringify(cvData?.coachChats?.studio || []) !== JSON.stringify(persisted)) {
      updateCvData({ coachChats: { studio: persisted } });
    }
    // cvData is read only to skip echo writes; depending on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, draftId, loading]);

  const push = (...msgs) => setMessages((m) => [...m, ...msgs]);

  const finishAppliedReceipt = () => {
    if (!appliedReceipt) return;
    const landed = appliedReceipt;
    setPinMessage((previous) => ({
      sortId: landed.sortId,
      nonce: previous.nonce + 1,
    }));
    setAppliedReceipt(null);
    try {
      if (!localStorage.getItem('ariaStudio:review-hint-seen')) setReviewHint(landed);
    } catch {
      setReviewHint(landed);
    }
  };

  const dismissReviewHint = () => {
    setReviewHint(null);
    try {
      localStorage.setItem('ariaStudio:review-hint-seen', '1');
    } catch {
      /* storage unavailable — the hint may appear again in a later session */
    }
  };

  // The pinned role, resolved from the marker against the LIVE draft. Null when the
  // entry has been deleted elsewhere — the effect below then clears the stale pin, so
  // the card can never sit there collecting input that lands nowhere.
  const pinnedEntry = resolvePinnedEntry(messages, cvData);
  const pinnedSectionRaw = pinnedSection(messages);
  const pinnedSectionKey = pinnedSectionRaw || 'experience';
  // Aria's bullets become copyable ONE BY ONE while a role or a project is pinned —
  // there, a list from her is a set of example answers the user is meant to reuse.
  // Read from the un-defaulted value on purpose: `pinnedSectionKey` falls back to
  // 'experience' when nothing is pinned at all, which would turn the control on across
  // the whole app.
  const bulletCopy = pinnedSectionRaw === 'experience' || pinnedSectionRaw === 'project';
  // Does this interview offer a way out? Read from the pin's own marker, so it is fixed
  // for the life of the interview and survives a refresh. Gates BOTH surfaces that can
  // cancel — the pinned card's control and the preview panel's — so the rule cannot be
  // walked around by cancelling from the other one.
  const pinCanCancel = pinCancellable(messages, cvData);
  // The project type: the PERSISTED entry field first, then this thread's marker. The
  // entry is what a tailored project (cloned, so no marker) and an "Edit with Aria"
  // interview have, and it's what the backend now reads too — so resolving it this way
  // is what makes them skip the type chip instead of being asked something Aria knows.
  const pinnedType = pinnedEntry
    ? resolveProjectType(pinnedEntry, messages, pinnedEntry._sortId)
    : null;

  const pinnedStage = roleStage(pinnedEntry, pinnedSectionKey, { typePicked: !!pinnedType });

  // The handoff into a project's achievements interview, framed by the project TYPE.
  //
  // This used to be a near-clone of the ROLE line — "tell me what you did on X… separate
  // different things with full stops" — which was wrong twice over. A project is not a
  // list of activities, so inviting one fights the backend's own designed funnel (what it
  // does → your specific role → tech → outcome); and the three types genuinely open on
  // different questions. The type already shapes Aria's follow-ups and the final bullets;
  // it should shape the first sentence too, not appear only from the second.
  //
  // Falls back to the neutral line when the type is unknown (an older entry, or a project
  // created outside the type chip) — never guesses one.
  const projectAchievementsOpener = (title, type) => {
    const name = (title || '').trim() || t('ariaStudio.chat.itFallback');
    const key = ['course', 'personal', 'work'].includes(type) ? type : 'neutral';
    return t(`ariaStudio.chat.nextLine.projectOpener.${key}`, { title: name });
  };

  // THE QUESTION ARIA IS WAITING ON, for an entry that has reached the achievements stage.
  //
  // Extracted because it is now asked from two places: once when the form is saved and the
  // interview opens, and again whenever the role or company is corrected underneath it —
  // where an acknowledgement on its own left the user looking at a reply with no question
  // in it, and the only copy of the question scrolled off the top.
  //
  // THE ROLE OPENER KNOWS WHETHER THERE IS A JOB TO AIM AT.
  //
  // One line served both cases, so a CV being built against a pasted posting opened on
  // exactly the same sentence as one being built against nothing — and the checklist that
  // had just appeared under the composer had nothing anywhere in the conversation saying
  // why it was there.
  //
  // The targeted line deliberately does NOT recite the requirements. The pre-flight card
  // renders directly beneath it and already names three of them, tappable; saying them
  // twice in two shapes is how a first screen stops being read. What it adds is the one
  // thing that card cannot: that Aria is holding the posting against the answer HERSELF,
  // so the user should describe what actually happened rather than write toward the
  // advert. That instruction is the whole defence against a tailored interview turning
  // into a fabricated one.
  //
  // Falls back to the neutral line whenever the posting cannot be NAMED — an unnamed
  // "the posting" reads as a bluff, and the generic opener is not wrong, just unaimed.
  const targetJobName = () => {
    const target = cvData?.targetJob;
    if (!target) return '';
    const posted = !!String(target.description || '').trim() || !!target.brief;
    if (!posted) return '';
    return String(target.brief?.role || target.title || '').trim();
  };

  const achievementsAsk = (entry, sectionKey, type) => {
    if (sectionKey === 'project') return projectAchievementsOpener(entry?.title, type);
    const company = entry?.company || t('ariaStudio.chat.thisJobFallback');
    const target = targetJobName();
    return target
      ? t('ariaStudio.chat.nextLine.achievementsRoleTargeted', { company, target })
      : t('ariaStudio.chat.nextLine.achievementsRole', { company });
  };

  // The pinned status card duplicates the combined capture card's own fields while an
  // experience/project entry is still on the type-chip or form stage — showing both at
  // once is redundant. It appears once the entry moves past the form (Save clicked),
  // where it earns its keep tracking achievements. Education's form is the whole
  // entry — no achievements stage follows it — so it keeps showing from the start.
  const showPinnedEntryCard =
    !!pinnedEntry &&
    (pinnedSectionKey === 'education' ||
      pinnedStage === 'achievements' ||
      pinnedStage === 'complete');

  // Career stage — same "Where are you in your career?" question as the CV builder's
  // build-with, picked once and carried across every role for this Studio session.
  // Persisted on the draft (not local-only) so a reload/session-resume doesn't silently
  // fall back to backend inference (which defaults to "experienced" once any real job
  // title/company exists).
  // Keep the just-picked stage locally as well as on the draft. The first focused
  // coaching turn can begin before the provider's draft mirror has re-rendered.
  const [pickedCareerStage, setPickedCareerStage] = useState(null);
  const careerStage = pickedCareerStage || cvData?.careerStage || null;
  const setCareerStage = async (stage) => {
    const previous = careerStage;
    setPickedCareerStage(stage);
    updateCvData({ careerStage: stage });
    if (draftId) {
      try {
        await CVService.saveDraft({ _id: draftId, careerStage: stage });
      } catch (err) {
        console.error('Failed to save career stage', err);
        setPickedCareerStage(previous);
        updateCvData({ careerStage: previous });
        toast.error(t('ariaStudio.chat.toast.saveFailed'));
        return false;
      }
    }
    return true;
  };

  // ─── Commanded deletes (the Live Preview's Remove) ───
  //
  // The preview REQUESTS; this owns the consequences, because the ORDER is the whole
  // point. Teardown markers are pushed BEFORE removeEntry mutates cvData, so by the time
  // the self-heal effect below re-runs there is no pin left to heal and its `if (!sortId)
  // return` short-circuits — no duplicate "pin cleared" line, and no race with the save.
  //
  // A deliberate delete and an entry that vanished from another tab are different events
  // and read differently: this one is silent about the pin (the user just deleted the
  // thing; being told it's gone is noise) and offers UNDO. The self-heal stays as the
  // backstop for the genuinely surprising case.
  //
  // ─── Commanded "Edit with Aria" (the Live Preview's ✎ → Aria) ───
  //
  // Same channel, same discipline — the preview may not pin an entry or open an interview
  // itself, because both are transcript/phase changes and this component owns those. The
  // branch below is the TAIL of an existing entry point in each session kind: build
  // reuses startEntry's pin-and-go (minus the create, since the entry exists), and tailor
  // reuses startInterview. BOTH are the conversational route — Aria asks about the entry
  // and only generates bullets at the end, once the user picks a count. "Edit with Aria"
  // means the interview, so nothing here generates anything on arrival: the rewrite card
  // stays where it was chosen deliberately, from Fix → pick an entry.
  //
  // ─── Commanded "Suggest skills with Aria" (the Live Preview's skills section) ───
  //
  // The one command with no sortId — a skill is addressed by NAME, and this asks about the
  // SECTION rather than a row. That null is why both branches above are gated on their own
  // `type` rather than on the presence of a sortId: a section-level command must not fall
  // into an entry-level one.
  //
  // It routes rather than generates, for the same reason as the rest of this effect: the
  // consent step, the price and the phase belong to the chat. Each session kind lands on
  // the skills flow it already has — build:skills for a build, the fix:skills flow for a
  // tailor — so there is no third skills path to keep in step with the other two.
  useEffect(() => {
    if (!studioCommand) return;

    if (studioCommand.type === 'editWithAria') {
      const { section, sortId } = studioCommand;
      // Education can't get here — the row doesn't offer the choice — but the guard is
      // load-bearing anyway: ENTRY_SOURCE has no education key, so a pinrole/rewrite on a
      // degree would strand the user on a phase with nothing behind it. No-op, but STILL
      // clear, or the command sticks and blocks the next one.
      if (!sortId || section === 'education') {
        clearStudioCommand?.();
        return;
      }
      // The entry is looked up for its LABELS only (Aria names the entry she's asking
      // about); the sortId remains the identity everything else resolves by.
      const list = section === 'project' ? cvData?.projects : cvData?.experience;
      const entry = (list || []).find((e) => e._sortId === sortId);

      if (cvData?.studioKind === 'build') {
        // The tail of startEntry: this entry already exists, so pin it and drop into its
        // field capture. Field-by-field, exactly as if Aria had just created it.
        // Always cancellable — this pin exists because the user pressed "Edit with Aria"
        // on a row they picked, which is the clearest possible statement of intent, and
        // the entry already exists so leaving cannot empty the section.
        push({ who: 'pinrole', sortId, section, cancellable: true });
        setPhase(`build:${section}`);
        // ...but unlike startEntry's own callers (enterSection, nextEntry), which each
        // follow the pin with an opener, arriving from the preview's ✎ is the one route
        // into a pin the user did not walk to conversationally. Without a line Aria pins
        // a card and goes silent on a half-finished entry the user has to re-read to
        // place. So name the entry and say what's being picked up — matched to where
        // this entry actually stopped, since "Edit with Aria" can land on any stage.
        const stage = roleStage(entry, section, {
          typePicked: !!(entry && resolveProjectType(entry, messages, sortId)),
        });
        const title =
          entry?.title?.trim() ||
          entry?.company?.trim() ||
          t(
            section === 'project' ? 'ariaStudio.chat.itFallback' : 'ariaStudio.chat.thisJobFallback'
          );
        // Declared below but only ever CALLED from an effect, by which point the whole
        // component body has run — same shape as startInterview just below.
        // eslint-disable-next-line no-use-before-define
        ariaSays(
          stage === 'complete'
            ? t('ariaStudio.chat.editWithAria.complete', { title })
            : stage === 'achievements'
              ? t(`ariaStudio.chat.editWithAria.achievements.${section}`, { title })
              : stage === 'form'
                ? t('ariaStudio.chat.editWithAria.form', { title })
                : t(`ariaStudio.chat.editWithAria.type.${section}`, { title })
        );
      } else {
        // The INTERVIEW, not the rewrite. Aria asks about this entry — guided by its
        // type and the session's career stage — and bullets are only generated at the
        // end, once the user picks a count. Nothing is charged on arrival.
        //
        // `section` is the command's own token ('experience' | 'project'), already the
        // focusSection vocabulary, and startInterview treats the caller's entry.section
        // as authoritative — so a PROJECT is interviewed as a project even though no fix
        // is open here to read the section off.
        //
        // Declared below, but only ever CALLED from an effect — by which point the whole
        // component body has run, so the binding is initialised. Same shape as every
        // other handler here; hoisting it above the effect would move ~40 lines of the
        // fix loop away from the rest of it.
        // eslint-disable-next-line no-use-before-define
        startInterview({ section, sortId, title: entry?.title, company: entry?.company });
      }
      clearStudioCommand?.();
      return;
    }

    // The CROSS-HISTORY HUNT, started from a gap chip. Unlike every other command here it
    // addresses no entry: the whole point is that it looks EVERYWHERE, so the requirement
    // travels in `payload` instead of section/sortId.
    if (studioCommand.type === 'proveSkill') {
      const { requirementId, name } = studioCommand.payload || {};
      if (requirementId) {
        // eslint-disable-next-line no-use-before-define
        startHunt(requirementId, name);
      }
      clearStudioCommand?.();
      return;
    }

    if (studioCommand.type === 'suggestSkills') {
      if (cvData?.studioKind === 'build') {
        // Enter build:skills as if it had just been reached from the section hub. Both
        // pieces of build-skills state are reset for the reason handleFix resets the fix
        // pair: leftovers would open the card mid-flow — straight on 'card' phase showing
        // suggestions from an earlier visit, or Done landing a receipt counting skills
        // added before this one. (A persisted studioPending is deliberately left alone:
        // it is PAID output, and discarding it here would throw away something bought.)
        setSkillsData(null);
        setManualSkillsAdded(0);
        setPhase('build:skills');
      } else {
        // The TAILOR route goes through handleFix, not around it. It already pushes the
        // fixstart{mode:'skills'} marker, resets fixSkillsData/fixSkillsAdded, says the
        // intro line and sets fix:skills — so calling it is what guarantees this entry
        // point and tapping Fix on the skills row can never drift apart.
        //
        // No scan is required: the generation grounds on the CV and the target job, and
        // the gaps are context. Read off the live snapshot when there IS one, so arriving
        // here after a scan is indistinguishable from arriving from the breakdown.
        const row = cvData?.studioScan?.sections?.find((s) => s.key === 'skills');
        // Declared below, called only from this effect — the component body has already
        // run by then. Same shape (and same suppression) as startInterview above.
        // eslint-disable-next-line no-use-before-define
        handleFix({
          key: 'skills',
          label: row?.label || t('ariaStudio.studioFlow.sections.skills'),
          missingKeywords: row?.missingKeywords || [],
        });
      }
      clearStudioCommand?.();
      return;
    }

    if (studioCommand.type === 'draftSummary') {
      if (cvData?.studioKind === 'build') {
        // Enter build:summary as if it had just been reached from the section hub, which
        // is what cancelFix and the applied-summary path both leave behind: an empty draft
        // and no reroll flag. Leftovers would open the card on someone ELSE's sentence —
        // showing a draft from an earlier visit as though it had just been written, with
        // "Try another angle" already spent. (The persisted studioPending is deliberately
        // left alone: it is PAID output, and discarding it here would throw away something
        // bought — same call the skills branch makes above.)
        setSummaryDraft('');
        setSummaryWasReroll(false);
        setPhase('build:summary');
      } else {
        // The TAILOR route goes through handleFix, not around it. Its summary branch
        // already says the fixSummary intro and sets fix:summary, so calling it is what
        // guarantees this entry point and tapping Fix on the summary row can never drift
        // apart. No scan is required — the rewrite grounds on the CV and the target job,
        // and the gaps are context — so the row is read off the live snapshot when there
        // IS one and an empty list stands in when there isn't.
        const row = cvData?.studioScan?.sections?.find((s) => s.key === 'summary');
        // Declared below, called only from this effect — the component body has already
        // run by then. Same shape (and same suppression) as startInterview above.
        // eslint-disable-next-line no-use-before-define
        handleFix({
          key: 'summary',
          label: row?.label || t('ariaStudio.studioFlow.sections.summary'),
          missingKeywords: row?.missingKeywords || [],
        });
      }
      // The CAREER STAGE needs nothing here. SummaryFixCard hides its stage chips whenever
      // `careerStage` is set, and that flows from cvData.careerStage — so a session that
      // stored one goes straight to "ready to write" and Aria never re-asks. A draft with
      // no stored stage (an older CV) gets the chips, which is the correct fallback rather
      // than a guess.
      clearStudioCommand?.();
      return;
    }

    if (studioCommand.type === 'cancelFocus') {
      clearStudioCommand?.();
      // The panel never tears this down itself — one owner of the ordering, or the entry
      // can leave cvData before the pin that points at it is closed.
      // eslint-disable-next-line no-use-before-define
      requestCancelFocus();
      return;
    }

    if (studioCommand.type === 'addEntry') {
      const { section } = studioCommand;
      clearStudioCommand?.();
      // Build track only (tailor is disabled). enterSection creates a fresh entry, pins it
      // and drops into the from-scratch interview (type chip → capture → bullets). On
      // finish, Phase 1's completeness-aware finishSection lands it back on the finish card.
      // forceCancellable: the user pressed "+ Add" themselves, so this interview always
      // has a way out — even when it is the section's first entry, which Aria opening the
      // same section conversationally would not have.
      // eslint-disable-next-line no-use-before-define
      if (cvData?.studioKind === 'build') enterSection(section, { forceCancellable: true });
      return;
    }

    if (studioCommand.type !== 'deleteEntry') return;
    const { section, sortId } = studioCommand;
    let cancelled = false;

    (async () => {
      try {
        // 1. Tear down whatever is FOCUSED on this entry, first.
        if (sortId && sortId === pinnedSortId(messages)) {
          push({ who: 'unpinrole' });
          // Only leave a build:<section> screen if it's THIS entry's — a pin can be open
          // while the user is elsewhere, and yanking them to the hub would be wrong.
          if (String(phase).startsWith('build:') && phase === `build:${pinnedSection(messages)}`) {
            setPhase('build:sections');
          }
        } else if (sortId && openFix(messages)?.entry?.sortId === sortId) {
          // An open coach session pointed at this entry: close it cleanly and go back to
          // the breakdown. Its in-flight turn (if any) 404s — SectionCoach handles that.
          push({ who: 'fixend' });
          setPhase('results');
        }

        // 2. Then the delete itself, with the index so undo can put it back in place.
        const { ok, removed, index } = (await removeEntry?.(section, sortId)) || {};
        if (cancelled || !ok || !removed) return;

        // 3. Undo is the safety net that lets the confirm stay lightweight. restoreEntry
        //    keeps the original _sortId, so transcript markers still resolve afterwards.
        toast(t('ariaStudio.livePreview.entryRemoved'), {
          action: {
            label: t('ariaStudio.livePreview.undo'),
            onClick: () => restoreEntry?.(section, removed, index),
          },
        });
      } finally {
        // Always clear, even on a failed/rejected delete — a stuck command would block
        // the next one (the effect is keyed on the payload, and a repeat of the same
        // entry only differs by nonce).
        if (!cancelled) clearStudioCommand?.();
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioCommand]);

  // Self-clear a pin whose entry has gone — deleted in the CV builder, or in another tab.
  // Without this the card would keep accepting answers for a role that no longer exists.
  //
  // NOT the path a preview delete takes: that one is commanded (above) and has already
  // pushed its own unpinrole, so `pinnedSortId` is null here and this returns immediately.
  useEffect(() => {
    if (loading || !cvData) return;
    const sortId = pinnedSortId(messages);
    if (!sortId) return;
    const section = pinnedSection(messages) || 'experience';
    const list = SECTION_LIST[section] || 'experience';
    const exists = (cvData[list] || []).some((e) => e._sortId === sortId);
    if (exists) return;
    push(
      { who: 'unpinrole' },
      {
        who: 'aria',
        text: t('ariaStudio.chat.pinCleared'),
      }
    );
    setPhase('build:sections');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cvData?.experience, cvData?.projects, cvData?.education, loading]);

  // Aria says something, after a short beat, so her turns feel spoken rather than dumped.
  const ariaSays = (text, delay = 600) => {
    setThinking(true);
    setTimeout(() => {
      setThinking(false);
      push({ who: 'aria', text });
    }, delay);
  };

  // ─── Step 1: mode ───
  // Declared above pickMode because pickMode calls it: the prep track's other handlers
  // live further down with the rest of the track, but this one is its entry point.
  const startPrep = () => {
    push({ who: 'prepstart' });
    setPhase('prep:cv');
  };

  const pickMode = (mode) => {
    push({ who: 'modepick', mode });
    // Build goes to the SAME roadmap the rail's "New CV" opens — one build entry point,
    // reached two ways. Prep works the same way: one track, two doors.
    if (mode === 'build') {
      setPhase('build:roadmap');
      ariaSays(t('ariaStudio.chat.pickModeBuild'));
      return;
    }
    if (mode === 'prep') {
      startPrep();
      ariaSays(t('ariaStudio.chat.pickModePrep'));
      return;
    }
    setPhase('job');
    ariaSays(t('ariaStudio.chat.pickModeTailor'));
  };

  // ─── Step 2: the job → read it (keywords + Role Brief) with NOTHING created yet ───
  // Both reads run in parallel under one indicator: the free deterministic keyword pass
  // and the AI brief. Either can fail independently without blocking the other — the
  // keywords still give Aria something to say if the brief comes back null.
  const captureJob = async ({ jobTitle, jobDescription, jdSource }) => {
    setEditingJob(false);
    setReading(true);

    const [keywords, brief] = await Promise.all([
      (async () => {
        try {
          const data = await CVService.getJobKeywords({ description: jobDescription });
          // Stay free: if the backend ever flags a charge, ignore the keywords.
          if (data?.charged || !Array.isArray(data?.keywords)) return [];
          return data.keywords
            .slice()
            .sort(
              (a, b) =>
                (b.importance === 'must_have' ? 1 : 0) - (a.importance === 'must_have' ? 1 : 0)
            )
            .map((x) => x.name)
            .filter(Boolean)
            .slice(0, 3);
        } catch {
          return [];
        }
      })(),
      (async () => {
        try {
          const res = await CVService.studioBriefPreview({
            jobTitle,
            jobDescription,
            model: modelId,
          });
          return res?.brief || null;
        } catch (err) {
          console.error('brief-preview failed', err);
          return null;
        }
      })(),
    ]);

    setReading(false);
    push({ who: 'jobcard', jobTitle, jobDescription, keywords, brief, jdSource });
    setPhase('brief');
    ariaSays(
      brief ? t('ariaStudio.chat.captureJobWithBrief') : t('ariaStudio.chat.captureJobNoBrief')
    );
  };

  // ─── Step 4: pick a CV → clone, carrying the CONFIRMED brief ───
  const pickCv = async (draft) => {
    if (working) return;
    setPickBusyId(draft._id);
    setWorking(true);

    const job = [...messages].reverse().find((m) => m.who === 'jobcard');
    if (!job) {
      setWorking(false);
      setPickBusyId(null);
      return;
    }

    try {
      const res = await CVService.studioTailorStart({
        sourceDraftId: draft._id,
        jobTitle: job.jobTitle,
        jobDescription: job.jobDescription,
        // The read the user already confirmed — persisted as-is, so the backend
        // doesn't re-extract and any correction they made survives.
        brief: job.brief || undefined,
        model: modelId,
        jdSource: job.jdSource,
      });

      // Bind the provider to the new copy — this is what makes `draftId` go live and
      // hands persistence over to the context autosave.
      if (res?.draft) setCvData(res.draft);

      push(
        {
          who: 'cvpick',
          sourceTitle: draft.title || t('ariaStudio.cvPicker.untitledCv'),
          sourceId: draft._id,
        },
        {
          who: 'tailored',
          draftId: res?.draftId,
          title: res?.title,
          brief: res?.brief || null,
          jobTitle: job.jobTitle,
        }
      );
      setPhase('scanoffer');
      ariaSays(t('ariaStudio.chat.tailorStartDone'));
    } catch (err) {
      if (err?.response?.status === 402 && err?.response?.data?.code === 'NEED_AGENT_SUB') {
        onPaywall?.();
        return;
      }
      console.error('tailor-start failed', err);
      push({
        who: 'aria',
        text: t('ariaStudio.chat.tailorStartFailed'),
      });
    } finally {
      setWorking(false);
      setPickBusyId(null);
    }
  };

  // ─── Step 3: confirm Aria's read ───
  const confirmBrief = () => {
    advance(() => {
      push({ who: 'briefcard', confirmed: true });
      setPhase('cv');
      // Handed over from a finished build — the source is already decided, so skip the
      // picker and say which CV is being used rather than asking a question with one
      // obvious answer. The user can still pick another from the card if it's wrong.
      const pre = preSourceRef.current;
      if (pre?.id) {
        ariaSays(t('ariaStudio.chat.confirmBriefWithSource', { title: pre.title }));
        setTimeout(() => pickCv({ _id: pre.id, title: pre.title }), 700);
        return;
      }
      ariaSays(t('ariaStudio.chat.confirmBriefNoSource'));
    }, t('ariaStudio.chat.thinking.savingBrief'));
  };

  // Edit re-opens the job form so the JD can be corrected and re-previewed. Nothing has
  // been created at this point, so correcting costs nothing and leaves no orphan copy.
  const editBrief = () => {
    setEditingJob(true);
    setPhase('job');
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Prepare me for an interview
  //
  // A job analysis, run in the chat. It creates an Application, never a DraftCV — a
  // document only exists here if the user asks for one at the end.
  //
  // The CV comes first, then the job: someone who has just chosen "prepare me" already
  // knows which CV they mean, and asking for the JD first would make them find a file
  // while holding a posting in their head.
  // ─────────────────────────────────────────────────────────────────────────────

  // The analyze response and a fetched Application carry the same facts under different
  // ids. Normalised on the way in so nothing downstream has to know which one it got.
  const shapePrepApp = (raw, fallbackId = null) => ({
    ...raw,
    applicationId: raw?.applicationId || raw?._id || fallbackId,
  });

  // The free daily cover letter is only knowable from the wallet, and quoting a price for
  // something that is free today is a small lie. Best-effort: a failure just means the
  // letter is quoted at full price, which is the safe direction to be wrong in.
  const refreshCoverLetterAllowance = async () => {
    try {
      const { data } = await api.get('/billing/balance');
      if (typeof data?.coverLetterFreeRemaining === 'number') {
        setCoverLetterFreeRemaining(data.coverLetterFreeRemaining);
      }
    } catch {
      /* quoted at full price — never blocks the flow */
    }
  };

  // Step 1a: a CV already on the profile.
  const prepPickSavedCv = (draft) => {
    if (analyzing) return;
    const title = draft.title || t('ariaStudio.cvPicker.untitledCv');
    setPrepCv({ source: { draftCVId: draft._id }, title });
    push({ who: 'prepcv', title });
    setPhase('prep:job');
    ariaSays(t('ariaStudio.chat.prep.gotCv', { title }));
  };

  // Step 1b: a CV that isn't on the profile yet. /resumes/upload only extracts text — no
  // CV is created and nothing is charged, so an upload here costs exactly as much as
  // picking a saved one.
  const prepUploadedCv = (resume) => {
    if (!resume?._id) {
      toast.error(t('ariaStudio.chat.prep.uploadFailed'));
      return;
    }
    const title = resume.fileName || resume.originalName || t('ariaStudio.chat.prep.uploadedCv');
    setPrepCv({ source: { resumeId: resume._id }, title });
    push({ who: 'prepcv', title });
    setPhase('prep:job');
    ariaSays(t('ariaStudio.chat.prep.gotCv', { title }));
  };

  // Step 2: the job, then the analysis. One beat, not two — the extract exists only to
  // give the analysis something to point at, and pausing to announce it would be
  // narrating our own plumbing.
  const prepCaptureJob = async ({ jobTitle, jobDescription, jobId }) => {
    if (!prepCv || analyzing) return;
    setAnalyzing(true);
    push({ who: 'prepjob', jobTitle, jobDescription });
    try {
      // A job read from a link is ALREADY a Job record — re-extracting it would scrape
      // the same posting a second time and leave a duplicate behind.
      const job = jobId
        ? { _id: jobId, title: jobTitle }
        : await CVService.extractJob({ description: jobDescription, title: jobTitle });

      const result = await CVService.analyzeFit({ jobId: job._id, ...prepCv.source });
      const app = shapePrepApp(result);
      setPrepApp(app);
      setApplicationId(app.applicationId);
      if (typeof result.remainingCredits === 'number') {
        window.dispatchEvent(
          new CustomEvent('credit_updated', { detail: result.remainingCredits })
        );
      }
      push({
        who: 'prepresult',
        applicationId: app.applicationId,
        jobTitle: result.job?.title || jobTitle,
        company: result.job?.company || '',
      });
      setPhase('prep:results');
      refreshCoverLetterAllowance();
      ariaSays(t('ariaStudio.chat.prep.analysisDone', { score: Math.round(result.fitScore ?? 0) }));
    } catch (err) {
      const code = err?.response?.data?.code;
      if (err?.response?.status === 403 && code === 'INSUFFICIENT_CREDITS') {
        push({ who: 'aria', text: t('ariaStudio.chat.prep.insufficientCredits') });
      } else if (err?.response?.status === 503 && code === 'AI_UNAVAILABLE') {
        push({ who: 'aria', text: t('ariaStudio.chat.prep.aiUnavailable') });
      } else {
        console.error('analysis failed', err);
        push({ who: 'aria', text: t('ariaStudio.chat.prep.analysisFailed') });
      }
      // Back to the job form with what they typed still in it. Nothing was charged: the
      // analysis is the only paid step and it did not complete.
      setPhase('prep:job');
    } finally {
      setAnalyzing(false);
    }
  };

  // ─── The two things worth doing with an analysis ───

  // 1. The letter. `model` is the Standard | Pro pick from the card.
  const prepCoverLetter = async (model) => {
    const id = prepApp?.applicationId;
    if (!id || generatingCoverLetter) return;
    setGeneratingCoverLetter(true);
    try {
      const data = await CVService.generateCoverLetter(id, model);
      setPrepApp((previous) => ({ ...previous, ...data }));
      if (typeof data.remainingCredits === 'number') {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: data.remainingCredits }));
      }
      if (typeof data.coverLetterFreeRemaining === 'number') {
        setCoverLetterFreeRemaining(data.coverLetterFreeRemaining);
      }
      const warnings = data.coverLetterWarnings || [];
      if (warnings.length > 0) {
        // Surfaced immediately so the letter is checked before it is sent. Non-blocking —
        // the letter is written and saved either way.
        toast.warning(t('dashboard.toasts.coverLetterWarning', { count: warnings.length }), {
          duration: 8000,
        });
      }
      ariaSays(t('ariaStudio.chat.prep.coverLetterDone'));
    } catch (err) {
      const code = err?.response?.data?.code;
      toast.error(
        code === 'INSUFFICIENT_CREDITS'
          ? t('ariaStudio.chat.prep.insufficientCredits')
          : t('dashboard.toasts.coverLetterFailed')
      );
    } finally {
      setGeneratingCoverLetter(false);
    }
  };

  const viewCoverLetter = () => {
    const id = prepApp?.applicationId;
    if (id) onNavigate?.(`/resume/${id}?tab=cover-letter`);
  };

  // Putting an analysis back on screen — see `restoreTarget` above for which one and why.
  //
  // NOTE ON STRICTMODE: this effect is invoked twice on mount in development, and the
  // first invocation's cleanup runs before its own fetch resolves. That is fine ONLY
  // because the target is resolved outside the effect and the second invocation repeats
  // the work — an idempotent GET. Nothing in here may consume state the second pass needs.
  //
  //   REOPENED  — the rail (or a deep link) handed over an id. Nothing is on screen yet,
  //               so the conversation is REBUILT from the Application. It is never stored:
  //               a prep session has no draft to hold a transcript, and it doesn't need
  //               one, because every line of it is a function of the record.
  //
  //   REFRESHED — the transcript came back from localStorage on its own, but `prepApp` is
  //               component state and did not. Without this, derivePhase lands on
  //               'prep:results' and the results card renders NOTHING, because it has no
  //               analysis to render — the page looked like it had lost the work. Here the
  //               transcript is already right; only its subject needs re-attaching.
  //
  // The id comes from the `prepresult` marker in preference to the provider's binding: it
  // is the one that matches the conversation actually on screen.
  useEffect(() => {
    const { id, rebuild } = restoreTarget;
    if (!id) return undefined;

    let alive = true;
    (async () => {
      setRestoringPrep(true);
      try {
        const raw = await CVService.getApplication(id);
        if (!alive) return;
        const app = shapePrepApp(raw, id);
        const jobTitle = raw?.jobId?.title || raw?.jobTitle || '';
        const company = raw?.jobId?.company || raw?.jobCompany || '';
        setPrepApp(app);
        setApplicationId(app.applicationId);
        setPrepCv(
          raw?.draftCVId
            ? { source: { draftCVId: raw.draftCVId }, title: '' }
            : raw?.resumeId
              ? { source: { resumeId: raw.resumeId }, title: '' }
              : null
        );
        if (rebuild) {
          setMessages([
            { who: 'aria', text: t('ariaStudio.chat.prep.reopened', { jobTitle }), _opening: true },
            { who: 'prepstart' },
            {
              who: 'prepjob',
              jobTitle,
              jobDescription: raw?.jobId?.description || '',
            },
            { who: 'prepresult', applicationId: app.applicationId, jobTitle, company },
          ]);
        }
        setPhase('prep:results');
        refreshCoverLetterAllowance();
      } catch (err) {
        if (!alive) return;
        console.error('Failed to reopen that analysis', err);
        toast.error(t('ariaStudio.chat.prep.reopenFailed'));
        // Whichever way we got here, leave the user somewhere they can act rather than on
        // a results step with no result. The transcript stays on the refresh path — it is
        // their history, and a network blip is no reason to erase it.
        setPhase('prep:cv');
        setApplicationId(null);
        if (rebuild) {
          setMessages([{ who: 'aria', text: t('ariaStudio.chat.kindOpenerPrep'), _opening: true }]);
        }
      } finally {
        // GUARDED on `alive`, and the guard is load-bearing.
        //
        // StrictMode mounts this twice in development: pass one starts, is cleaned up,
        // pass two starts, and both fetch. Unguarded, pass ONE's finally lowered the flag
        // while pass TWO was still in flight — which uncovered the transcript for a frame
        // and flashed the prep opener ("Let's get you ready for this one…") over an
        // analysis the user had already opened. That is the flicker.
        //
        // It was unguarded on purpose once, to stop the flag stranding true. That risk
        // belonged to an older shape of this effect, where the first pass CONSUMED the
        // application id and the second returned early with nothing to do. The target is
        // resolved outside the effect now and both passes do identical work, so the live
        // pass always reaches this line and always puts the flag down.
        if (alive) setRestoringPrep(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreTarget]);

  // The CV as the SCAN sees it, folded to one string (studioFlow.scoreSignature). Read
  // through a ref by anything asynchronous, so a recompute records the document it
  // actually scored rather than whatever the closure it was created in happened to hold.
  const contentSig = scoreSignature(cvData);
  const contentSigRef = useRef(contentSig);
  useEffect(() => {
    contentSigRef.current = contentSig;
  }, [contentSig]);

  // SEED the baseline once the draft is bound. Without this the ref would start null,
  // the live signature would differ from it, and a session that merely OPENED on an
  // existing scan would fire an auto re-score nobody asked for.
  useEffect(() => {
    if (loading || !draftId) return;
    if (lastScoredSigRef.current === null) lastScoredSigRef.current = contentSig;
  }, [loading, draftId, contentSig]);

  // ─── Step 5: the scan — the one charged action in the flow ───
  const runScan = async () => {
    if (scanning || !draftId) return;
    setScanning(true);
    setScanKind('rescan');
    const sigAtRequest = contentSigRef.current;
    try {
      const res = await CVService.studioScan(draftId, modelId);
      // The snapshot lives on the draft; mirror it into context so every card and the
      // artifact panel read one source of truth.
      updateCvData({ studioScan: res.studioScan });
      // This document is now scored. Captured at REQUEST time, not here: an edit made
      // while the scan was in flight is genuinely unscored, and recording the newer
      // signature would swallow the auto re-score that should follow it.
      lastScoredSigRef.current = sigAtRequest;

      if (res.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
      push({ who: 'scan', at: res.studioScan?.scannedAt });
      setPhase('results');

      // Name the gap instead of just announcing the score. The scan result is already in
      // hand, so the nudge points at the weakest sections and the exact keywords they're
      // missing — the difference between "you scored 61" and knowing what to fix next.
      const fit = Math.round(res.studioScan?.fitScore ?? 0);
      const allSections = Array.isArray(res.studioScan?.sections) ? res.studioScan.sections : [];
      const bad = allSections.filter((s) => s?.band === 'bad');
      const weak = (bad.length ? bad : allSections.filter((s) => s?.band === 'warn'))
        .slice()
        .sort((a, b) => (a?.score ?? 0) - (b?.score ?? 0))
        .slice(0, 2);
      const sections = weak.map((s) => sectionLabel(t, { key: s.key, label: s.label })).join(', ');
      const keywords = [
        ...new Set(
          weak.flatMap((s) =>
            (Array.isArray(s?.missingKeywords) ? s.missingKeywords : [])
              .map((k) => String(k || '').trim())
              .filter(Boolean)
          )
        ),
      ]
        .slice(0, 3)
        .join(', ');

      if (weak.length && keywords) {
        ariaSays(t('ariaStudio.chat.buildScanGapNudge', { fit, sections, keywords }));
      } else if (!bad.length) {
        ariaSays(t('ariaStudio.chat.buildScanStrong', { fit }));
      } else {
        ariaSays(t('ariaStudio.chat.scanDone'));
      }
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === 'INSUFFICIENT_CREDITS') {
        push({
          who: 'aria',
          text: t('ariaStudio.chat.scanInsufficientCredits', {
            required: err.response.data.required,
            current: err.response.data.current,
          }),
        });
      } else {
        console.error('studio scan failed', err);
        push({ who: 'aria', text: t('ariaStudio.chat.scanFailed') });
      }
    } finally {
      setScanning(false);
      setScanKind(null);
    }
  };

  // Free deterministic re-score. No AI, no charge — so it can run after every edit.
  // Returns the new snapshot so callers can report a delta.
  //
  // TWO MODES, one implementation:
  //
  //   silent: false (the default, and what every existing caller passes) — today's
  //     behaviour exactly. Sets scanning/scanKind, so the chat shows its busy state and
  //     a failure is toasted. Right for a re-score the user just asked for.
  //
  //   silent: true — the AUTOMATIC path behind a Live Preview edit. It must not set
  //     `scanning`: that gates `ready`, which unmounts every card in the stream, so a
  //     background heal would briefly tear down the conversation the user is reading.
  //     The feedback is the preview's existing aria-just-fixed pulse when a band moves.
  //     A failure is logged and swallowed — a surprise error toast for work nobody asked
  //     for is worse than a score that stays stale until the next change.
  const runRecompute = async ({ silent = false } = {}) => {
    if (!draftId) return null;
    // One silent recompute at a time. The debounced effect re-fires on the next change,
    // so skipping here loses nothing and can't leave two responses racing to write
    // studioScan.
    if (silent && silentRecomputeRef.current) return null;
    if (silent) silentRecomputeRef.current = true;
    else {
      setScanning(true);
      setScanKind('recompute');
    }
    const sigAtRequest = contentSigRef.current;
    try {
      const res = await CVService.studioRecompute(draftId);
      updateCvData({ studioScan: res.studioScan });
      // Same reasoning as runScan: record what was SENT, so an edit made mid-flight
      // still reads as unscored and gets its own pass.
      lastScoredSigRef.current = sigAtRequest;
      return res.studioScan;
    } catch (err) {
      console.error('studio recompute failed', err);
      if (!silent) toast.error(t('ariaStudio.chat.toast.recomputeFailed'));
      return null;
    } finally {
      if (silent) silentRecomputeRef.current = false;
      else {
        setScanning(false);
        setScanKind(null);
      }
    }
  };

  // ─── The auto re-score ───
  //
  // A preview edit or delete changes the CV; the fit score has to follow, or the number
  // on screen is describing a document that no longer exists. Recompute is free and
  // deterministic, so this can just run — debounced, so a drag plus a delete plus a field
  // edit coalesce into ONE call.
  //
  // Every condition below is load-bearing:
  //   • a scan must already exist — there is nothing to refresh before the first one;
  //   • the target job must carry a description — recompute 400s NO_TARGET_JOB without
  //     one, so every build session without a JD would hammer a failing endpoint;
  //   • the CONTENT signature must differ from the last scored one — this is what makes
  //     a REORDER a no-op. Reordering is score-neutral (the scan joins entry text
  //     order-independently), and the signature sorts by _sortId to match;
  //   • nothing else may be re-scoring.
  //
  // Keyed on the signature rather than on studioScan: a recompute WRITES studioScan, so
  // depending on it would re-enter. The signature only moves when the user's content does.
  const autoRescoreReady =
    !!cvData?.studioScan?.scannedAt && !!(cvData?.targetJob?.description || '').trim();
  useEffect(() => {
    if (!autoRescoreReady) return undefined;
    // Not seeded yet (the draft is still loading) — nothing to compare against.
    if (lastScoredSigRef.current === null) return undefined;
    if (contentSig === lastScoredSigRef.current) return undefined;
    if (scanning || silentRecomputeRef.current) return undefined;
    const timer = setTimeout(() => runRecompute({ silent: true }), AUTO_RESCORE_MS);
    return () => clearTimeout(timer);
    // runRecompute is re-created every render; the timer deliberately closes over the one
    // from the render that scheduled it, which is the one holding the current draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentSig, autoRescoreReady, scanning]);

  // ─── The fix loop ───

  // Tap a weak section → route it to the right kind of fix. The section's own
  // missingKeywords ride on the marker so the coach can aim at them.
  const handleFix = (section) => {
    const mode = FIX_MODE[section.key];
    if (!mode) return;
    push({
      who: 'fixstart',
      mode,
      sectionKey: section.key,
      sectionLabel: section.label,
      missingKeywords: section.missingKeywords || [],
    });
    setPhase(`fix:${mode}`);

    if (mode === 'pick') {
      // The TRANSLATED name, at its natural capitalisation. Lowercasing it was doing two
      // kinds of damage: it forced an English label into a French sentence, and even
      // once translated, French would need an article ("Corrigeons l'expérience
      // professionnelle") that no generic template can supply. Both strings are now a
      // colon construction — "{{section}}: this job leans on …" — which is article-free
      // and reads correctly in both languages with the name left exactly as it is.
      const name = sectionLabel(t, section);
      ariaSays(
        section.missingKeywords?.length
          ? t('ariaStudio.chat.fixPickWithKeywords', {
              section: name,
              keywords: section.missingKeywords.slice(0, 3).join(', '),
            })
          : t('ariaStudio.chat.fixPickNoKeywords', { section: name })
      );
    } else if (mode === 'skills') {
      // Reset BOTH pieces of fix-skills state on the way in. A previous skills fix in the
      // same session leaves its suggestions and its running count behind, and either one
      // would open this fix mid-flow: the card straight on 'card' phase showing paid
      // output from the last visit, or Done landing a receipt for skills added earlier.
      setFixSkillsData(null);
      setFixSkillsAdded(0);
      ariaSays(t('ariaStudio.chat.fixSkillsIntro'));
    } else if (mode === 'summary') {
      ariaSays(t('ariaStudio.chat.fixSummary'));
    } else if (mode === 'guide') {
      // Education and contact were the only two of the six sections where Aria said
      // NOTHING: the divider and the card appeared, and she sat silent. Same TRANSLATED
      // name, same colon construction as the 'pick' branch, for the same reason.
      ariaSays(t('ariaStudio.chat.fixGuide', { section: sectionLabel(t, section) }));
    }
  };

  // Pull the draft back from the DB. Needed when the edit happened somewhere this tab
  // can't see — the guide CTA opens the CV builder in a NEW TAB, so by the time the user
  // comes back, this tab's cvData is a stale snapshot of a document that has moved on.
  // Overwriting the server's copy from it would silently undo the very edit being scored.
  const refreshDraft = async () => {
    if (!draftId) return null;
    try {
      const res = await CVService.getDraftById(draftId);
      const fresh = res?.draft || res;
      if (fresh?._id) setCvData(fresh);
      return fresh;
    } catch (err) {
      console.error('studio draft refresh failed', err);
      return null;
    }
  };

  // Report what a section's score did. ONE implementation, shared by every path that
  // re-scores — finishFix used to carry its own copy of this arithmetic, and a second
  // copy in the guide flow would have made three places to keep in step.
  const reportMovement = (before, after, sectionKey, storedLabel) => {
    const delta = scoreDelta(before, after);
    // Nothing honest to say without both ends of the comparison, and a section that has
    // since been dismissed scores null — there is no movement to report on a section
    // that is no longer being scored.
    if (!delta || !Number.isFinite(delta.moved)) return;
    // The marker stores the server's ENGLISH label; resolve it from its key at RENDER
    // time so this line reads in the user's language and follows a live switch. A label
    // resolved when the marker was written would freeze in whatever language was then
    // active. The stored string stays as the fallback for a keyless old marker.
    const sectionName = sectionLabel(t, { key: sectionKey, label: storedLabel });
    const bandNote = delta.bandChanged
      ? t(
          before.band === 'bad'
            ? 'ariaStudio.chat.outOfTheRedNote'
            : 'ariaStudio.chat.intoTheGreenNote'
        )
      : '.';
    push({
      who: 'aria',
      text:
        delta.moved > 0
          ? t('ariaStudio.chat.fixMovedScore', {
              section: sectionName,
              from: delta.from,
              to: delta.to,
              bandNote,
            })
          : t('ariaStudio.chat.fixSavedNoMove', { section: sectionName }),
    });
  };

  // "I've updated it — re-score", from the education/contact guidance card. The work was
  // done in the OTHER tab, so the order matters: refresh this tab's copy from the DB
  // FIRST, then recompute. Recompute reads the DB either way, but leaving a stale cvData
  // bound to the session would let any later save write the pre-edit document back.
  const rescoreAfterGuide = async () => {
    const fix = openFix(messages);
    const before = cvData?.studioScan?.sections?.find((s) => s.key === fix?.sectionKey);
    setScanning(true);
    try {
      push({ who: 'fixend' });
      setPhase('results');
      await refreshDraft();
      const snap = await runRecompute();
      reportMovement(
        before,
        snap?.sections?.find((s) => s.key === fix?.sectionKey),
        fix?.sectionKey,
        fix?.sectionLabel
      );
    } finally {
      setScanning(false);
    }
  };

  // Mark a section not-applicable, or put it back. One top-level field, so the existing
  // NARROW patch is exactly right — no new endpoint, and nothing else on the document is
  // touched. The server keeps its own whitelist; this guard only stops us sending a key
  // we know it will ignore.
  const setSectionDismissed = async (section, dismissed) => {
    if (!draftId || !isDismissable(section)) return;
    const current = Array.isArray(cvData?.dismissedSections) ? cvData.dismissedSections : [];
    if (current.includes(section) === dismissed) return;
    const next = dismissed ? [...current, section] : current.filter((k) => k !== section);

    setApplyingFix(true);
    try {
      // Dismissing from the empty entry picker happens INSIDE an open fix session; leave
      // it open and derivePhase would drop the user back into a picker for a section
      // that is no longer scored.
      if (openFix(messages)) {
        push({ who: 'fixend' });
        setPhase('results');
      }
      updateCvData({ dismissedSections: next });
      await CVService.saveDraft({ _id: draftId, dismissedSections: next });
      // The section's points leave (or rejoin) BOTH ATS budgets, so the overall score and
      // every band move with it. Free, so this always runs — a stale red row is exactly
      // the dead end this feature exists to clear.
      await runRecompute();
      ariaSays(
        t(dismissed ? 'ariaStudio.chat.sectionDismissed' : 'ariaStudio.chat.sectionRestored', {
          section: sectionLabel(t, { key: section }),
        })
      );
    } catch (err) {
      console.error('dismiss section failed', err);
      updateCvData({ dismissedSections: current });
      toast.error(t('ariaStudio.chat.toast.saveFailed'));
    } finally {
      setApplyingFix(false);
    }
  };

  const dismissSection = (section) => setSectionDismissed(section, true);
  const restoreSection = (section) => setSectionDismissed(section, false);

  // An entry was chosen → open the focused build-with on it. The opener names the gaps so
  // Aria's first question is already targeted; the Role Brief on the tailored copy grounds
  // the rest server-side, so the JD is never re-sent.
  //
  // The marker the INTERVIEW path needs — factored out because two entry points now lead
  // to it (picking an entry on a CV with no bullets, and escaping the rewrite card), and
  // a second hand-rolled copy is how the pair drifts. finishFix reads this marker to
  // close the loop, so both paths must push exactly the same one.
  // `opener` overrides Aria's first line. The project-ideas path uses it so the interview
  // opens on the IDEA being built rather than "tell me one thing you did there" — which
  // would be asking about work that, by definition, hasn't happened yet.
  //
  // The CALLER's `entry.section` is AUTHORITATIVE. This used to read the section off the
  // open fix — fine while every route in was "a fix is already open" (the picker, the
  // rewrite escape), but "Edit with Aria" from the Live Preview arrives with NO fix open,
  // and `ENTRY_SOURCE[undefined] || ENTRY_SOURCE.experience` would have filed a PROJECT as
  // experience: wrong label on the marker, and the coach interviewing a project as if it
  // were a job. The fix is still consulted as the FALLBACK, for the one caller that hands
  // over a bare { sortId } from inside a projects fix (startBlankProject).
  const startInterview = (entry, opener) => {
    const fix = openFix(messages);
    const section = entry.section || ENTRY_SOURCE[fix?.sectionKey]?.focusSection || 'experience';
    // finishFix re-scores BY SCAN KEY, which is the plural vocabulary — so map the
    // singular focusSection back to it when there's no fix to read it off. Without a key
    // the close-out has no section to compare, and the movement report goes silent.
    const sectionKey =
      fix?.sectionKey ??
      (section === 'project' ? 'projects' : section === 'education' ? 'education' : 'experience');
    // Same story for the gaps: off the open fix when there is one, otherwise straight off
    // the live scan snapshot for that section — the terms the section was marked down for
    // are what make Aria's first question targeted rather than generic.
    const gaps =
      fix?.missingKeywords ??
      cvData?.studioScan?.sections?.find((s) => s.key === sectionKey)?.missingKeywords ??
      [];

    push(
      {
        who: 'fixstart',
        mode: 'coach',
        sectionKey,
        sectionLabel: fix?.sectionLabel,
        missingKeywords: gaps,
        entry: {
          section,
          sortId: entry.sortId,
          title: entry.title,
          company: entry.company,
        },
      },
      {
        who: 'aria',
        text:
          opener ||
          (gaps.length
            ? t('ariaStudio.chat.pickEntryWithGaps', {
                title: entry.title,
                gaps: gaps.slice(0, 2).join(t('ariaStudio.chat.and')),
              })
            : t('ariaStudio.chat.pickEntryNoGaps', { title: entry.title })),
      }
    );
    setPhase('fix:coach');
  };

  // In a TAILOR session the bullets already exist, so the full build interview is the
  // wrong tool: it re-asks for work the user already did, and it is the slowest step in
  // the flow. Rewrite what's there instead, shown before → after. No fixstart is pushed
  // here — the rewrite is not an interview, and marking one would send a refresh into
  // SectionCoach. The interview stays one tap away as the escape.
  const pickEntry = (entry) => {
    const fix = openFix(messages);
    const src = ENTRY_SOURCE[fix?.sectionKey] || ENTRY_SOURCE.experience;
    const target = {
      kind: 'rewrite',
      section: src.focusSection,
      sortId: entry.sortId,
      entry: {
        section: src.focusSection,
        sortId: entry.sortId,
        title: entry.title,
        company: entry.company,
      },
      rows: null,
    };
    setRewriteTarget(target);
    persistStudioPending(target);
    setPhase('fix:rewrite');
  };

  // Leaving the rewrite always clears the pending rows — the same discipline the skills
  // and summary pendings follow. Rows left behind would re-open a card the user closed.
  const clearRewrite = () => {
    setRewriteTarget(null);
    persistStudioPending(null);
  };

  const rewriteInterviewInstead = () => {
    const target = rewriteTarget;
    clearRewrite();
    if (target?.entry) startInterview({ ...target.entry, sortId: target.sortId });
  };

  // Close a fix: land the applied record, re-band for free, and report the movement.
  // The record REFERENCES the entry and what was applied — never the score, which
  // would go stale the moment the next recompute runs.

  const finishFix = async (result) => {
    setScanning(true);
    // Whoever SETS the flag clears it. Leaning on runRecompute()'s own `finally` was not
    // enough: it returns early when there's no draftId, BEFORE its try is entered, so on
    // that path nothing ever cleared `scanning`. `ready` is derived from !scanning, so the
    // Studio then rendered no card at all with the composer disabled — unrecoverable
    // without a refresh. One owner, one finally; every exit below runs it.
    try {
      const fix = openFix(messages);
      push({ who: 'fixend' });

      if (!result) {
        // Backed out without applying anything — nothing to re-score.
        setPhase('results');
        return;
      }

      const before = cvData?.studioScan?.sections?.find((s) => s.key === fix?.sectionKey);
      push({
        who: 'applied',
        sectionKey: fix?.sectionKey,
        sectionLabel: fix?.sectionLabel,
        entry: result.entry || null,
        applied: result.applied || [],
        what: result.what || '',
      });

      const snap = await runRecompute();
      reportMovement(
        before,
        snap?.sections?.find((s) => s.key === fix?.sectionKey),
        fix?.sectionKey,
        fix?.sectionLabel
      );
      setPhase('results');
    } finally {
      setScanning(false);
    }
  };

  // Accepted rewrites replace their originals: remove each `before`, append its `after`.
  // applyRoleBulletDiff appends at the END, so a PARTIAL accept leaves the kept rewrites
  // below the untouched originals. Accepted for v1 — preserving exact position would mean
  // reworking the tested writer for a cosmetic gain.
  //
  // Ends in finishFix, exactly like the interview path, so the free recompute and the
  // movement report still fire — the rewrite is a fix, not a side door around one.
  const applyRewrite = async (afters, befores) => {
    const target = rewriteTarget;
    if (!target || !afters.length) return;
    setApplyingFix(true);
    try {
      const res = await applyRoleBulletDiff(target.section, target.sortId, afters, befores);
      if (!res?.ok) {
        toast.error(t('cvBuilder.askAria.syncFailed'));
        return;
      }
      clearRewrite();
      await finishFix({
        entry: target.entry,
        applied: afters,
        what: t('ariaStudio.chat.nBullets', { count: afters.length }),
      });
    } finally {
      setApplyingFix(false);
    }
  };

  // Summary: one credited generation per attempt (each re-roll charges again — the
  // server owns that), then apply through the provider writer.
  const generateSummary = async (stage, isReroll) => {
    if (!stage || !draftId) return;
    setSummaryBusy(true);
    // Send the gaps off the open fix marker — the terms the summary row was flagged for.
    // Without them the rewrite is generic, and the free recompute that follows re-scores
    // an identical keyword set: the user pays a credit and watches the band not move.
    const missingKeywords = openFix(messages)?.missingKeywords || [];
    try {
      const res = await CVService.coachSummary({
        draftId,
        stage,
        model: genModelId,
        missingKeywords,
      });
      const draft = res.summary || '';
      setSummaryDraft(draft);
      setSummaryWasReroll(!!isReroll);
      await persistStudioPending({
        kind: 'summary',
        workflow: 'fix',
        stage,
        draft,
        wasReroll: !!isReroll,
      });
      if (res.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
    } catch (e) {
      toast.error(
        e?.response?.data?.code === 'INSUFFICIENT_CREDITS'
          ? t('ariaStudio.chat.toast.summaryInsufficientCredits')
          : t('ariaStudio.chat.toast.summaryWriteFailed')
      );
    } finally {
      setSummaryBusy(false);
    }
  };

  const applySummaryDraft = async (text) => {
    setApplyingFix(true);
    try {
      const res = await applySummary(text);
      if (!res?.ok) return;
      if (!(await persistStudioPending(null))) return;
      setSummaryDraft('');
      await finishFix({ what: t('ariaStudio.chat.aTailoredSummary') });
    } finally {
      setApplyingFix(false);
    }
  };

  // ─── Skills, the FIX path ───
  //
  // The same grounded generation the BUILD track runs — model-picked skills, in real
  // categories, drawn from this CV's own roles/projects/education and the JD. It replaces
  // a checklist of raw JD requirement SENTENCES ("Previous experience in a hospitality
  // role"), which were never skills and landed on the CV uncategorized.
  //
  // Everything below mirrors the build handlers except how it CLOSES: a fix ends in
  // finishFix (applied record + free recompute + movement report), not the section hub.
  const generateFixSkills = async () => {
    if (!draftId) return;
    setRoleBusy('skills');
    try {
      // The model choice is real here now: the stronger model is what turns a bare
      // "Plumber" into the trade's actual vocabulary, which is the point of the role
      // canon. The count is a ceiling the server clamps and never pads to.
      const r = await CVService.generateSkills(
        cvData.education,
        cvData.experience,
        cvData.projects,
        cvData.targetJob?.description,
        draftId,
        genModelId,
        careerStage,
        skillCount
      );
      const data = {
        suggestions: r.suggestions || [],
        bestForRole: r.bestForRole || [],
        reviewGroups: r.reviewGroups || null,
      };
      setFixSkillsData(data);
      // PAID output, so persisting is load-bearing: a refresh must return the suggestions
      // the user already bought rather than charging for them twice. `workflow` is what
      // sends derivePhase back to fix:skills instead of build:skills.
      await persistStudioPending({ kind: 'skills', workflow: 'fix', data });
      if (r.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
      }
    } catch (e) {
      if ([402, 403].includes(e?.response?.status)) {
        push({
          who: 'aria',
          text: t('ariaStudio.chat.skillsInsufficientCredits', {
            cost: costForActionTier('GENERATE_SKILLS', tierOf(genModelId)) ?? 10,
          }),
        });
      } else if (e?.response?.data?.code === 'NO_SUPPORTED_SKILLS') {
        // Not a failure: Aria ran and found nothing she could evidence. "Try again" is
        // false advice here — the same profile returns the same empty result forever.
        toast.error(t('ariaStudio.chat.toast.skillsNoEvidence'));
      } else {
        toast.error(t('ariaStudio.chat.toast.skillsPullFailed'));
      }
    } finally {
      setRoleBusy(null);
    }
  };

  // The picks carry their REAL categories from the generation — which is what ends the
  // "Uncategorized" wall the old checklist produced.
  const addPickedFixSkills = async (picked) => {
    setApplyingFix(true);
    try {
      const res = await applySkills(picked);
      if (!res?.ok) return;
      // Every pick was already on the CV. applySkills de-dupes case-insensitively and
      // returns BEFORE saving, so nothing changed: finishing here would land a green
      // "Added 0 skills" receipt and spend a recompute that can only report no movement.
      if (res.added === 0) {
        ariaSays(t('ariaStudio.chat.manualSkillsAllDupes'));
        return;
      }
      if (!(await persistStudioPending(null))) return;
      setFixSkillsData(null);
      await finishFix({
        what: t('ariaStudio.chat.nSkills', { n: res.added }),
        applied: picked,
      });
    } finally {
      setApplyingFix(false);
    }
  };

  // Free manual entry mirrors the CV builder: each Studio form submission carries a
  // name + category. String support remains for any persisted/legacy caller.
  const addManualFixSkills = async (input) => {
    const skills =
      typeof input === 'string'
        ? input
            .split(',')
            .map((name) => ({ name: name.trim(), category: 'Other' }))
            .filter(({ name }) => name)
        : input?.name?.trim()
          ? [{ name: input.name.trim(), category: input.category || 'Other' }]
          : [];
    if (!skills.length) return;
    setRoleBusy('skills');
    try {
      const res = await applySkills(skills);
      if (res?.ok) {
        if (res.added) {
          setFixSkillsAdded((n) => n + res.added);
          ariaSays(t('ariaStudio.chat.manualSkillsAdded', { n: res.added }));
        } else {
          ariaSays(t('ariaStudio.chat.manualSkillsAllDupes'));
        }
      }
    } finally {
      setRoleBusy(null);
    }
  };

  // Done. Nothing added → just close: no receipt, and no recompute that could only report
  // a score standing still.
  const finishFixSkills = async () => {
    setFixSkillsData(null);
    if (!fixSkillsAdded) {
      // Declared below with the rest of the fix-loop exits, but only ever CALLED from a
      // card callback — by which point the whole component body has run. Same pattern as
      // startInterview above; hoisting it would split the fix loop in two.
      // eslint-disable-next-line no-use-before-define
      cancelFix();
      return;
    }

    await finishFix({ what: t('ariaStudio.chat.nSkills', { n: fixSkillsAdded }), applied: [] });
  };

  // ─── Build track ───

  // Roadmap accepted → create the real draft NOW. Phase 2 resolves entries server-side
  // by _sortId, so the document has to exist before any of that can be written into.
  //
  // BOTH roadmap buttons come through here, including "Already have a CV?". The draft is
  // created either way and is free either way — the upload is an IMPORT into it, not a
  // create — which is what lets career stage and the target job be asked BEFORE the file
  // is handed over. `uploadintent` records the fork in the transcript, so a refresh
  // mid-flow still knows a file is being waited on (see derivePhase).
  const beginBuild = async (intent = 'scratch') => {
    if (working) return false;
    setWorking(true);
    try {
      // A build launched from a finished analysis already knows the job. build-start takes
      // the JD and reads the Role Brief from it server-side, so the session opens aimed at
      // the role rather than asking for a posting the user just pasted a moment ago.
      const seedJob = preJobRef.current;
      const res = await startBuild({
        model: modelId,
        ...(seedJob?.jobDescription
          ? { jobTitle: seedJob.jobTitle, jobDescription: seedJob.jobDescription }
          : {}),
      });
      if (res?.paywall) {
        onPaywall?.();
        return false;
      }
      if (!res) return false; // startBuild already surfaced the failure
      preJobRef.current = null;
      push(
        { who: 'buildintro' },
        { who: 'buildstart', draftId: res.draftId },
        // The job marker is what makes derivePhase skip the build's own job step on a
        // refresh; without it a reload would ask for the JD that is already on the draft.
        ...(seedJob?.jobDescription
          ? [
              {
                who: 'jobcard',
                jobTitle: seedJob.jobTitle,
                jobDescription: seedJob.jobDescription,
                brief: res.brief || null,
                keywords: [],
              },
              { who: 'buildjobdone', carried: true },
            ]
          : []),
        ...(intent === 'upload' ? [{ who: 'uploadintent' }] : [])
      );
      setPhase('build:career-stage');
      ariaSays(
        seedJob?.jobDescription
          ? t('ariaStudio.chat.beginBuildWithJob', { jobTitle: seedJob.jobTitle })
          : intent === 'upload'
            ? t('ariaStudio.chat.beginBuildUpload')
            : t('ariaStudio.chat.beginBuild')
      );
      return true;
    } finally {
      setWorking(false);
    }
  };

  // ─── The upload step ───
  //
  // Reached only by a session that took the roadmap's upload fork, and only once career
  // stage and the target job are answered. The import itself is the charged action; both
  // handlers below are what happens AFTER it has (or hasn't) landed.

  // Where the build goes once the target job is settled — EITHER way it was settled
  // ("that's right" or "not yet, build a stronger CV").
  //
  // Normally the contact step. But a session that took the roadmap's upload fork owes us
  // a file first, and it is asked for here rather than after contact so the CV arrives
  // before we start filling sections in by hand.
  //
  // This mirrors derivePhase's `build:upload` rule on purpose: derivePhase is the REFRESH
  // path and setPhase is the in-session one, and when they disagree the in-session jump
  // silently wins — which is exactly how the upload card got skipped for anyone who
  // answered the job question rather than reloading the page.
  const phaseAfterJob = () =>
    messages.some((m) => m?.who === 'uploadintent') &&
    !messages.some((m) => m?.who === 'uploaddone')
      ? 'build:upload'
      : 'build:contact';

  // The import came back. What happens next is decided by the CV, not by us: if it covers
  // enough to unlock the editable preview it opens there, and if it doesn't we say so
  // plainly and carry on building — with whatever sections DID come through already filled.
  //
  // `finishableNow` is the same rule StudioLivePreview's editor lock uses, so the message
  // and the panel can never disagree about whether the CV is complete.
  const finishUpload = (data) => {
    const draft = data?.draft;
    if (!draft?._id) {
      toast.error(t('ariaStudio.chat.upload.failed'));
      return;
    }
    setCvData(draft);
    if (data.remainingCredits != null) {
      window.dispatchEvent(new CustomEvent('credit_updated', { detail: data.remainingCredits }));
    }

    const enough = finishableNow(draft);
    push({ who: 'uploaddone', enough, imported: data.imported || null });

    if (enough) {
      setPhase('build:done');
      ariaSays(t('ariaStudio.chat.upload.doneComplete'));
      return;
    }

    // Name what's missing using the SAME checks finishableNow just ran, so the sentence
    // and the locked editor can never disagree about which sections are short. The names
    // come from the Studio's own section vocabulary rather than a second English list.
    const captured = withoutBlankEntries(draft);
    const missing = CV_SECTIONS.filter((s) => !s.optional && !s.check(captured))
      .map((s) =>
        sectionLabel(t, { key: COMPLETENESS_SECTION_KEY[s.key] || s.key, label: s.label })
      )
      .join(', ');
    setPhase('build:contact');
    ariaSays(t('ariaStudio.chat.upload.doneIncomplete', { missing }));
  };

  // No file — a failed upload, a CV they can't find, or a change of mind. Nothing was
  // charged, and the session continues as an ordinary build rather than dead-ending on a
  // card the user can't get past.
  const skipUpload = () => {
    push({ who: 'uploaddone', skipped: true });
    setPhase('build:contact');
    ariaSays(t('ariaStudio.chat.upload.typedInstead'));
  };

  // The build's job question reuses the SAME JobCaptureCard as the tailor track, then
  // reads the JD through the same free keyword + brief-preview pass.
  const buildCaptureJob = async ({ jobTitle, jobDescription }) => {
    setReading(true);
    let brief = null;
    try {
      const res = await CVService.studioBriefPreview({
        jobTitle,
        jobDescription,
        model: modelId,
      });
      brief = res?.brief || null;
    } catch (err) {
      console.error('brief-preview failed', err);
    }
    // Auto-name the build from its job — mirroring the tailor path's job-derived title.
    // Only while the CV is still unnamed, so a title the user typed is never overwritten.
    const autoTitle = isUnnamedCv(cvData?.title)
      ? t('ariaStudio.chat.cvForJob', { jobTitle })
      : null;
    // Persist JD + Role Brief together through the same operation the permanent strip
    // uses. This prevents an edited JD from leaving the old Brief behind for Skills or
    // later role interviews.
    const targetResult = await updateTargetJob({
      jobTitle,
      jobDescription,
      model: genModelId,
      brief,
    });
    if (!targetResult?.ok) {
      setReading(false);
      return;
    }
    if (autoTitle && draftId) {
      updateCvData({ title: autoTitle });
      try {
        await CVService.saveDraft({ _id: draftId, title: autoTitle });
      } catch (err) {
        console.error('Failed to save the job-derived CV title', err);
      }
    }
    setReading(false);
    push({ who: 'jobcard', jobTitle, jobDescription, keywords: [], brief });
    setPhase('build:brief');
    ariaSays(
      brief
        ? t('ariaStudio.chat.buildJobDoneWithBrief', { role: brief.role || jobTitle })
        : t('ariaStudio.chat.buildJobDoneNoBrief')
    );
  };

  // "Not yet — build a strong all-rounder" used to only print a sentence: the answer
  // changed nothing downstream, even though TargetJobAskCard's own comment says it should
  // change every question that follows. Now it records the decision and caches the
  // role-family vocabulary that stands in for a Role Brief.
  //
  // Best-effort by design. The whole point of this branch is that the user has nothing to
  // paste, so a failed inference must never block them — the flow continues either way,
  // just without the extra grounding.
  const buildSkipJob = () => {
    advance(async () => {
      // BUSY ACROSS THE AWAIT, exactly as pickCareerStage does one step earlier.
      //
      // `advance` clears its transition label BEFORE running this callback, and this one
      // is async — so without a flag the label drops, React repaints while the network
      // call is still in flight, and the question the user just answered reappears for a
      // beat before the next step arrives. roleBusy renders the SAME "noting that down"
      // indicator, so the two hand over with no gap.
      setRoleBusy('build-job');
      try {
        const roleFamily =
          (cvData?.targetJob?.title || '').trim() ||
          (cvData?.experience || []).find((e) => (e?.title || '').trim())?.title ||
          '';
        if (draftId) {
          try {
            const { noJd } = await CVService.setNoTarget(draftId, roleFamily);
            if (noJd) updateCvData({ targetJob: { ...(cvData?.targetJob || {}), noJd } });
          } catch (err) {
            console.error('Failed to record no-target', err);
          }
        }
        push({ who: 'buildjobdone', skipped: true });
        setPhase(phaseAfterJob());
        ariaSays(t('ariaStudio.chat.buildSkipJob'));
      } finally {
        setRoleBusy(null);
      }
    }, t('ariaStudio.chat.thinking.notingThatDown'));
  };

  // ─── Build track: confirm Aria's read of the target job ───
  const confirmBuildBrief = () => {
    advance(() => {
      push({ who: 'buildjobdone' });
      setPhase(phaseAfterJob());
    }, t('ariaStudio.chat.thinking.savingBrief'));
  };

  // Edit re-opens the job form so the JD can be corrected and re-previewed.
  const editBuildBrief = () => {
    setEditingJob(true);
    setBuildJobOpen(true);
    setPhase('build:job');
  };

  // Does this CV hold a contact detail the account is missing? That is the chore worth
  // removing — people retype the same phone number into every CV they build. Defined above
  // confirmContact because that is where it is called from, and this file's lint config
  // reports a const used before its declaration.
  const offerContactSave = async (info) => {
    if (!info) return;
    try {
      const profile = await UserService.getProfile();
      if (!profile || !contactSaveAllowed(profile)) return;
      const rows = unsavedContactDetails(info, profile);
      if (rows.length) setContactSaveRows(rows);
    } catch (err) {
      // A profile we cannot read is not a reason to interrupt anyone's build.
      console.error('Could not check saved contact details', err);
    }
  };

  const confirmContact = async (info) => {
    setApplyingFix(true);
    try {
      // A build that SKIPPED the job has no job-derived name — fall back to the user's
      // first name (`${first}'s CV`). Only when still unnamed AND no job named it already
      // (buildCaptureJob's guard), and never fabricated: no name available → leave it, the
      // header rename covers it.
      const first =
        isUnnamedCv(cvData?.title) && !(cvData?.targetJob?.title || '').trim()
          ? firstNameFrom(info)
          : '';
      const autoTitle = first ? t('ariaStudio.chat.firstNamesCv', { first }) : null;
      const previousInfo = cvData?.personalInfo;
      const previousTitle = cvData?.title;
      if (info) updateCvData({ personalInfo: info, ...(autoTitle ? { title: autoTitle } : {}) });
      if (draftId && info) {
        try {
          await CVService.saveDraft({
            _id: draftId,
            personalInfo: info,
            ...(autoTitle ? { title: autoTitle } : {}),
          });
        } catch (err) {
          console.error('Failed to save contact details', err);
          updateCvData({ personalInfo: previousInfo, title: previousTitle });
          toast.error(t('ariaStudio.chat.toast.saveFailed'));
          return;
        }
      }
      advance(() => {
        push({ who: 'contactdone' });
        setPhase('build:sections');
        ariaSays(t('ariaStudio.chat.confirmContactDone'));
      }, t('ariaStudio.chat.thinking.contactSaved'));
      // Deliberately NOT awaited: the build moves on at once, and the offer appears a beat
      // later if there is anything to offer. A slow or failing profile read must never be
      // something the user waits behind.
      offerContactSave(info);
    } finally {
      setApplyingFix(false);
    }
  };

  const saveContactDetails = async (chosen) => {
    const body = contactSavePayload(contactSaveRows, chosen);
    if (!Object.keys(body).length) return;
    setContactSaving(true);
    try {
      await UserService.saveContactDetails(body);
      setContactSaveRows([]);
      ariaSays(t('ariaStudio.contactSave.saved', { count: chosen.length }));
    } catch (err) {
      console.error('Failed to save contact details to profile', err);
      // The values are already on the CV, so nothing is lost — say exactly that.
      toast.error(t('ariaStudio.contactSave.failed'));
    } finally {
      setContactSaving(false);
    }
  };

  // Two different answers. This one closes the card for this CV only.
  const dismissContactSave = () => setContactSaveRows([]);

  // …and this one is the persisted "stop asking". Closed optimistically: the user has
  // said no, so the card goes whether or not the write lands.
  const neverAskContactSave = async () => {
    setContactSaveRows([]);
    try {
      await UserService.updateSettings({ hideContactSavePrompt: true });
    } catch (err) {
      console.error('Could not persist the contact-save opt-out', err);
    }
  };

  // ─── Entry sections (work history · projects · education) ───
  //
  // ONE loop, parameterised by section. Work history, projects and education differ only
  // in which fields they ask for and which list they persist to — forking the loop per
  // section would triple the places a pin/prune/persist bug could hide.

  // Create a REAL entry, then pin it. The entry has to exist on the saved draft before
  // any /coach call, because generate-bullets resolves its target by _sortId server-side —
  // a locally-invented placeholder would have nothing to write into.
  // `cancellable` rides on the pin marker rather than being worked out later — see
  // pinCancellable. It answers "did the user choose to open this?", which is knowable only
  // here, at the moment it opens, and is gone by the next render.
  const startEntry = async (section, { cancellable = false } = {}) => {
    if (roleBusy) return null;
    setRoleBusy('next');
    try {
      const sortId =
        section === 'project'
          ? await addProject()
          : section === 'education'
            ? await addEducation()
            : await addRole();
      if (!sortId) return null;
      push({ who: 'pinrole', sortId, section, cancellable });
      setPhase(`build:${section}`);
      return sortId;
    } finally {
      setRoleBusy(null);
    }
  };

  // ─── The whole-CV call (voice mode, stage 3) ───
  // A New CV has no draft yet on its first card (the roadmap creates it), so the session's
  // declared kind counts too: the call-or-chat opener needs this answer before the draft.
  const isBuildSession =
    cvData?.studioKind === 'build' || pendingKind === 'build' || phase === 'build:roadmap';
  useEffect(() => {
    if (!isBuildSession) return undefined;
    if (!isAriaLiveSupported()) {
      setBuildCallKnown(true);
      return undefined;
    }
    let live = true;
    isBuildCallAvailable().then((on) => {
      if (!live) return;
      setBuildCallOn(!!on);
      setBuildCallKnown(true);
    });
    return () => {
      live = false;
    };
  }, [isBuildSession]);

  // ARIA confirmed the basics of an entry on the call: file whatever is open, the way "next
  // role" does, then create this one and fill it in. The CV fills in while they talk.
  const buildCallStartEntry = async (section, fields = {}) => {
    if (pinnedEntry) {
      push(
        { who: 'rolerecord', sortId: pinnedEntry._sortId, section: pinnedSectionKey },
        { who: 'unpinrole' }
      );
    }
    const sortId = await startEntry(section, { cancellable: true });
    if (!sortId) return null;
    const r = await applyEntryEdit(section, sortId, fields);
    if (r && r.ok === false) return null;
    if (section === 'project' && fields.entryType) {
      const type = PROJECT_TYPES.find((pt) => pt.key === fields.entryType);
      push({ who: 'projecttype', sortId, type: fields.entryType, labelKey: type?.labelKey });
    }
    return sortId;
  };

  // The call is over. A finished entry is filed so the section menu comes back; one without
  // bullets stays open, so the typed interview can pick it up.
  const closeBuildCall = ({ opened } = {}) => {
    setBuildCallOpen(false);
    if (opened === 'skills') {
      setSkillsData(null);
      setManualSkillsAdded(0);
      setPhase('build:skills');
      return;
    }
    if (opened === 'summary') {
      setSummaryDraft('');
      setSummaryWasReroll(false);
      setPhase('build:summary');
      return;
    }
    if (pinnedEntry && pinnedStage === 'complete') {
      push(
        { who: 'rolerecord', sortId: pinnedEntry._sortId, section: pinnedSectionKey },
        { who: 'unpinrole' }
      );
      setPhase('build:sections');
    }
  };

  // ─── The call-or-chat opener ───
  //
  // Call time is bought minutes first, then credits at CALL_CREDITS_PER_MINUTE (stage 4).
  // Under MIN_CALL_MINUTES is too little to build a CV on a call, so the opener offers to
  // get call time instead. An unknown wallet reads as ready: the call's own 402 is the gate.
  const MIN_CALL_MINUTES = 5;
  const callMinutes = walletEntitlement
    ? Math.floor((walletEntitlement?.ariaCall?.secondsRemaining || 0) / 60) +
      Math.floor((displayCredits || 0) / CALL_CREDITS_PER_MINUTE)
    : null;
  const startChoiceState =
    callIntent === 'newcv' && cameBackPaid
      ? 'paid'
      : callMinutes != null && callMinutes < MIN_CALL_MINUTES
        ? 'noTime'
        : 'ready';
  // Coming back from buying call time, they had already picked Start fresh, so the card is
  // up straight away.
  const showStartChoice =
    buildCallOn &&
    !buildCallOpen &&
    (startChoice === 'fresh' || (startChoice === null && startChoiceState === 'paid'));

  const clearCallIntent = () => {
    try {
      localStorage.removeItem('arCallIntent');
    } catch {
      /* storage unavailable: nothing to clear */
    }
    setCallIntent(null);
  };

  // Call: create the draft the way Start building does, then open the whole-CV call over
  // the chat. The chat carries on underneath, so hanging up leaves them where it stopped.
  const startWithCall = async () => {
    // First, while this tap still counts: unlock ARIA's voice for the call (lib/callAudio).
    primeCallAudio();
    clearCallIntent();
    const ok = await beginBuild('scratch');
    if (ok) setBuildCallOpen(true);
  };

  // Chat: the typed build, exactly what Start fresh did before the call existed.
  const startWithChat = async () => {
    clearCallIntent();
    const ok = await beginBuild('scratch');
    if (ok) setStartChoice('chat');
  };

  // Off the first card, the choice is spent: the next New CV in this chat starts again at
  // "How do you want to start?".
  useEffect(() => {
    if (phase !== 'build:roadmap') setStartChoice(null);
  }, [phase]);

  // Start fresh on "How do you want to start?": with calls on, ask Call or Chat next;
  // without, start the typed build as it always did.
  // Tapped before the engine check has answered: ask it now (it answers within a few
  // seconds), so the choice still follows the Admin switch.
  const startFresh = async () => {
    const on = buildCallKnown ? buildCallOn : await isBuildCallAvailable();
    if (on) {
      setBuildCallOn(true);
      setStartChoice('fresh');
    } else beginBuild('scratch');
  };

  // Get call time: the credits page, coming back here afterwards (BillingReturn adds
  // ?paid=1) to a fresh New CV whose opener offers Start call.
  const getCallTime = () => {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    try {
      localStorage.setItem('arCallIntent', 'newcv');
      localStorage.setItem('arPostCheckout', returnTo);
      localStorage.setItem('arCheckoutIntent', 'credits');
    } catch {
      /* the credits page still works; they just come back to the dashboard */
    }
    onNavigate?.('/credits', { state: { returnTo } });
  };

  const SECTION_OPENER = {
    experience: t('ariaStudio.chat.sectionOpener.experience'),
    project: t('ariaStudio.chat.sectionOpener.project'),
    education: t('ariaStudio.chat.sectionOpener.education'),
  };

  // SECTION_OPENER opens a section ("Let's start with your most recent experience"), which
  // is right the first time and wrong every time after: "+ Add" on the Live Preview can
  // fire this on a section that already has three entries, where "let's start" reads as if
  // Aria lost the thread. Counted BEFORE startEntry, which creates the entry it pins.
  //
  // `hadEntries` does double duty now: it also decides whether this interview gets a
  // Cancel. Aria opening the FIRST role or project of a new CV is the build proceeding,
  // and has no exit; everything after it was asked for. `forceCancellable` is how the
  // preview's "+ Add" overrides that — it lands here too, but the user clicked it, so it
  // is cancellable even when the section is still empty.
  const enterSection = async (section, { forceCancellable = false } = {}) => {
    const listKey = section === 'project' ? 'projects' : section;
    const hadEntries = (cvData?.[listKey] || []).length > 0;
    const sortId = await startEntry(section, {
      cancellable: forceCancellable || hadEntries || section === 'education',
    });
    if (!sortId) return;
    ariaSays(hadEntries ? t(`ariaStudio.chat.nextEntry.${section}`) : SECTION_OPENER[section]);
  };

  const pickCareerStage = (stage) => {
    advance(async () => {
      setRoleBusy('career-stage');
      try {
        const saved = await setCareerStage(stage);
        if (!saved) return;
        push({ who: 'careerstage', stage });
        setPhase('build:job');
      } finally {
        setRoleBusy(null);
      }
    }, t('ariaStudio.chat.thinking.notingThatDown'));
  };

  const skipCareerStage = () => {
    advance(() => {
      push({ who: 'careerstage', skipped: true });
      setPhase('build:job');
    }, t('ariaStudio.chat.thinking.notingThatDown'));
  };

  // Projects are genuinely optional — plenty of experienced people have none worth
  // listing, and pressing them would produce filler. Skipping leaves NO entry behind.
  const skipSection = (section, marker) => {
    advance(() => {
      push({ who: marker, skipped: true });
      setPhase('build:sections');
      ariaSays(
        section === 'project'
          ? // "Your work history is doing that job" is only true if they HAVE one. Said to
            // a student or a career changer it is both wrong and quietly discouraging —
            // projects are exactly what carries a CV with a thin employment history, so
            // this is the one place the reassurance must not be stage-blind. We don't
            // block the skip; we just don't pretend nothing was lost.
            careerStage === 'grad' || careerStage === 'changer'
            ? t('ariaStudio.chat.skipProjectThinHistory')
            : t('ariaStudio.chat.skipProject')
          : t('ariaStudio.chat.skipOther')
      );
    }, t('ariaStudio.chat.thinking.movingOn'));
  };

  // Each capture writes THROUGH to the draft, so the pinned card — which renders from the
  // entry, not from here — updates as a consequence rather than being told separately.
  const captureRoleField = async (patch) => {
    if (!pinnedEntry) return;
    // Updating the live entry changes `pinnedStage`, which would otherwise mount the
    // next capture card before Aria's acknowledgement starts. Keep that swap behind
    // the same short "noting this down" beat used by the other card transitions.
    setTransitionLabel(t('ariaStudio.chat.thinking.notingThatDown'));
    setRoleBusy('field');
    try {
      // The context writer owns the persistence: optimistic local update, narrow
      // { _id, <one list key> } save, rollback + toast if it fails. Doing it here as well
      // was ~15 lines of the same optimistic-save code, and a second place for the
      // narrow-patch invariant to drift.
      const r = await applyEntryEdit(pinnedSectionKey, pinnedEntry._sortId, patch);
      if (!r.ok) return; // applyEntryEdit already rolled back + toasted
      if (patch.entryType) {
        push({
          who: 'user',
          text: t(`ariaStudio.chat.experienceType.${patch.entryType}`),
          selected: true,
        });
      }
      // Aria acknowledges and asks for the next missing thing. Reading the stage off the
      // UPDATED entry keeps the question in step with the document. With every scalar
      // field captured together on the 'form' card, the only stages left to narrate are
      // the achievements handoff and (for education, which has no achievements) done.
      const updated = { ...pinnedEntry, ...patch };
      const stage = roleStage(updated, pinnedSectionKey, { typePicked: !!pinnedType });
      if (stage === 'achievements') {
        ariaSays(achievementsAsk(updated, pinnedSectionKey, pinnedType));
      } else if (stage === 'complete' && pinnedSectionKey === 'education') {
        // Aria confirms what landed and why it is finished; EducationSavedCard asks what
        // next. She used to say only what education does NOT need, which left a
        // first-timer with no idea whether they were done or how to add a second degree.
        ariaSays(t('ariaStudio.chat.educationNoBullets'));
        // Same nudge the card gets when bullets land: the entry is complete and lives up
        // there. It does not open the card — that rule stands.
        setPinMessage((previous) => ({
          sortId: pinnedEntry._sortId,
          nonce: previous.nonce + 1,
        }));
      }
    } finally {
      setTransitionLabel(null);
      setRoleBusy(null);
    }
  };

  // File the finished entry into the stream as a record, then open a fresh one.
  const nextEntry = async () => {
    if (!pinnedEntry || roleBusy) return;
    advance(async () => {
      push(
        {
          who: 'rolerecord',
          sortId: pinnedEntry._sortId,
          section: pinnedSectionKey,
        },
        { who: 'unpinrole' }
      );
      // Always cancellable: reaching a "next" entry means the previous one was finished,
      // so abandoning this one cannot leave the section empty.
      const sortId = await startEntry(pinnedSectionKey, { cancellable: true });
      if (sortId) {
        ariaSays(
          pinnedSectionKey === 'project'
            ? t('ariaStudio.chat.nextEntry.project')
            : pinnedSectionKey === 'education'
              ? t('ariaStudio.chat.nextEntry.education')
              : t('ariaStudio.chat.nextEntry.experience')
        );
      }
    }, t('ariaStudio.chat.thinking.settingUpNext'));
  };

  const DONE_MARKER = {
    experience: 'experiencedone',
    project: 'projectsdone',
    education: 'educationdone',
  };

  // There are TWO legitimate ways a build is finished:
  //   1. its live document passes the canonical completeness rules; or
  //   2. its transcript reached summarydone (including an intentionally skipped summary).
  // derivePhase already treats both as build:done. Edit handlers must use the same rule,
  // otherwise a CV can visibly show the finish card, then a skills edit makes Aria claim
  // the summary is still next and strands the user on the section hub.
  const completedBuildSession =
    cvData?.studioKind === 'build' &&
    (messages.some((message) => message?.who === 'summarydone') || finishableNow(cvData));

  // A build can be reopened from its finish card to improve one section. Once that CV is
  // already content-complete, applying the improvement must close the edit and restore
  // the finish card — walking the section hub again makes Aria look as though she forgot
  // the document was finished. Callers decide whether a pin needs clearing because
  // section-level edits (skills/summary) do not own one.
  const returnToCompletedBuild = ({ unpin = false } = {}) => {
    if (unpin) push({ who: 'unpinrole' });
    // Back to the VERDICT when there is one, not to the finish card. A session that has
    // scanned and then reopened a weak section is mid-loop: dropping it on 'build:done'
    // hid the breakdown it was working through and put "See how it matches" back in front
    // of someone who had already paid for that answer. The free recompute has already
    // re-banded the sections by the time they land, so the rows they come back to are
    // current. Mirrors the same rule in derivePhase.
    setPhase(cvData?.studioScan ? 'results' : 'build:done');
    ariaSays(t('ariaStudio.chat.editUpdated'));
  };

  // THE WAY BACK IN from a section verdict.
  //
  // Scoring a section amber and offering no way to act on it is the worst half of both
  // features: the per-section Fix button belongs to the parked tailoring loop
  // (STUDIO_TAILORING_ENABLED), so with tailoring off the only control on a weak row was
  // "Not applicable" — an invitation to opt OUT of being measured on the thing you were
  // just told to improve.
  //
  // This is deliberately NOT the fix loop. It reuses the ordinary build entries the hub
  // already uses, so a reopened section is the same interview the user has met before,
  // and finishing it runs back through finishSection → returnToCompletedBuild above.
  // forceCancellable because the user chose to come back here and must be able to leave.
  const reopenSection = (section) => {
    const key = section?.key;
    if (key === 'experience')
      return advance(
        () => enterSection('experience', { forceCancellable: true }),
        t('ariaStudio.chat.thinking.openingWorkHistory')
      );
    // The scan calls it 'projects'; the build flow's entry token is singular.
    if (key === 'projects') return enterSection('project', { forceCancellable: true });
    if (key === 'education') return enterSection('education', { forceCancellable: true });
    if (key === 'skills') return setPhase('build:skills');
    if (key === 'summary') return setPhase('build:summary');
    if (key === 'contact') return setPhase('build:contact');
    return undefined;
  };

  const finishSection = () => {
    if (roleBusy) return;
    const section = pinnedSectionKey;
    const list = SECTION_LIST[section] || 'experience';
    // An untouched entry would otherwise sit in the CV as an empty row forever — and,
    // worse, tick its section in the completeness view.
    const isBlank = pinnedEntry && entryProgress(pinnedEntry, section).done === 0;
    // A content-complete CV means this is an EDIT, not a build step: don't record a duplicate
    // receipt, don't stamp a DONE marker, don't walk the section chain — just close the entry
    // and return to the finish card.
    const editing = completedBuildSession;
    if (!isBlank && pinnedEntry && !editing) {
      push({ who: 'rolerecord', sortId: pinnedEntry._sortId, section });
    }
    advance(() => {
      if (isBlank && draftId) {
        const pruned = (cvData[list] || []).filter((e) => e._sortId !== pinnedEntry._sortId);
        updateCvData({ [list]: pruned });
        CVService.saveDraft({ _id: draftId, [list]: pruned }).catch((err) =>
          console.error('Failed to prune the empty entry', err)
        );
      }
      if (editing) {
        returnToCompletedBuild({ unpin: true });
      } else {
        push({ who: 'unpinrole' }, { who: DONE_MARKER[section] });
        setPhase('build:sections');
        ariaSays(
          section === 'experience'
            ? t('ariaStudio.chat.finishSection.experience')
            : section === 'project'
              ? t('ariaStudio.chat.finishSection.project')
              : t('ariaStudio.chat.finishSection.education')
        );
      }
    }, t('ariaStudio.chat.thinking.sectionWrappedUp'));
  };

  // The project type — sent as an ordinary user turn, because that's where the backend's
  // project prompt reads it from, plus a marker so the chips don't re-ask on refresh.
  const pickProjectType = (type) => {
    if (!pinnedEntry) return;
    const sortId = pinnedEntry._sortId;
    advance(() => {
      // PERSIST the type on the ENTRY as well as pushing the marker. The marker is what
      // the build flow and refresh recovery read; the entry is what survives everything
      // the marker cannot: a tailored COPY inherits it (projects clone), and an "Edit
      // with Aria" interview opened later can still see it — exactly the way an
      // experience entry carries its own entryType. Deliberately NOT awaited: the type
      // is already in the thread, so the conversation must not block on a save, and
      // applyEntryEdit owns its narrow patch, rollback and toast if it fails.
      applyEntryEdit('project', sortId, { entryType: type.key });
      push(
        { who: 'user', text: t(type.messageKey), selected: true },
        { who: 'projecttype', sortId: pinnedEntry._sortId, type: type.key, labelKey: type.labelKey }
      );
      ariaSays(t('ariaStudio.chat.askProjectTitle'));
    }, t('ariaStudio.chat.thinking.notingThatDown'));
  };

  // ─── Skills ───
  // The SAME call the CV builder's AriaChat makes, including passing the target-job
  // description so the JD informs the suggestions — the draft already carries it, so
  // nothing is re-extracted.
  // The user has said they have never done these. Fire-and-forget on purpose: the card
  // has already stopped offering them locally, so a failed write costs nothing this
  // session — it only means the question could come back on a later generation.
  const recordSkillDeclines = (declines) => {
    if (!draftId || !declines?.length) return;
    CVService.declineSkills(draftId, declines).catch(() => {});
  };

  const generateBuildSkills = async () => {
    if (!draftId) return;
    setRoleBusy('skills');
    try {
      // The model choice is real here now: the stronger model is what turns a bare
      // "Plumber" into the trade's actual vocabulary, which is the point of the role
      // canon. The count is a ceiling the server clamps and never pads to.
      const r = await CVService.generateSkills(
        cvData.education,
        cvData.experience,
        cvData.projects,
        cvData.targetJob?.description,
        draftId,
        genModelId,
        careerStage,
        skillCount
      );
      const data = {
        suggestions: r.suggestions || [],
        bestForRole: r.bestForRole || [],
        reviewGroups: r.reviewGroups || null,
      };
      setSkillsData(data);
      await persistStudioPending({ kind: 'skills', data });
      if (r.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
      }
    } catch (e) {
      if ([402, 403].includes(e?.response?.status)) {
        push({
          who: 'aria',
          text: t('ariaStudio.chat.skillsInsufficientCredits', {
            cost: costForActionTier('GENERATE_SKILLS', tierOf(genModelId)) ?? 10,
          }),
        });
      } else if (e?.response?.data?.code === 'NO_SUPPORTED_SKILLS') {
        // Not a failure: Aria ran and found nothing she could evidence. "Try again" is
        // false advice here — the same profile returns the same empty result forever.
        toast.error(t('ariaStudio.chat.toast.skillsNoEvidence'));
      } else {
        toast.error(t('ariaStudio.chat.toast.skillsPullFailed'));
      }
    } finally {
      setRoleBusy(null);
    }
  };

  const addPickedSkills = async (picked) => {
    // Capture this before the optimistic writer runs. This is an edit session when the
    // document was already complete on entry; applying another skill must return to the
    // completion card instead of reopening the builder's section sequence.
    const editingCompletedBuild = completedBuildSession;
    const res = await applySkills(picked);
    if (!res?.ok) return;
    if (!(await persistStudioPending(null))) return;
    advance(() => {
      setSkillsData(null);
      if (editingCompletedBuild) {
        returnToCompletedBuild();
      } else {
        push({ who: 'skillsdone', n: res?.added ?? picked.length });
        setPhase('build:sections');
        ariaSays(t('ariaStudio.chat.skillsInDone', { n: res?.added ?? picked.length }));
      }
    }, t('ariaStudio.chat.thinking.skillsSaved'));
  };

  // Free manual entry is categorized, matching the CV Builder's skill form. String
  // support keeps the function compatible with older calls while new form submissions
  // carry the selected category through to the durable CV record.
  const addManualSkills = async (input) => {
    const skills =
      typeof input === 'string'
        ? input
            .split(',')
            .map((name) => ({ name: name.trim(), category: 'Uncategorized' }))
            .filter(({ name }) => name)
        : input?.name?.trim()
          ? [{ name: input.name.trim(), category: input.category || 'Uncategorized' }]
          : [];
    if (!skills.length) return;
    setRoleBusy('skills');
    try {
      const res = await applySkills(skills);
      if (res?.ok) {
        if (res.added) {
          setManualSkillsAdded((n) => n + res.added);
          ariaSays(t('ariaStudio.chat.manualSkillsAdded', { n: res.added }));
        } else {
          ariaSays(t('ariaStudio.chat.manualSkillsAllDupes'));
        }
      }
    } finally {
      setRoleBusy(null);
    }
  };

  // Close out the manual-entry loop with the SAME section-advance addPickedSkills
  // runs. No persistStudioPending call — manual entry never creates a pending
  // generation, so there's nothing to discard.
  const finishManualSkills = () => {
    const editingCompletedBuild = completedBuildSession;
    advance(() => {
      setSkillsData(null);
      if (editingCompletedBuild) {
        returnToCompletedBuild();
      } else {
        push({ who: 'skillsdone', n: manualSkillsAdded });
        setPhase('build:sections');
        ariaSays(t('ariaStudio.chat.skillsInDone', { n: manualSkillsAdded }));
      }
    }, t('ariaStudio.chat.thinking.skillsSaved'));
  };

  // ─── Summary ───
  // Runs LAST so it can draw on the whole document. Same /coach/summary + stage chips
  // the V1 fix loop uses; same SummaryFixCard.
  const generateBuildSummary = async (stage, isReroll) => {
    if (!stage || !draftId) return;
    setSummaryBusy(true);
    try {
      const res = await CVService.coachSummary({ draftId, stage, model: genModelId });
      const draft = res.summary || '';
      setSummaryDraft(draft);
      setSummaryWasReroll(!!isReroll);
      await persistStudioPending({
        kind: 'summary',
        workflow: 'build',
        stage,
        draft,
        wasReroll: !!isReroll,
      });
      if (res.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
    } catch (e) {
      toast.error(
        e?.response?.data?.code === 'INSUFFICIENT_CREDITS'
          ? t('ariaStudio.chat.toast.summaryInsufficientCredits')
          : t('ariaStudio.chat.toast.summaryWriteFailed')
      );
    } finally {
      setSummaryBusy(false);
    }
  };

  const applyBuildSummary = async (text) => {
    setApplyingFix(true);
    try {
      const res = await applySummary(text);
      if (!res?.ok) return;
      if (!(await persistStudioPending(null))) return;
      advance(() => {
        setSummaryDraft('');
        push({ who: 'summarydone' });
        setPhase('build:done');
        ariaSays(t('ariaStudio.chat.buildSummaryDone'));
      }, t('ariaStudio.chat.thinking.summarySaved'));
    } finally {
      setApplyingFix(false);
    }
  };

  // ─── Build finish ───
  // Hand the finished MASTER off to a NEW tailoring session. A tailoring clones and owns
  // its own transcript, so this must not continue the build session — newSession unbinds
  // first and the clone happens through the normal tailor-start path.
  const tailorThisCv = async () => {
    if (!draftId) return;
    await newSession('tailor', {
      id: draftId,
      title: cvData?.title || t('ariaStudio.cvPicker.untitledCv'),
    });
  };

  // Certifications — a plain sub-list of education, no AI, no credits.
  const addCertification = async (cert) => {
    const next = [...(cvData?.certifications || []), cert];
    updateCvData({ certifications: next });
    if (draftId) {
      try {
        await CVService.saveDraft({ _id: draftId, certifications: next });
      } catch (err) {
        console.error('Failed to save certification', err);
        toast.error(t('ariaStudio.chat.toast.saveFailed'));
      }
    }
  };

  const removeCertification = async (index) => {
    const next = (cvData?.certifications || []).filter((_, i) => i !== index);
    updateCvData({ certifications: next });
    if (draftId) {
      try {
        await CVService.saveDraft({ _id: draftId, certifications: next });
      } catch (err) {
        console.error('Failed to remove certification', err);
      }
    }
  };

  // ─── Finish: get the file out ───

  // The tailored copy rendered as the pseudo-application the templates expect. Exactly
  // the conversion ResumeReview does for a draft (generateMarkdownFromDraft), so the
  // Studio's PDF and the editor's PDF are the same document.
  const printApplication = cvData
    ? {
        _id: cvData._id,
        optimizedCV: generateMarkdownFromDraft(cvData).optimizedCV,
        templateId: cvData.templateId || DEFAULT_TEMPLATE_ID,
        // The document's own presentation. Without this the Studio's PDF came out in
        // default type and spacing while the editor's honoured the user's choices — the
        // same CV, two different files, depending only on where you pressed download.
        design: cvData.design,
        personalInfo: cvData.personalInfo,
        isDraft: true,
        // Drives the section labels in the rendered CV (and therefore the PDF).
        outputLang: cvData.outputLang,
      }
    : null;

  // Back out of a fix without applying anything. Closes the session so derivePhase
  // returns to the breakdown on a refresh too.
  const cancelFix = () => {
    setSummaryDraft('');
    setSummaryWasReroll(false);
    push({ who: 'fixend' });
    setPhase('results');
  };

  // ─── CANCEL: leave an interview without finishing it. ───
  //
  // The build track had no way out at all. "Next role" stays disabled until the entry is
  // complete, and "Done" stamps the section finished — so someone who opened Build with
  // Aria by mistake, or changed their mind halfway, was stuck inside it.
  //
  // Cancelling is NOT finishing: no rolerecord, no DONE marker, no section advanced.
  //
  // What it must do is close the transcript MARKER. activeEntry is republished from that
  // marker on every render, so clearing state alone achieves nothing, and derivePhase
  // rebuilds the whole interview from a pin left open — cancel, refresh, and it would be
  // sitting there again.
  //
  // Everything Aria already applied stays: applying is a checkpoint, not a verdict. A
  // studioPending stays too — those are bullets the user spent credits on, and this file
  // deliberately never discards them. The one thing removed is an entry Aria created that
  // nobody ever typed into, which would otherwise sit in the CV as a blank "Role /
  // Company" row forever, which is a bug we have already had once.
  // Stopping is a decision ABOUT THE ROLE, so it asks first. Null = nothing pending.
  // Holds the entry's own identity rather than reading pinnedEntry at confirm time: the
  // dialog is describing a specific role, and it must act on the one it described.
  const [cancelPrompt, setCancelPrompt] = useState(null);

  const requestCancelFocus = () => {
    if (roleBusy) return;

    // The FIX tracks keep their immediate cancel. Those interviews never create an entry —
    // they are opened against a role that already existed and is already on the CV — so
    // there is nothing to decide the fate of, and their own Back/Skip controls have always
    // backed straight out.
    if (phase === 'fix:rewrite') {
      clearRewrite();
      setPhase('results');
      return;
    }
    if (phase === 'fix:coach') {
      cancelFix();
      return;
    }
    if (!String(phase).startsWith('build:') || !pinnedEntry) return;

    setCancelPrompt({
      sortId: pinnedEntry._sortId,
      section: pinnedSectionKey,
      title: pinnedEntry.title || pinnedEntry.degree || '',
      // BULLETS decide the shape of the question, not captured fields. A role with a title
      // and no bullets still reaches the CV as a heading with nothing under it, which is
      // the empty-row bug by another name; a role with bullets holds the user's own
      // answers, some of which cost credits to turn into those bullets.
      bullets: parseBullets(pinnedEntry.description).length,
    });
  };

  // ─── The teardown itself, once they have answered. ───
  //
  // Cancelling is NOT finishing: no rolerecord, no DONE marker, no section advanced.
  //
  // What it must do is close the transcript MARKER. activeEntry is republished from that
  // marker on every render, so clearing state alone achieves nothing, and derivePhase
  // rebuilds the whole interview from a pin left open — cancel, refresh, and it would be
  // sitting there again.
  //
  // Whatever is kept stays kept: applying is a checkpoint, not a verdict, and a
  // studioPending survives too — those are bullets the user spent credits on, and this
  // file deliberately never discards them.
  const cancelFocus = ({ remove }) => {
    const pending = cancelPrompt;
    setCancelPrompt(null);
    if (!pending) return;

    const list = SECTION_LIST[pending.section] || 'experience';
    const wasFinished = completedBuildSession;

    if (remove && draftId) {
      const pruned = (cvData[list] || []).filter((e) => e._sortId !== pending.sortId);
      updateCvData({ [list]: pruned });
      CVService.saveDraft({ _id: draftId, [list]: pruned }).catch((err) =>
        console.error('Failed to remove the cancelled entry', err)
      );
    }

    push({ who: 'unpinrole' });
    setPhase(wasFinished ? 'build:done' : 'build:sections');
    ariaSays(
      remove ? t('ariaStudio.chat.buildCancelledDeleted') : t('ariaStudio.chat.buildCancelled')
    );
  };

  // ─── Project ideas ───
  //
  // The generative mirror of the entry picker: when the role wants a project and the CV
  // has none, Aria proposes three she can defend from the user's OWN CV, and one tap
  // starts the ordinary FREE focused interview on the chosen one.

  // Enough material for a GROUNDED suggestion? Deliberately the same test the server
  // runs, so the hopeless case doesn't even spend the round trip.
  const cvGroundedForIdeas = () =>
    (cvData?.experience || []).filter(hasSubstance).length > 0 ||
    (cvData?.education || []).filter(hasSubstance).length > 0 ||
    (cvData?.skills || []).filter(Boolean).length >= 3;

  // Fetch + persist. EVERY failure returns [] rather than throwing, because the caller's
  // contract is "fall through to the blank project" — a model outage must never leave
  // the projects section unreachable.
  const fetchProjectIdeas = async (context) => {
    if (!draftId) return [];
    ideasAskedRef.current = true;
    setIdeasBusy(true);
    try {
      const res = await CVService.studioProjectIdeas({ draftId });
      const ideas = Array.isArray(res?.ideas) ? res.ideas : [];
      if (res?.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
      if (ideas.length) {
        setProjectIdeas(ideas);
        // PAID output — persisted immediately, so a refresh returns the list the user
        // already bought instead of quietly buying it again.
        await persistStudioPending({ kind: 'projectideas', ideas, context });
      }
      return ideas;
    } catch (err) {
      // Insufficient credits is the one failure worth naming: the user can act on it,
      // and silence would read as "Aria had no ideas" when she was never asked.
      if ([402, 403].includes(err?.response?.status)) {
        ariaSays(t('ariaStudio.projectIdeas.insufficientCredits'));
      } else if (err?.response?.data?.code !== 'NOT_ENOUGH_CV') {
        console.error('project ideas failed', err);
      }
      return [];
    } finally {
      setIdeasBusy(false);
    }
  };

  // Build-track projects hub. Offer ideas first — but fall through to today's blank
  // project on an ungrounded CV, a failed fetch or an empty result. That fallthrough is
  // what lets this ship without touching the section it fronts.
  const offerProjectIdeas = async () => {
    if (roleBusy || ideasBusy) return;
    // Feature OFF → the same fallthrough the empty-ideas case already uses: the normal
    // blank-project flow (type chip → interview), with nothing generated and nothing charged.
    if (!STUDIO_PROJECT_IDEAS_ENABLED) {
      enterSection('project');
      return;
    }
    if (!draftId || !cvGroundedForIdeas()) {
      enterSection('project');
      return;
    }
    const ideas = await fetchProjectIdeas('build');
    if (!ideas.length) {
      enterSection('project');
      return;
    }
    setPhase('build:project-ideas');
  };

  // "Build this with Aria." Creates the project under the idea's title, replays the type
  // pick as a REAL thread turn — the backend's project prompt reads the type from the
  // thread, not from a parameter — and hands over to the normal interview. No new
  // charging path and no new interview code.
  //
  // NOT named `useIdea`: rules-of-hooks reads any `useX` as a hook and rejects calling it
  // from a JSX callback.
  const buildFromIdea = async (idea, contextArg) => {
    if (!idea || roleBusy) return;
    const context = contextArg || cvData?.studioPending?.context || 'build';
    // Read BEFORE addProject, which is what makes the list non-empty. Same rule as
    // enterSection: the first project of a new CV is Aria continuing the build.
    const hadProjects = (cvData?.projects || []).length > 0;
    setRoleBusy('next');
    try {
      const sortId = await addProject({ title: idea.title });
      if (!sortId) return; // addProject already toasted
      setProjectIdeas(null);
      await persistStudioPending(null);

      const typeDef = PROJECT_TYPES.find((pt) => pt.key === idea.type) || PROJECT_TYPES[0];
      // pickProjectType's EXACT pair, so the type chip is skipped rather than re-asked.
      const typeTurns = [
        { who: 'user', text: t(typeDef.messageKey), selected: true },
        { who: 'projecttype', sortId, type: typeDef.key, labelKey: typeDef.labelKey },
      ];

      if (context === 'fix') {
        // A "Build this" from inside a FIX must land in the FIX loop, so finishFix still
        // closes the session and re-scores. Same marker startInterview writes.
        const fix = openFix(messages);
        push(...typeTurns, {
          who: 'fixstart',
          mode: 'coach',
          sectionKey: fix?.sectionKey || 'projects',
          sectionLabel: fix?.sectionLabel,
          missingKeywords: fix?.missingKeywords || [],
          entry: { section: 'project', sortId, title: idea.title },
        });
        setPhase('fix:coach');
      } else {
        push(...typeTurns, {
          who: 'pinrole',
          sortId,
          section: 'project',
          cancellable: hadProjects,
        });
        setPhase('build:project');
      }

      // An ARIA turn, NOT a user one. The idea is a PROPOSAL: putting its one-liner in
      // the user's mouth would have Aria claiming they'd already built it.
      ariaSays(t('ariaStudio.chat.projectIdeaOpener', { title: idea.title }));
    } finally {
      setRoleBusy(null);
    }
  };

  // "None of these" — exactly the blank project they'd have got without the card.
  const startBlankProject = async (contextArg) => {
    const context = contextArg || cvData?.studioPending?.context || 'build';
    setProjectIdeas(null);
    await persistStudioPending(null);
    if (context !== 'fix') {
      enterSection('project');
      return;
    }
    if (roleBusy) return;
    setRoleBusy('next');
    try {
      const sortId = await addProject();
      if (!sortId) return;
      // A brand-new blank project inside a fix — no title and no type yet, so the neutral
      // opener is the honest one. The type chip comes next and shapes everything after.
      startInterview({ sortId, title: '' }, projectAchievementsOpener('', null));
    } finally {
      setRoleBusy(null);
    }
  };

  const skipProjectIdeas = async (contextArg) => {
    const context = contextArg || cvData?.studioPending?.context || 'build';
    setProjectIdeas(null);
    await persistStudioPending(null);
    if (context === 'fix') cancelFix();
    else skipSection('project', 'projectsdone');
  };

  // ─── The cross-history hunt ───
  //
  // One employer requirement, hunted across the user's WHOLE history. It deliberately
  // does NOT pin an entry: the answer may live in a job three roles back, a course, or a
  // side project, and pinning one row would frame the question too narrowly.
  //
  // Kept in component state rather than a transcript marker because a hunt is a short
  // detour, not a section of the build — it ends the moment the user answers, and
  // whatever it proves is persisted server-side against the entry they named.
  const [activeHunt, setActiveHunt] = useState(null);

  // A hunt OFFERED at the end of an entry interview (the server decides what may be
  // offered — see huntOffersForEntry). Deliberately ephemeral rather than a transcript
  // marker: an offer is a "right now" thing, and persisting it would leave a live chip in
  // history for a requirement the user may since have declined. The durable route to the
  // hunt is the gap chips on the skills card, which are recomputed from the draft.
  const [huntOffer, setHuntOffer] = useState(null);

  // The prompt/form card has stood down because the user started talking instead of tapping.
  // Presentation only — the phase is untouched, so nothing about where they are has changed.
  const [cardStoodDown, setCardStoodDown] = useState(false);

  // The section-menu row currently on screen. It is assembled a long way below this point,
  // and the send handler needs it to tell Aria which card the user is looking at — so it is
  // mirrored into a ref rather than reached for across the temporal dead zone.
  const nextSectionRef = useRef(null);

  // requirementId → the server's verdict for a hunt already answered this session.
  const [huntedRequirements, setHuntedRequirements] = useState({});

  // ─── A message that didn't get through ───
  //
  // A failed turn used to leave the user's message sitting in the thread looking sent,
  // with an Aria bubble underneath explaining the problem. The only way forward was to
  // retype it — and because the failure text was pushed as a real message, it persisted
  // into the transcript and got sent back to the model as if Aria had said it.
  //
  // Now the failure is marked ON the message that failed. It renders as "Not sent" with a
  // Retry button, and clearing the mark is what sending again does. `failed` is a plain
  // flag: the payload builder maps messages to { who, text }, so it never reaches the
  // model, and derivePhase ignores anything it doesn't recognise.
  //
  // `via` records WHO was sending when it failed, because the thread has more than one
  // sender: a question typed at the section hub is a general turn, but the same box
  // during a role interview is SectionCoach's. Without it, retrying an interview answer
  // re-sent it as an unfocused question — to a different endpoint shape, on a different
  // meter, and out of the interview it belonged to.
  const markLastUserFailed = (reasonKey, via = null) => {
    setMessages((prev) => {
      const at = prev.map((m) => m.who).lastIndexOf('user');
      if (at === -1) return prev;
      const next = [...prev];
      next[at] = { ...next[at], failed: reasonKey, ...(via ? { failedVia: via } : {}) };
      return next;
    });
  };

  // `fromUser` says the turn was driven by a message they typed — which is the only case
  // where there is something to mark as not-sent and resend. The opening probe carries no
  // user message (it fires off a marker), so a failure there has nothing to retry and
  // keeps the old closing behaviour.
  const runHuntTurn = async (requirementId, thread, mode, fromUser = false) => {
    setThinking(true);
    try {
      const r = await CVService.coachChat({
        draftId,
        currentStepId: 'skills',
        messages: thread
          .filter((m) => m.who === 'aria' || m.who === 'user')
          .map((m) => ({ who: m.who, text: m.text })),
        // The probe IS this turn's trigger, so the opening one carries no user message —
        // the server allows that for a probe and only a probe.
        probe: { requirementId, mode: mode || activeHunt?.mode || 'open' },
        studioInterview: true,
        stage: careerStage,
        model: modelId,
      });
      push({
        who: 'aria',
        text: r.reply,
        suggestions: r.suggestions,
        huntTurn: true,
        // Rides on the MESSAGE so the thumbs still know what they rate after a refresh,
        // exactly like layout/blocks below. It never goes back to the model: the payload
        // builder maps each turn down to { who, text }.
        feedbackId: r.feedbackId,
      });
      if (r.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
      }
      // The server VERIFIED the answer before writing anything — probeResult.status is its
      // verdict, not the model's. Anything short of a clean confirmation leaves the CV
      // untouched, which is the honest outcome.
      if (r.probeResult) {
        setActiveHunt(null);
        // Remember the verdict so the gap chip stops offering a hunt it has already had.
        // The review groups are a snapshot from the last generation and cannot know.
        setHuntedRequirements((prev) => ({ ...prev, [requirementId]: r.probeResult.status }));
        await refreshDraft?.();
      } else if (r.intent === 'answer') {
        // An exploring conversation that ran its course without landing on an answer. The
        // hunt lets go and the chat returns to normal — nothing recorded, which is the right
        // outcome for something that was only ever a question. Deliberately NOT marked in
        // huntedRequirements: they may well come back to it.
        setActiveHunt(null);
      }
      return r;
    } catch (e) {
      // Their answer to the hunt didn't get through. Mark it and LEAVE THE HUNT OPEN, so
      // Retry sends it straight back into the same hunt (send() routes on activeHunt).
      // Closing the hunt here used to throw away the probe as well as the answer.
      if (fromUser) {
        markLastUserFailed(failureReason(e));
        return null;
      }
      const code = e?.response?.data?.code;
      push({
        who: 'aria',
        text:
          code === 'INSUFFICIENT_CREDITS'
            ? t('ariaStudio.chat.proNeedsCredits')
            : code === 'BUILD_LIMIT_REACHED'
              ? t('ariaStudio.chat.chatLimitReached')
              : t('ariaStudio.chat.chatUnreachable'),
      });
      setActiveHunt(null);
      return null;
    } finally {
      setThinking(false);
    }
  };

  const startHunt = async (requirementId, name) => {
    if (!draftId || thinking) return;
    // Taking the offer consumes it, whichever entry point opened this.
    setHuntOffer(null);
    // Press for an answer only where one has somewhere to go: mid-interview on an entry, a
    // verdict becomes a bullet. Tapping the checklist at any other moment is curiosity, and
    // pinning someone down for asking is the wrong trade.
    const mode = coachDrivesPin ? 'build' : 'open';
    setActiveHunt({ requirementId, name, mode });
    // A MARKER, not a message. This used to push a sentence into the user's own bubble
    // ("Can we check whether I've done X anywhere?") styled exactly like something they had
    // typed — the one place in the Studio that put words in their mouth. Their side of the
    // transcript now only ever holds what they actually wrote.
    push({ who: 'hunt', name });
    await runHuntTurn(requirementId, messages, mode);
  };

  // The send of whichever SectionCoach is driving, or null — it registers itself on every
  // render (see its onRegisterSend). This is how Retry reaches back into the interview.
  const coachSendRef = useRef(null);

  // Send it again. Drops the failed copy first so the retry doesn't leave a duplicate of
  // their own message in the thread — the thing they were doing by hand.
  const retryFailed = (index) => {
    const message = messages[index];
    if (!message || thinking) return;
    // An interview answer goes back to the interview. The coach drops `failed` messages
    // from its own window, so the copy still sitting in its (not yet re-rendered) props
    // can't reach the model twice or count as a spent turn.
    const coach = message.failedVia === 'coach' ? coachSendRef.current : null;
    // Mid-turn: its send would refuse, and the message would already be gone. Do nothing,
    // exactly as the `thinking` guard above does for a general turn.
    if (coach?.busy) return;
    setMessages((prev) => prev.filter((_, at) => at !== index));
    // No coach registered means the interview has since closed — the general sender is
    // the only one left, and it is a better home for their words than a dead button.
    if (coach) {
      coach.send(message.text);
      return;
    }
    send(message.text);
  };

  const send = async (raw) => {
    const text = (raw ?? input).trim();
    if (text.length < 2 || thinking) return;
    // A message marked `failed` never reached the server, so it is not part of the
    // conversation and must not ride along in the payload — least of all on a retry,
    // where it is the very message being resent.
    const next = [...messages.filter((m) => !m.failed), { who: 'user', text }];
    push({ who: 'user', text });
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    // They chose to talk rather than tap. The card steps aside for the conversation and
    // waits as a line they can tap to come back to.
    setCardStoodDown(true);

    // A hunt owns the conversation until it resolves, so the user's answer goes back to
    // the hunt rather than to the general coach. An exploring hunt lets go on its own once
    // the conversation moves on (see the intent:'answer' branch in runHuntTurn).
    if (activeHunt) {
      await runHuntTurn(activeHunt.requirementId, next, activeHunt.mode, true);
      return;
    }

    // In a build session the docked input is for REAL questions — "should I include a
    // job I was only in for 3 months?" — so route it to the existing unfocused coach
    // rather than nudging the user back at a card. Crucially it's UNFOCUSED: no
    // `focus` means no build-with turn, so the pinned role is not touched by asking.
    if (draftId && phase.startsWith('build:')) {
      setThinking(true);
      try {
        const r = await CVService.coachChat({
          draftId,
          // A pinned entry pins the section; otherwise the phase names it. This was one
          // long ternary whose last branch was the empty string — which is how a question
          // asked at the career-stage card reached the server with no location on it.
          currentStepId: pinnedEntry
            ? stepIdForPhase(`build:${pinnedSectionKey}`)
            : stepIdForPhase(phase),
          messages: next
            .filter((m) => m.who === 'aria' || m.who === 'user')
            .map((m) => ({ who: m.who, text: m.text })),
          model: modelId,
          // The step id says which SECTION they are in; this says which CARD is in front
          // of them, which is what "can you explain the three options?" was about.
          screen: screenContext({
            phase,
            t,
            nextSection: nextSectionRef.current,
            entryStage: pinnedStage,
            sectionKey: pinnedSectionKey,
          }),
          // Every other call site sends this. Leaving it off here meant the ONE surface
          // where people ask open questions was also the one that forgot they had said
          // they were a student. The server still infers from the draft when absent.
          stage: careerStage,
          // no focus → a general answer, metered by the shared daily allowance
        });
        // layout/blocks ride along on the MESSAGE, so the card survives a refresh with
        // the rest of the transcript. They never reach the model: the payload builder maps
        // each turn down to { who, text }, so the window stays exactly as cheap as before.
        push({
          who: 'aria',
          text: r.reply,
          layout: r.layout,
          blocks: r.blocks,
          feedbackId: r.feedbackId,
        });
        // Metered turn (flagship, or past the daily free pool) → refresh the wallet pill.
        if (r.remainingCredits != null) {
          window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
        }
      } catch (e) {
        // Mark THEIR message as not-sent rather than pushing an Aria bubble. The bubble
        // was permanent — it persisted into the transcript and went back to the model on
        // the next turn as something Aria had supposedly said — and it left no way
        // forward but retyping.
        markLastUserFailed(failureReason(e));
      } finally {
        setThinking(false);
      }
      return;
    }

    // Tailor intake stays card-driven; free typing gets a nudge back to the card in play.
    ariaSays(
      phase === 'results'
        ? t('ariaStudio.chat.freeTypingResults')
        : t('ariaStudio.chat.freeTypingOther')
    );
  };

  // The brief rides on the jobcard marker, so the confirm card re-renders from history
  // after a refresh without re-previewing.
  const latestJob = [...messages].reverse().find((m) => m.who === 'jobcard');
  // The prep track's own job marker. Deliberately separate from `jobcard` above — see
  // studioFlow.derivePhase for why the two tracks cannot share one marker name.
  const latestPrepJob = [...messages].reverse().find((m) => m.who === 'prepjob');
  const latestPrepResult = [...messages].reverse().find((m) => m.who === 'prepresult');
  // The live snapshot off the draft — NOT off a marker, so a free recompute updates
  // every card without rewriting history.
  const scan = cvData?.studioScan;
  // Progress is DERIVED from the live document on every render — never stored — so the
  // roadmap and the panel can't claim a section is done when it's actually empty.
  const progress = buildProgress(cvData, messages);
  const savedStudioThread = cvData?.coachChats?.studio;
  const waitingForSavedThread =
    !!draftId &&
    Array.isArray(savedStudioThread) &&
    savedStudioThread.length > 0 &&
    messages.every((message) => message._opening);
  const restoringSession = !working && (loading || waitingForSavedThread || restoringPrep);
  const studioTransition = restoringSession ? 'restore' : openingStudio ? 'opening' : null;
  // Capped on a phone: this overlay covers the whole chat column, which on a narrow
  // screen is the whole screen, and 56px there reads as an illustration not a spinner.
  const openingOrbit = useOrbitSize(studioTransition === 'opening' ? 56 : 48);
  // The fix session in play, read from the markers — so it survives a refresh exactly
  // the way the phase does.
  const activeFix = openFix(messages);
  // Placeholder rows are excluded for the same reason completeness ignores them: a blank
  // entry the Studio created to hold a _sortId is not something the user can choose to
  // sharpen, and offering it as "Untitled" sends the coach at an empty document.
  const fixEntries = (cvData?.[ENTRY_SOURCE[activeFix?.sectionKey]?.list] || [])
    .filter(hasSubstance)
    .map((e) => ({
      sortId: e._sortId,
      title: e.title,
      company: e.company,
      description: e.description,
    }));
  // The projects FIX with nothing to sharpen. 1.2d gave that empty picker a builder link
  // and a dismiss; PROPOSALS are the better first answer, so the card is swapped for
  // ideas — and only while there are ideas (or a fetch in flight), so an empty result
  // falls back to the picker's own empty state rather than spinning forever.
  const fixWantsIdeas =
    activeFix?.mode === 'pick' && activeFix?.sectionKey === 'projects' && fixEntries.length === 0;
  const showFixIdeas = fixWantsIdeas && (ideasBusy || !!projectIdeas?.length);

  // Mounting IS the ask on this path — there's no row to tap. `ideasAskedRef` is what
  // keeps a PAID endpoint out of the render loop when it comes back empty (or 403).
  useEffect(() => {
    // Feature OFF → never fetch. The picker's own empty state shows instead, exactly as
    // it does today when the fetch comes back with no ideas.
    if (!STUDIO_PROJECT_IDEAS_ENABLED) return;
    if (phase !== 'fix:pick' || !fixWantsIdeas) return;
    if (ideasAskedRef.current || ideasBusy || projectIdeas) return;
    fetchProjectIdeas('fix');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, fixWantsIdeas]);

  // ─── Focus mode: publish WHICH entry Aria is working on ───
  //
  // A derived MIRROR, not a second source of truth. The interview already lives in the
  // phase and the markers; this restates it as the one thing the Live Preview needs —
  // { section, sortId } — so it can MARK that row and lock its controls. Exactly three
  // states count as "Aria is working on this entry":
  //
  //   build:<section> with a pin  → the field capture / achievements interview
  //   fix:coach with an entry     → the tailor interview
  //   fix:rewrite with a target   → the before → after rewrite
  //
  // Anything else is null, so the marker disappears the moment the interview closes —
  // a fixend, an unpin, or simply moving back to results/build:sections.
  //
  // ONE effect, over primitives. Every branch is derived from state that already
  // re-renders this component, so a single recompute is both cheaper and harder to get
  // wrong than setting focus from inside each of the handlers that open one. The deps
  // are the extracted section/sortId strings rather than the marker objects, which is
  // what keeps this from re-firing on unrelated transcript pushes — and, because a
  // useState setter is stable and the effect only runs when a dep actually changes,
  // publishing a fresh object here cannot feed back into a loop.
  const focusedPinSortId =
    String(phase).startsWith('build:') && pinnedEntry ? pinnedEntry._sortId : null;
  const focusedFix = phase === 'fix:coach' ? activeFix?.entry : null;
  const focusedRewrite = phase === 'fix:rewrite' ? rewriteTarget?.entry : null;
  const focusedFixSection = focusedFix?.section || null;
  const focusedFixSortId = focusedFix?.sortId || null;
  const focusedRewriteSection = focusedRewrite?.section || null;
  const focusedRewriteSortId = focusedRewrite?.sortId || null;
  const focusNoticeSection = focusedPinSortId
    ? pinnedSectionKey
    : focusedFixSortId
      ? focusedFixSection
      : focusedRewriteSection;
  const focusNoticeSortId = focusedPinSortId || focusedFixSortId || focusedRewriteSortId;
  const focusNoticeTitle = focusedPinSortId
    ? pinnedEntry?.title
    : focusedFixSortId
      ? focusedFix?.title
      : focusedRewrite?.title;
  const focusNoticeCompany = focusedPinSortId
    ? pinnedEntry?.company
    : focusedFixSortId
      ? focusedFix?.company
      : focusedRewrite?.company;
  const focusNoticeKey = focusNoticeSortId ? `${focusNoticeSection}:${focusNoticeSortId}` : null;
  const focusNoticeRef = useRef(null);
  const focusNoticePrimedRef = useRef(false);

  // The Live Preview already receives this focus as derived state. Mirror its START and
  // END in the transcript too, so a user can see where an Aria interview began when they
  // return to the chat. The first restored state is only primed, never re-announced.
  useEffect(() => {
    const focusNotice = focusNoticeKey
      ? {
          section: focusNoticeSection,
          sortId: focusNoticeSortId,
          title: focusNoticeTitle,
          company: focusNoticeCompany,
        }
      : null;
    if (!focusNoticePrimedRef.current) {
      if (loading) return;
      const savedThread = (draftId && cvData?.coachChats?.studio) || [];
      const hasSavedThread = savedThread.length > 0;
      // WAIT FOR THE REHYDRATE. Priming from the pre-rehydrate messages would read the
      // focus as absent, and then the restored thread's pinned entry would arrive as a
      // CHANGE — pushing a spurious `focus` turn into a transcript that already records
      // where the interview began.
      //
      // This used to ask 'is the opening message still showing?', which was true only
      // by coincidence: the opener happened to be the placeholder before the thread
      // landed. The moment the mode chooser stopped being introduced by one (it says
      // everything the opener said, so the greeting above it was the same idea twice)
      // the guard silently stopped firing. Ask the real question instead — has what is
      // on screen caught up with what is stored?
      const rehydrated = messages.length >= savedThread.length && !messages.some((m) => m._opening);
      if (hasSavedThread && !rehydrated) return;
      focusNoticeRef.current = focusNotice;
      focusNoticePrimedRef.current = true;
      return;
    }

    const previous = focusNoticeRef.current;
    const previousKey = previous ? `${previous.section}:${previous.sortId}` : null;
    if (previousKey === focusNoticeKey) return;

    // AND ASK THE TRANSCRIPT, not just the ref.
    //
    // The priming above can settle a beat before the restored pin arrives, and then the
    // pin reads as a CHANGE and announces a focus the saved thread already ends with —
    // two identical "Focus · <role>" rules, one under the other, on every refresh.
    //
    // The ref tracks what THIS mount has seen; the thread knows what the user is actually
    // looking at. A marker that repeats the one already at the end of the conversation
    // tells them nothing, so it is the thread that gets the final say.
    const lastMarker = [...messages]
      .reverse()
      .find((m) => m?.who === 'focus' || m?.who === 'unfocus');
    const alreadySaid = focusNotice
      ? lastMarker?.who === 'focus' &&
        `${lastMarker.section}:${lastMarker.sortId}` === focusNoticeKey
      : !lastMarker || lastMarker.who === 'unfocus';

    if (!alreadySaid) {
      if (focusNotice) push({ who: 'focus', ...focusNotice });
      else if (previous) push({ who: 'unfocus' });
    }
    focusNoticeRef.current = focusNotice;
  }, [
    focusNoticeKey,
    focusNoticeSection,
    focusNoticeSortId,
    focusNoticeTitle,
    focusNoticeCompany,
    loading,
    draftId,
    cvData?.coachChats?.studio,
    messages,
  ]);

  useEffect(() => {
    if (focusedPinSortId) {
      // `cancellable` rides along so the preview panel can show or withhold its own
      // Cancel on the same rule, without re-deriving it from a transcript it never reads.
      setActiveEntry?.({
        section: pinnedSectionKey,
        sortId: focusedPinSortId,
        cancellable: pinCanCancel,
      });
    } else if (focusedFixSortId) {
      // The tailor track's sessions are always abandonable — cancelFix has been their
      // exit since before the build track had one — so they never withhold the control.
      setActiveEntry?.({
        section: focusedFixSection,
        sortId: focusedFixSortId,
        cancellable: true,
      });
    } else if (focusedRewriteSortId) {
      setActiveEntry?.({
        section: focusedRewriteSection,
        sortId: focusedRewriteSortId,
        cancellable: true,
      });
    } else {
      setActiveEntry?.(null);
    }
  }, [
    focusedPinSortId,
    pinnedSectionKey,
    pinCanCancel,
    focusedFixSection,
    focusedFixSortId,
    focusedRewriteSection,
    focusedRewriteSortId,
    setActiveEntry,
  ]);

  // The coach brings its own input while a build-with is open, so the docked one hides
  // entirely rather than sitting there disabled and competing for attention.
  // SectionCoach brings its own input whenever it's driving — the fix loop, or the
  // achievements stage of a pinned role.
  // The coach drives a pinned EXPERIENCE or PROJECT entry through its bullet interview.
  // It must stay mounted once the entry already HAS bullets (stage 'complete'), not only
  // while it has none ('achievements'): otherwise applying the first bullet flips the
  // stage to 'complete', tears the coach down, and ends the interview after one apply —
  // the user can never add a second thing to the same role. Education is excluded: it has
  // no achievements interview, so it must not mount the coach at 'complete'.
  //
  // This also subsumes the old pendingBulletsForPin case: a paid-but-unapplied generation
  // on an entry that already has bullets is 'complete' + coachable, so the coach mounts
  // and SectionCoach's own re-sync effect restores the pending results.
  const isCoachableSection = pinnedSectionKey === 'experience' || pinnedSectionKey === 'project';
  const coachDrivesPin =
    !!pinnedEntry &&
    // The whole-CV call runs the interview while it is open.
    !buildCallOpen &&
    isCoachableSection &&
    (pinnedStage === 'achievements' || pinnedStage === 'complete');
  const coachOwnsInput = phase === 'fix:coach' || coachDrivesPin;
  // Free chat is live throughout a build (asking a question must never be blocked by a
  // card), and after a scan. The tailor intake stays card-driven.
  const freeChatAllowed = phase === 'results' || phase.startsWith('build:');
  const inputDisabled =
    !!studioTransition ||
    working ||
    reading ||
    scanning ||
    applyingFix ||
    !!roleBusy ||
    !freeChatAllowed;
  // What the section menu offers next. Driven by which DONE markers exist rather than by
  // buildProgress, because "I have no projects" is a legitimate finished state that
  // completeness can't represent — the section is closed, but it will never tick.
  const closed = (marker) => messages.some((m) => m.who === marker);
  const nextSection = !closed('experiencedone')
    ? {
        key: 'experience',
        icon: (
          <SectionIcon section="experience" className="w-3.5 h-3.5 inline-block align-middle" />
        ),
        eyebrow: progress.status.experience
          ? t('ariaStudio.studioFlow.sections.experience')
          : t('ariaStudio.chat.nextUp'),
        blurb: progress.status.experience
          ? t('ariaStudio.chat.sectionMenu.experienceBlurbMore')
          : t('ariaStudio.chat.sectionMenu.experienceBlurbFirst'),
        cta: progress.status.experience
          ? t('ariaStudio.chat.sectionMenu.experienceCtaMore')
          : t('ariaStudio.chat.sectionMenu.experienceCtaFirst'),
        start: () =>
          advance(
            () => enterSection('experience'),
            t('ariaStudio.chat.thinking.openingWorkHistory')
          ),
        // Only offer to close work history once something is actually in it.
        skip: progress.status.experience ? () => skipSection('experience', 'experiencedone') : null,
        skipLabel: t('ariaStudio.chat.sectionMenu.experienceSkipLabel'),
      }
    : !closed('projectsdone')
      ? {
          key: 'project',
          icon: <SectionIcon section="project" className="w-3.5 h-3.5 inline-block align-middle" />,
          eyebrow: t('ariaStudio.chat.sectionMenu.projectsEyebrow'),
          blurb: t('ariaStudio.chat.sectionMenu.projectsBlurb'),
          cta: t('ariaStudio.chat.sectionMenu.projectsCta'),
          // Ideas FIRST, blank project second — offerProjectIdeas falls through to
          // exactly this section on an ungrounded CV, a failed fetch or no ideas.
          start: () => offerProjectIdeas(),
          skip: () => skipSection('project', 'projectsdone'),

          skipLabel: t('ariaStudio.chat.sectionMenu.projectsSkipLabel'),
        }
      : !closed('educationdone')
        ? {
            key: 'education',
            icon: (
              <SectionIcon section="education" className="w-3.5 h-3.5 inline-block align-middle" />
            ),
            eyebrow: t('ariaStudio.studioFlow.sections.education'),
            blurb: t('ariaStudio.chat.sectionMenu.educationBlurb'),
            cta: t('ariaStudio.chat.sectionMenu.educationCta'),
            start: () => enterSection('education'),
            skip: () => skipSection('education', 'educationdone'),
            skipLabel: t('ariaStudio.chat.sectionMenu.skipForNow'),
          }
        : !closed('certsdone')
          ? {
              key: 'certs',
              icon: (
                <SectionIcon section="certs" className="w-3.5 h-3.5 inline-block align-middle" />
              ),
              eyebrow: t('ariaStudio.chat.sectionMenu.certsEyebrow'),
              blurb: t('ariaStudio.chat.sectionMenu.certsBlurb'),
              cta: t('ariaStudio.chat.sectionMenu.certsCta'),
              start: () => setPhase('build:certs'),
              skip: () => {
                push({ who: 'certsdone', skipped: true });
                ariaSays(t('ariaStudio.chat.noProblem'));
              },
              skipLabel: t('ariaStudio.chat.sectionMenu.certsSkipLabel'),
            }
          : !closed('skillsdone')
            ? {
                key: 'skills',
                icon: (
                  <SectionIcon section="skills" className="w-3.5 h-3.5 inline-block align-middle" />
                ),
                eyebrow: t('ariaStudio.studioFlow.sections.skills'),
                blurb: t('ariaStudio.chat.sectionMenu.skillsBlurb'),
                cta: t('ariaStudio.chat.sectionMenu.skillsCta'),
                start: () => setPhase('build:skills'),
                skip: () => {
                  push({ who: 'skillsdone', skipped: true });
                  ariaSays(t('ariaStudio.chat.skillsSkipSaid'));
                },
                skipLabel: t('ariaStudio.chat.sectionMenu.skillsSkipLabel'),
              }
            : !closed('summarydone')
              ? {
                  key: 'summary',
                  icon: (
                    <SectionIcon
                      section="summary"
                      className="w-3.5 h-3.5 inline-block align-middle"
                    />
                  ),
                  eyebrow: t('ariaStudio.chat.sectionMenu.summaryEyebrow'),
                  blurb: t('ariaStudio.chat.sectionMenu.summaryBlurb'),
                  cta: t('ariaStudio.chat.sectionMenu.summaryCta'),
                  start: () => setPhase('build:summary'),
                  skip: () => {
                    push({ who: 'summarydone', skipped: true });
                    setPhase('build:done');
                    ariaSays(t('ariaStudio.chat.summarySkipSaid'));
                  },
                  skipLabel: t('ariaStudio.chat.sectionMenu.summarySkipLabel'),
                }
              : null;

  // Mirrored for the send handler above, which asks Aria about the card on screen.
  nextSectionRef.current = nextSection;

  // A card may own the stream only once nothing else does — no restore in flight, no
  // Aria turn mid-beat, no tailor-start or scan running.
  // ─── Standing down for the conversation ───
  //
  // Free chat is live throughout a build, so a user can ask Aria something while a card is
  // up — and the card used to sit there at full size, making the chat happen around a panel
  // that had nothing to do with it. Once they start talking, a card that is only ASKING
  // shrinks to a line they can tap to get back.
  //
  // Only prompts and forms take part. A card HOLDING something — generated skills, a summary
  // draft, rewrite rows, the scan results — is never shrunk: it is either paid-for work
  // awaiting a decision or the answer they came for, and hiding it is how it gets forgotten.
  const collapsibleCardLabel = (() => {
    if (pinnedEntry && pinnedStage === 'form')
      return t('ariaStudio.chat.cardCollapsed.form', {
        title: pinnedEntry.title || t('ariaStudio.chat.cardCollapsed.thisEntry'),
      });
    // A saved qualification asking "add another, or done?" is a PROMPT like any other:
    // it stands down when the user types instead of tapping, and the entry is safe on the
    // CV either way, so nothing is lost by shrinking it.
    if (pinnedEntry && pinnedSectionKey === 'education' && pinnedStage === 'complete')
      return t('ariaStudio.chat.cardCollapsed.educationSaved');
    if (pinnedEntry && (pinnedStage === 'type' || pinnedStage === 'entryType'))
      return t('ariaStudio.chat.cardCollapsed.type');
    if (phase === 'build:sections' && !pinnedEntry && nextSection)
      return t('ariaStudio.chat.cardCollapsed.section', { section: nextSection.eyebrow });
    if (phase === 'build:contact') return t('ariaStudio.chat.cardCollapsed.contact');
    if (phase === 'build:certs') return t('ariaStudio.chat.cardCollapsed.certs');
    if (phase === 'build:career-stage') return t('ariaStudio.chat.cardCollapsed.careerStage');
    if (phase === 'build:job') return t('ariaStudio.chat.cardCollapsed.job');
    return null;
  })();

  // Reset the moment the card changes: a NEW step is a new thing to look at, and being born
  // collapsed would hide the very prompt that just arrived.
  useEffect(() => {
    setCardStoodDown(false);
  }, [collapsibleCardLabel]);

  const cardCollapse = useMemo(
    () => ({
      collapsed: cardStoodDown,
      label: collapsibleCardLabel,
      expand: () => setCardStoodDown(false),
    }),
    [cardStoodDown, collapsibleCardLabel]
  );

  // Every phase of the prep track: pick a CV, capture the job, read the analysis.
  const inPrepSession = typeof phase === 'string' && phase.startsWith('prep:');

  // The COLD-REFRESH guard, and only that: until a remembered draft arrives the phase
  // cannot be known, and the mode chooser painted in the gap. Deliberately NOT while
  // switching sessions — there a draft is already bound, and blanking its cards for the
  // length of the fetch replaces one flicker with another.
  const ready =
    !(loading && !draftId) &&
    !studioTransition &&
    !thinking &&
    !working &&
    !reading &&
    !scanning &&
    !analyzing &&
    !roleBusy &&
    !transitionLabel;

  // WHERE THE ROLE BEING BUILT SHOWS. With a slot in the Studio's top row it is a round
  // pill up there (tapping it opens the role full screen); without one — a test, or any
  // other host — it keeps its old place, pinned at the top of the conversation.
  const placePinned = (node) =>
    buildSlot ? (
      createPortal(node, buildSlot)
    ) : (
      <div
        className={`sticky top-14 w-full sm:w-[94%] mx-auto pb-1.5 pt-0.5 ${
          // Above the backdrop when this card is the one open; under it when the
          // requirement bar is, because then this card is part of what you are
          // reading past.
          pinOpen ? 'z-40' : 'z-20'
        }`}
      >
        {node}
      </div>
    );

  // Tell the header whether a build pill is up, so the job pill beside it can step back
  // to its icon and give the role the centre.
  const buildPillUp = !!buildSlot && showPinnedEntryCard;
  useEffect(() => {
    onBuildPillChange?.(buildPillUp);
  }, [buildPillUp, onBuildPillChange]);
  useEffect(() => () => onBuildPillChange?.(false), [onBuildPillChange]);

  return (
    <div className="flex-1 min-h-0 w-full max-w-[760px] mx-auto flex flex-col px-4 pb-4 pt-0 bg-white dark:bg-slate-900">
      <div className="flex-1 min-h-0 relative">
        <AnimatePresence>
          {studioTransition && (
            <motion.div
              key={`studio-${studioTransition}`}
              // z-[9], one under the header's top band (z-10 in AriaStudio). At z-30 this
              // cover sat ON the band, so the ApplyRight theme's starfield showed as a cream
              // strip for the second or two the chat took to load, then popped in as the
              // cover faded (GENIUS, Dec 20). Nothing it has to hide sits higher: the pinned
              // card, the composer and the sheets all stand down while it is up.
              className="studio-load-cover absolute inset-0 z-[9] flex items-center justify-center px-6 bg-white dark:bg-slate-900"
              initial={reduce ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              role="status"
              aria-live="polite"
            >
              <div className="text-center">
                <span className="aria-orbit-slow inline-block">
                  <AriaOrbit size={openingOrbit} working />
                </span>
                <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  {t(
                    studioTransition === 'opening'
                      ? 'ariaStudio.chat.thinking.openingStudio'
                      : 'ariaStudio.chat.thinking.pickingUp'
                  )}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* The leading and trailing spacing belong to the scrollable transcript, not
            the outer chat shell or composer. The bottom lets the final card (and Aria's
            orbit beneath it) clear the docked input.

            ONE top value at every width. It used to be 16px on a phone, sized to sit
            under the header's 16px blurred fade; with that fade gone the 16px read as a
            gap, and taking it out entirely put the first line against the header. 12px is
            a breath, not a band — and being the same figure desktop already used, there
            is no longer a per-width rule to keep in step with a decoration. */}
        {/* The backdrop behind whichever sheet is open. A sibling of the scroller rather
            than a filter ON it: blurring the scroller would blur the pinned card too, and
            that card is sometimes the thing being read. z-20 puts it over the thread and
            under the dock (z-30), which is where the requirement bar lives. */}
        <AnimatePresence>
          {floatingOpen && (
            <motion.div
              key="floating-backdrop"
              aria-hidden="true"
              // ANIMATE THE BLUR, NEVER THE OPACITY.
              // Fading a backdrop-filter element in and out makes the browser rebuild and
              // re-composite the blurred layer on every frame, and mounting it creates that
              // layer from nothing — which is what read as the backdrop shaking on the way
              // in and out. Interpolating the blur RADIUS instead keeps opacity pinned at 1,
              // so there is one stable layer being resampled rather than an alpha blend of a
              // blur that is itself changing.
              //
              // No tint either, for the same reason it is one property and not three: a
              // white wash would have to fade, and its dark-mode value cannot ride in a
              // framer value without a theme lookup. A touch more blur does the same job.
              initial={reduce ? false : { backdropFilter: 'blur(0px)' }}
              animate={{ backdropFilter: 'blur(4px)' }}
              exit={{ backdropFilter: 'blur(0px)' }}
              transition={{ duration: reduce ? 0 : 0.22, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 z-20"
            />
          )}
        </AnimatePresence>
        <div
          ref={chatRef}
          className="absolute inset-0 chat-scroll flex flex-col gap-5 pt-28 pb-12 sm:pb-14"
        >
          {/* The role being built — pinned to the top of the SCROLL AREA, so it holds
              position as the conversation grows beneath it. Rendered from the draft
              entry, so free chat, an Aria turn, or a refresh all leave it untouched.
              Always starts collapsed so it remains a glanceable status bar and never
              competes with the active question. The user controls when it opens. */}
          {showPinnedEntryCard &&
            placePinned(
              <PinnedEntryCard
                variant={buildSlot ? 'pill' : 'card'}
                key={pinnedEntry._sortId}
                entry={pinnedEntry}
                onOpen={closeRequirementBar}
                onOpenChange={setPinOpen}
                collapseSignal={pinCollapse}
                section={pinnedSectionKey}
                typePicked={!!pinnedType}
                typeLabel={(() => {
                  const found = PROJECT_TYPES.find((pt) => pt.key === pinnedType);
                  return found ? t(found.labelKey) : '';
                })()}
                busy={roleBusy}
                messagePulse={pinMessage.sortId === pinnedEntry._sortId ? pinMessage.nonce : 0}
                reviewHint={
                  reviewHint?.sortId === pinnedEntry._sortId
                    ? t(
                        reviewHint.section === 'project'
                          ? 'ariaStudio.pinnedEntry.openProjectToReview'
                          : 'ariaStudio.pinnedEntry.openRoleToReview'
                      )
                    : ''
                }
                onReviewHintOpen={dismissReviewHint}
                // Starts COLLAPSED (the prop's own default) on every arrival — adding an
                // entry, editing one with Aria, or moving to the next. It used to open
                // itself so a first-timer would notice it, but arriving mid-conversation
                // to a panel that expands on its own and then collapses a few seconds
                // later reads as a glitch, and it covers the chat exactly when Aria is
                // asking something. The collapsed header is visible either way; opening
                // it is the user's call.
                onNextRole={nextEntry}
                onDone={finishSection}
                // The way OUT. Not "done" — done stamps the section finished and is gated
                // on the entry being complete; this just stops. Withheld on the first role
                // and first project of a new CV, where there is nothing to go back to.
                onCancel={pinCanCancel ? requestCancelFocus : undefined}
                // CORRECT one captured field, in place on the card. Straight through to
                // the same narrow field-overwrite the interview's own capture uses —
                // optimistic apply, {_id, <list>} save, rollback + toast on failure —
                // so a typo fix is the SAME write as the answer that made it, minus the
                // conversation. Deliberately NOT the capture path in `answer`: that one
                // also advances the stage and asks the next question, and re-asking
                // "what company?" because the user fixed the role title would restart an
                // interview they already finished.
                onFieldSave={async (patch) => {
                  const r = await applyEntryEdit(pinnedSectionKey, pinnedEntry._sortId, patch);
                  // A pencil-icon correction to the role/company/project name happens
                  // AFTER Aria has already asked for achievements against the old value —
                  // silently swapping it out from under her would leave the bullets she
                  // generates next referencing a name that's no longer on the entry.
                  // Speaking up here keeps her grounded in what's actually on the card.
                  if (r.ok && (patch.title !== undefined || patch.company !== undefined)) {
                    const value = (patch.title ?? patch.company ?? '').trim();
                    if (value) {
                      const key =
                        patch.company !== undefined
                          ? 'company'
                          : pinnedSectionKey === 'project'
                            ? 'projectTitle'
                            : 'roleTitle';
                      // …AND RE-ASK. The acknowledgement on its own was a reply with no
                      // question in it: the user was mid-interview, the only copy of what
                      // Aria wanted had scrolled off the top, and the correction pushed it
                      // further away. Asking again against the CORRECTED name also makes
                      // the transcript's last question the true one, which is what the
                      // next turn is answered against.
                      //
                      // Only at the achievements stage. Earlier than that the form is
                      // still being filled and its own card is asking; re-asking there
                      // would be Aria talking over a control the user is looking at.
                      const corrected = { ...pinnedEntry, ...patch };
                      const stage = roleStage(corrected, pinnedSectionKey, {
                        typePicked: !!pinnedType,
                      });
                      const ack = t(`ariaStudio.chat.fieldCorrected.${key}`, { value });
                      ariaSays(
                        stage === 'achievements'
                          ? `${ack}\n\n${achievementsAsk(corrected, pinnedSectionKey, pinnedType)}`
                          : ack
                      );
                    }
                  }
                  return r;
                }}
              />
            )}

          <AnimatePresence>
            {appliedReceipt && (
              <motion.div
                key={appliedReceipt.nonce}
                role="status"
                aria-live="polite"
                className="sticky top-28 z-30 self-center pointer-events-none max-w-[88%]"
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={
                  reduce
                    ? { opacity: [0, 1, 1, 0], y: [4, 0, 0, -8] }
                    : {
                        opacity: [0, 1, 1, 0],
                        x: ['0%', '0%', '0%', '34%'],
                        y: [12, 0, 0, -48],
                        scale: [0.96, 1, 1, 0.24],
                      }
                }
                transition={{ duration: reduce ? 0.7 : 1.45, times: [0, 0.16, 0.62, 1] }}
                onAnimationComplete={finishAppliedReceipt}
              >
                <div className="rounded-full border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 shadow-lg shadow-emerald-950/10 px-3.5 py-2 flex items-center gap-2 text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                  <span className="shrink-0 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[11px]">
                    ✓
                  </span>
                  <span className="truncate">
                    {t('ariaStudio.pinnedEntry.bulletReceipt', {
                      n: appliedReceipt.n,
                      title: appliedReceipt.title,
                    })}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {messages.map((m, i) => {
            // Typed messages keep the strong ink bubble. Guided choices use the quieter
            // selected-answer treatment so a returning user can read how they steered Aria.
            if (m.who === 'user') {
              if (m.selected) {
                return (
                  <SelectedAnswerBubble
                    key={i}
                    reduce={reduce}
                    eyebrow={m.eyebrowKey ? t(m.eyebrowKey) : undefined}
                  >
                    {m.text}
                  </SelectedAnswerBubble>
                );
              }
              return (
                <React.Fragment key={i}>
                  <div className="msg-row self-end flex max-w-[92%] flex-col items-end gap-0.5">
                    <motion.div
                      ref={(el) => {
                        msgDomRef.current[i] = el;
                      }}
                      className={`${USER_BUBBLE} ${m.failed ? 'opacity-60' : ''}`}
                      {...bubbleAnim('user', reduce)}
                    >
                      {m.text}
                    </motion.div>
                    {/* Said out loud, not typed. A quiet marker rather than a different
                        bubble: the words ARE the transcript either way, and a returning
                        user should be able to tell which parts of their CV came out of a
                        conversation — a spoken answer that reads oddly is usually a
                        transcription, not a change of mind. */}
                    {m.spoken && (
                      <span className="flex items-center gap-1 pr-2 text-[12px] text-slate-400 dark:text-slate-500">
                        <Mic className="h-3 w-3" aria-hidden="true" />
                        {t('ariaStudio.ariaLive.spokenLabel')}
                      </span>
                    )}
                    <CopyMessageButton text={m.text} />
                  </div>
                  {/* Didn't get through. Sits UNDER their own message so it is obvious
                      which one failed, and carries the way forward — retyping it was the
                      only option before. */}
                  {m.failed && (
                    <div className="self-end flex max-w-[92%] flex-col items-end gap-1 px-2 pb-1">
                      <p className="text-[12px] leading-snug text-slate-500 dark:text-slate-400 text-right">
                        {t(FAILURE_TEXT[m.failed] || FAILURE_TEXT.UNREACHABLE)}
                      </p>
                      <button
                        type="button"
                        onClick={() => retryFailed(i)}
                        disabled={thinking}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-[12px] font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-100 dark:hover:text-white"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('ariaStudio.chat.failed.retry')}
                      </button>
                    </div>
                  )}
                </React.Fragment>
              );
            }

            // ── Persisted markers — each one re-renders a completed step from history ──

            // Mode pick — a durable user-side echo of the fork taken.
            if (m.who === 'modepick') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {m.mode === 'build'
                    ? t('ariaStudio.modeChooser.buildTitle')
                    : m.mode === 'prep'
                      ? t('ariaStudio.modeChooser.prepTitle')
                      : t('ariaStudio.modeChooser.tailorTitle')}
                </SelectedAnswerBubble>
              );
            }

            // ── Prep track markers ──

            // The track opener. Like buildintro/buildstart it exists for derivePhase, not
            // for the reader — the conversation above it already said what is happening.
            if (m.who === 'prepstart') return null;

            // The CV under analysis — an answer the user gave, so it reads as theirs.
            if (m.who === 'prepcv') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {m.title}
                </SelectedAnswerBubble>
              );
            }

            // The job. Its text lives on the marker (latestPrepJob reads it back when the
            // form reopens); the role name is all that needs to be visible.
            if (m.who === 'prepjob') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {decodeEntities(m.jobTitle)}
                </SelectedAnswerBubble>
              );
            }

            // The analysis landed. The RESULT is not stored here — PrepResultsCard renders
            // the live record, so a letter generated afterwards updates the card without
            // rewriting history.
            if (m.who === 'prepresult') {
              // Decoded on the way out: analyses captured before the scraper learned to do
              // it are stored with their entities intact. The company is dropped when the
              // title already names it — scraped titles usually do.
              const role = decodeEntities(m.jobTitle);
              const employer = decodeEntities(m.company);
              const repeatsEmployer =
                !!employer && role.toLowerCase().includes(employer.toLowerCase());
              return (
                <StudioPhaseDivider key={i} reduce={reduce}>
                  {employer && !repeatsEmployer
                    ? t('ariaStudio.chat.prep.dividerWithCompany', {
                        jobTitle: role,
                        company: employer,
                      })
                    : t('ariaStudio.chat.prep.divider', { jobTitle: role })}
                </StudioPhaseDivider>
              );
            }

            // Job data lives on this message (read via latestJob lookups elsewhere);
            // RoleBriefCard is the sole visible confirmation of the captured job.
            if (m.who === 'jobcard') {
              return null;
            }

            // The CV that was picked as the source.
            if (m.who === 'cvpick') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {m.sourceTitle}
                </SelectedAnswerBubble>
              );
            }

            // The tailored copy landed — a compact action receipt for the clone.
            if (m.who === 'tailored') {
              return (
                <StudioReceipt
                  key={i}
                  reduce={reduce}
                  title={t('ariaStudio.chat.tailoredCopyCreated')}
                  detail={m.title}
                />
              );
            }

            // The user's confirmation is an answer, not an Aria success notification.
            if (m.who === 'briefcard') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {t('ariaStudio.chat.jobDetailsCorrect')}
                </SelectedAnswerBubble>
              );
            }

            // A scan happened — mark the phase change without adding another bubble. The
            // RESULT itself isn't stored in the
            // transcript: the cards below render the live studioScan snapshot, so a
            // free recompute updates them without rewriting history.
            if (m.who === 'scan') {
              return (
                <StudioPhaseDivider key={i} reduce={reduce}>
                  {t('ariaStudio.chat.fitScanComplete')}
                </StudioPhaseDivider>
              );
            }

            // A requirement was tapped on the job checklist. A marker, not a message — the
            // user pressed a chip, they did not type a question, and their side of the
            // transcript must never hold words they didn't write.
            if (m.who === 'hunt') {
              return (
                <StudioPhaseDivider key={i} reduce={reduce}>
                  {t('ariaStudio.chat.hunt.askedAbout', { name: m.name })}
                </StudioPhaseDivider>
              );
            }

            // Focus start / end — a thin boundary showing which role or project Aria is
            // interviewing on, plus the point where that focused conversation closed.
            if (m.who === 'focus' || m.who === 'unfocus') {
              const exited = m.who === 'unfocus';

              // A REPEAT SAYS NOTHING, SO IT DRAWS NOTHING.
              //
              // The write-side guard stops NEW duplicates, but the markers are persisted —
              // a thread that already collected three identical "Focus · <role>" rules
              // before the guard existed would keep showing all three forever, and no
              // amount of fixing the writer repairs a conversation already saved.
              //
              // Hidden rather than deleted: the stored transcript is the record of what
              // happened, and quietly rewriting someone's history to tidy a display bug is
              // a worse habit than rendering it kindly.
              const previousMarker = messages
                .slice(0, i)
                .reverse()
                .find((p) => p?.who === 'focus' || p?.who === 'unfocus');
              const repeatsPrevious =
                previousMarker?.who === m.who &&
                (exited ||
                  (String(previousMarker.sortId) === String(m.sortId) &&
                    previousMarker.section === m.section));
              if (repeatsPrevious) return null;
              return (
                <motion.div
                  key={i}
                  className="self-stretch my-1 flex items-center gap-2 px-1"
                  {...bubbleAnim('aria', reduce)}
                >
                  <span className="h-px flex-1 bg-slate-200/80 dark:bg-slate-700/60" />
                  <span className="shrink-0 flex items-center gap-1.5">
                    <span
                      className={`h-1 w-1 rounded-full ${
                        exited
                          ? 'bg-amber-400 dark:bg-amber-500'
                          : 'bg-emerald-400 dark:bg-emerald-500'
                      }`}
                    />
                    <span
                      className={`max-w-[240px] truncate text-[12px] font-semibold ${
                        exited
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {exited
                        ? t('ariaStudio.chat.focusExited')
                        : // A pinned BUILD entry has no title yet — it's captured later in
                          // the interview — so the fallback is what this crumb reads as for
                          // most of its life. "Untitled role" described that as a defect and
                          // never updated; a section-aware "New experience" describes what is
                          // actually happening. `section` rides along on the focus marker;
                          // experience is the safe default for older persisted markers that
                          // predate it.
                          `${t('ariaStudio.chat.focus')} · ${
                            m.title ||
                            t(
                              m.section === 'project'
                                ? 'ariaStudio.chat.focusNewProject'
                                : m.section === 'education'
                                  ? 'ariaStudio.chat.focusNewEducation'
                                  : 'ariaStudio.chat.focusNewExperience'
                            )
                          }${m.company ? ` · ${m.company}` : ''}`}
                    </span>
                  </span>
                  <span className="h-px flex-1 bg-slate-200/80 dark:bg-slate-700/60" />
                </motion.div>
              );
            }

            // Fix session boundaries — a thin hairline so scrolling the history shows
            // where a section's fix began and ended.
            if (m.who === 'fixstart' || m.who === 'fixend') {
              const ended = m.who === 'fixend';
              return (
                <motion.div
                  key={i}
                  className="self-stretch my-1 flex items-center gap-2 px-1"
                  {...bubbleAnim('aria', reduce)}
                >
                  <span className="h-px flex-1 bg-slate-200/80 dark:bg-slate-700/60" />
                  <span className="shrink-0 flex items-center gap-1.5">
                    <span
                      className={`w-1 h-1 rounded-full ${ended ? 'bg-amber-400' : 'bg-slate-900 dark:bg-white'}`}
                    />
                    <span
                      className={`text-[12px] font-semibold ${
                        ended
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-900/80 dark:text-white/80'
                      }`}
                    >
                      {ended
                        ? t('ariaStudio.chat.fixClosed')
                        : t('ariaStudio.chat.fixingSection', {
                            section:
                              // An entry title is the user's own content — never
                              // translated. Only the section name is resolved.
                              m.entry?.title ||
                              sectionLabel(t, { key: m.sectionKey, label: m.sectionLabel }) ||
                              t('ariaStudio.chat.sectionFallback'),
                          })}
                    </span>
                  </span>
                  <span className="h-px flex-1 bg-slate-200/80 dark:bg-slate-700/60" />
                </motion.div>
              );
            }

            // Applied record — durable, and deliberately score-free. It REFERENCES the
            // entry and what landed; the score lives on the snapshot, which moves on
            // every recompute. Re-reading this costs nothing: it's a receipt, not a call.
            if (m.who === 'applied') {
              const n = m.applied?.length ?? 0;
              return (
                <StudioReceipt
                  key={i}
                  reduce={reduce}
                  title={
                    m.what
                      ? t('ariaStudio.chat.addedWhat', { what: m.what })
                      : t('ariaStudio.chat.addedBullets', { count: n })
                  }
                  detail={
                    m.entry?.title || sectionLabel(t, { key: m.sectionKey, label: m.sectionLabel })
                  }
                />
              );
            }

            // Build-track markers. `buildintro` / `buildstart` are bookkeeping — they
            // record that the roadmap was accepted and the draft created — so they render
            // nothing; the conversation around them already tells that story.
            if (m.who === 'buildintro' || m.who === 'buildstart') return null;

            // `uploadintent` is pure bookkeeping (it records which roadmap button was
            // taken, so a refresh still knows a file is being waited on) and renders
            // nothing. `uploaddone` DOES render: what a paid import actually brought in
            // is a receipt the user should be able to scroll back to.
            if (m.who === 'uploadintent') return null;

            if (m.who === 'uploaddone') {
              if (m.skipped) {
                return (
                  <SelectedAnswerBubble key={i} reduce={reduce}>
                    {t('ariaStudio.chat.upload.typeInstead')}
                  </SelectedAnswerBubble>
                );
              }
              const counts = m.imported || {};
              return (
                <StudioReceipt
                  key={i}
                  reduce={reduce}
                  title={t('ariaStudio.chat.upload.receipt')}
                  detail={[
                    counts.experience
                      ? t('ariaStudio.chat.upload.nRoles', { count: counts.experience })
                      : null,
                    counts.projects
                      ? t('ariaStudio.chat.upload.nProjects', { count: counts.projects })
                      : null,
                    counts.education
                      ? t('ariaStudio.chat.upload.nEducation', { count: counts.education })
                      : null,
                    counts.skills
                      ? t('ariaStudio.chat.upload.nSkills', { count: counts.skills })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              );
            }

            if (m.who === 'careerstage') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {m.skipped
                    ? t('ariaStudio.chat.careerStage.skip')
                    : t(`ariaStudio.chat.careerStage.options.${m.stage}`)}
                </SelectedAnswerBubble>
              );
            }

            // The job answer, including "not yet" — worth showing, because a CV built
            // without a target is a deliberate choice the user should see recorded.
            if (m.who === 'buildjobdone') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {m.skipped
                    ? t('ariaStudio.chat.noSpecificJobYet')
                    : t('ariaStudio.chat.jobDetailsCorrect')}
                </SelectedAnswerBubble>
              );
            }

            // A finished entry, filed into the stream. References the entry by _sortId
            // rather than snapshotting its contents, so it always reflects the CV.
            if (m.who === 'rolerecord') {
              // Resolve the list from the marker's own `section` — both producers write
              // it ('experience' | 'project' | 'education', the SECTION_LIST keys).
              // Looking only in `experience` meant EVERY project and education record
              // resolved to null: the user finished a project, Aria said she'd wrapped it
              // up, and no receipt card ever appeared — on every render and every refresh.
              // Defaulting keeps markers written before `section` existed rendering.
              const section = m.section || 'experience';
              const live = (cvData?.[SECTION_LIST[section] || 'experience'] || []).find(
                (e) => e._sortId === m.sortId
              );
              if (!live) return null; // deleted since — don't show a ghost
              const n = bulletCount(live);
              // Each section names its entries with DIFFERENT fields: education has a
              // degree and a school rather than a title and a company, and a project has
              // no second line at all. The subtitle renders only when its field actually
              // exists, so a project can't trail a bare " · ".
              const title =
                (section === 'education' ? live.degree : live.title) ||
                t(
                  section === 'project'
                    ? 'ariaStudio.chat.untitledProject'
                    : 'ariaStudio.chat.untitledRole'
                );
              const subtitle =
                section === 'education' ? live.school : section === 'project' ? '' : live.company;
              return (
                <StudioReceipt
                  key={i}
                  reduce={reduce}
                  title={`${title}${subtitle ? ` · ${subtitle}` : ''}`}
                  detail={t('ariaStudio.chat.bulletsOnCv', { count: n })}
                />
              );
            }

            if (m.who === 'contactdone') {
              return (
                <SelectedAnswerBubble key={i} reduce={reduce}>
                  {t('ariaStudio.chat.contactDetailsCorrect')}
                </SelectedAnswerBubble>
              );
            }

            // Any remaining textless item is an internal flow marker (for example,
            // unpinrole/pinrole). It must persist for refresh recovery, but it is not an
            // Aria turn and must never fall through into an empty speech bubble.
            if (!m.text) return null;

            // Aria turn — in a box of its own, like Duet's (GENIUS, Dec 20 2026): light
            // grey in the light themes, white on ApplyRight's cream, a raised grey in dark
            // mode (palettes.css, .ar-aria-bubble). The text is near-black and a touch
            // heavier than before, at the same size. The whole reply arrives at once, the
            // way a chat message does, rather than typing itself in.
            return (
              <motion.div
                key={i}
                ref={(el) => {
                  msgDomRef.current[i] = el;
                }}
                className="aria-row self-start max-w-[92%] flex flex-col items-start gap-1.5"
                {...bubbleAnim('aria', reduce)}
              >
                <div className={ARIA_BUBBLE}>
                  <AriaMessageText
                    text={m.text}
                    typed={revealedRef.current.has(i)}
                    reduce={reduce}
                    onDone={() => revealedRef.current.add(i)}
                    bulletCopy={bulletCopy}
                  />
                </div>
                {/* The designed shape of the answer, when it earned one. A sibling in the
                    row rather than a child of the text, so the orbit stays the last item
                    and the prose above still reads on its own if this renders nothing. */}
                <AriaAnswerCard layout={m.layout} blocks={m.blocks} />

                {/* THE HUNT'S ANSWER LADDER. When Aria asks whether the user has a skill,
                    the server returns the five rungs to answer with — "I use it regularly"
                    down to "no, never". They were stored on the message and read by
                    NOTHING, so the ladder has been fetched, paid for and persisted on
                    every hunt turn while never once reaching the screen.

                    Only under the LAST message, and only while the hunt is still open: a
                    rung is answerable exactly as the next thing you say, and an older
                    question's rungs would silently answer the wrong one. */}
                {m.huntTurn &&
                  activeHunt &&
                  !thinking &&
                  i === messages.length - 1 &&
                  Array.isArray(m.suggestions) &&
                  m.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {m.suggestions.map((rung) => (
                        <button
                          key={rung}
                          type="button"
                          onClick={() => send(rung)}
                          className="rounded-full border border-slate-300 px-3 py-1.5 text-[13px] font-semibold text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {rung}
                        </button>
                      ))}
                    </div>
                  )}

                <AriaMessageActions text={m.text} feedbackId={m.feedbackId} />
              </motion.div>
            );
          })}

          {thinking && <AriaThinking variant="chat" />}
          {working && (
            <AriaThinking variant="draft" label={t('ariaStudio.chat.thinking.settingUpCopy')} />
          )}
          {reading && (
            <AriaThinking variant="chat" label={t('ariaStudio.chat.thinking.readingJob')} />
          )}
          {transitionLabel && <AriaThinking variant="chat" label={transitionLabel} />}
          {roleBusy && !transitionLabel && !thinking && (
            <AriaThinking variant="chat" label={t('ariaStudio.chat.thinking.notingThatDown')} />
          )}
          {scanning && (
            <AriaThinking
              variant="draft"
              label={t('ariaStudio.chat.thinking.readingCvAgainstJob')}
            />
          )}

          {/* The live card — always the LAST item in the stream, blooming from Aria's
              orbit and collapsing back into it. Never a phase-swap.

              The provider lets a PROMPT or FORM card stand down to a tappable line once the
              user starts talking (see AriaCard). Cards holding generated work read the same
              context but never have a label, so they are never shrunk. */}
          <CardCollapseProvider value={cardCollapse}>
            <AnimatePresence>
              {ready && phase === 'mode' && <ModeChooser key="mode" onPick={pickMode} />}

              {/* ── Prepare me for an interview ── */}

              {ready && phase === 'prep:cv' && (
                <PrepCvCard
                  key="prep-cv"
                  onPick={prepPickSavedCv}
                  onUploaded={prepUploadedCv}
                  busyId={analyzing ? 'busy' : null}
                />
              )}

              {ready && phase === 'prep:job' && (
                <JobCaptureCard
                  key="prep-job"
                  initialTitle={latestPrepJob?.jobTitle || ''}
                  initialDescription={latestPrepJob?.jobDescription || ''}
                  model={genModelId}
                  allowLink
                  // This button spends credits and starts the analysis. "Add" would be a
                  // quiet lie about both.
                  submitLabel={t('ariaStudio.prep.analyzeCta', { cost: analysisCost })}
                  onSubmit={prepCaptureJob}
                  onCancel={() => setPhase('prep:cv')}
                />
              )}

              {/* Outside the `ready` gate on purpose: `analyzing` is what CLOSES that gate,
                  so a card waiting on it would never appear. Scoped to the job step so
                  reopening a past analysis — which also sets `analyzing` — doesn't claim to
                  be running one. */}
              {analyzing && phase === 'prep:job' && (
                <PrepAnalyzingCard key="prep-analyzing" jobTitle={latestPrepJob?.jobTitle || ''} />
              )}

              {ready && phase === 'prep:results' && prepApp && (
                <PrepResultsCard
                  key="prep-results"
                  application={prepApp}
                  jobTitle={latestPrepResult?.jobTitle || latestPrepJob?.jobTitle || ''}
                  company={latestPrepResult?.company || ''}
                  onCoverLetter={prepCoverLetter}
                  onViewCoverLetter={viewCoverLetter}
                  generatingCoverLetter={generatingCoverLetter}
                  coverLetterFreeRemaining={coverLetterFreeRemaining}
                  genModelId={genModelId}
                  onGenModel={setGenModelId}
                  chatTier={tierOf(modelId)}
                />
              )}

              {/* ── Build track ── */}

              {ready && phase === 'build:roadmap' && showStartChoice && (
                <StartChoiceCard
                  key="start-choice"
                  state={startChoiceState}
                  callMinutes={callMinutes}
                  credits={displayCredits}
                  onCall={startWithCall}
                  onChat={startWithChat}
                  onGetCallTime={getCallTime}
                  busy={working}
                />
              )}

              {/* The roadmap waits on the engine check only when they came back from buying
                  call time, where the call opener may take its place. Otherwise it shows at
                  once: it used to wait every time, and a slow check left ARIA's "Here's how
                  it'll run" with no card under it (GENIUS, Dec 21 2026). */}
              {ready &&
                phase === 'build:roadmap' &&
                (buildCallKnown || startChoiceState !== 'paid') &&
                !showStartChoice && (
                  <BuildRoadmapCard
                    key="roadmap"
                    status={progress.status}
                    onStart={startFresh}
                    onUploadInstead={() => beginBuild('upload')}
                    starting={working}
                  />
                )}

              {/* The upload step, standing where the contact step otherwise would. */}
              {ready && phase === 'build:upload' && (
                <StudioUploadCard
                  key="upload"
                  draftId={draftId}
                  onImported={finishUpload}
                  onSkip={skipUpload}
                />
              )}

              {ready && phase === 'build:career-stage' && (
                <CareerStageAskCard
                  key="careerstage"
                  onPick={pickCareerStage}
                  onSkip={skipCareerStage}
                />
              )}

              {ready && phase === 'build:job' && !buildJobOpen && (
                <TargetJobAskCard
                  key="jobask"
                  onYes={() => setBuildJobOpen(true)}
                  onNo={buildSkipJob}
                />
              )}

              {/* Yes → the SAME capture form the tailor track uses.

                  `allowLink` is passed here for the same reason the prep card gets it: the
                  job people are aiming at almost always arrives as a URL, and without this
                  the only way to target a CV at a LinkedIn posting was to select the whole
                  advert by hand and paste it. The card owns the whole ladder already
                  (JSON-LD → DOM selectors → og:description, with a blocked read dropping
                  back to the form rather than passing a blurb off as the job), so this is a
                  prop, not a feature.

                  buildCaptureJob takes only { jobTitle, jobDescription }; the extra
                  jdSource/jobId the link path emits are ignored here on purpose. The Job
                  doc matters to the prep track, which analyses against it — the build track
                  wants the TEXT, and stores it on the draft. */}
              {ready && phase === 'build:job' && buildJobOpen && (
                <JobCaptureCard
                  key="buildjob"
                  initialTitle={editingJob ? latestJob?.jobTitle || '' : ''}
                  initialDescription={editingJob ? latestJob?.jobDescription || '' : ''}
                  model={genModelId}
                  allowLink
                  onSubmit={(job) => {
                    setBuildJobOpen(false);
                    buildCaptureJob(job);
                  }}
                  onCancel={() => {
                    if (editingJob) {
                      setEditingJob(false);
                      setBuildJobOpen(false);
                      setPhase('build:brief');
                    } else {
                      setBuildJobOpen(false);
                    }
                  }}
                />
              )}

              {ready && phase === 'build:brief' && (
                <RoleBriefCard
                  key="buildbrief"
                  brief={latestJob?.brief}
                  jobTitle={latestJob?.jobTitle}
                  onConfirm={confirmBuildBrief}
                  onEdit={editBuildBrief}
                />
              )}

              {/* Offered once the contact block is confirmed, above the section menu rather
                  than instead of it: saving a phone number to the profile is a convenience
                  and must never stand between someone and the next section. */}
              {ready &&
                phase === 'build:sections' &&
                !pinnedEntry &&
                contactSaveRows.length > 0 && (
                  <ContactSaveCard
                    key="contactsave"
                    rows={contactSaveRows}
                    saving={contactSaving}
                    onSave={saveContactDetails}
                    onDismiss={dismissContactSave}
                    onNeverAsk={neverAskContactSave}
                  />
                )}

              {/* The section menu — whatever is still unfinished, in builder order. */}
              {ready && phase === 'build:sections' && !pinnedEntry && nextSection && (
                <AriaCard
                  cardKey={`sections-${nextSection.key}`}
                  key={`sections-${nextSection.key}`}
                >
                  {/* Carries the illustrated brief for the six sections people walk into
                      cold; `certs` has no SECTION_INTRO entry and renders exactly the
                      plain card this used to be. */}
                  <SectionIntroCard
                    section={nextSection.key}
                    icon={nextSection.icon}
                    eyebrow={nextSection.eyebrow}
                    blurb={nextSection.blurb}
                    cta={nextSection.cta}
                    onStart={nextSection.start}
                    busy={roleBusy}
                    skip={nextSection.skip}
                    skipLabel={nextSection.skipLabel}
                    status={progress.status}
                  />
                </AriaCard>
              )}

              {/* Projects ask their TYPE first — it changes what makes the project worth
                reading, so asking afterwards would mean re-framing answers already given. */}
              {ready && pinnedEntry && pinnedSectionKey === 'project' && pinnedStage === 'type' && (
                <ProjectTypeCard
                  key={`ptype-${pinnedEntry._sortId}`}
                  busy={roleBusy}
                  onPick={pickProjectType}
                />
              )}

              {ready &&
                pinnedEntry &&
                pinnedSectionKey === 'experience' &&
                pinnedStage === 'entryType' && (
                  <ExperienceTypeCard
                    busy={roleBusy}
                    onPick={(entryType) => captureRoleField({ entryType })}
                  />
                )}

              {/* Cross-history hunt, offered right after an entry's bullets land. Never
                while one is already running, and never mid-transition. */}
              {huntOffer && !activeHunt && !thinking && !studioTransition && (
                <HuntOfferCard
                  key={`huntoffer-${huntOffer.requirementId}`}
                  name={huntOffer.name}
                  busy={!!roleBusy}
                  onAccept={() => startHunt(huntOffer.requirementId, huntOffer.name)}
                  onDecline={() => setHuntOffer(null)}
                />
              )}

              {/* Skills — the same consent → generate → SkillsCard → applySkills flow the
                CV builder runs, grounded on the roles and projects just captured. */}
              {ready && phase === 'build:skills' && (
                <SkillsBuildCard
                  key="skills"
                  phase={skillsData ? 'card' : 'consent'}
                  data={skillsData}
                  hasJob={!!cvData?.targetJob?.description}
                  existingSkills={cvData?.skills || []}
                  busy={roleBusy === 'skills'}
                  cost={costForActionTier('GENERATE_SKILLS', tierOf(genModelId)) ?? 10}
                  onGenerate={generateBuildSkills}
                  onAdd={addPickedSkills}
                  onProveSkill={startHunt}
                  onDecline={recordSkillDeclines}
                  huntedRequirements={huntedRequirements}
                  skillCount={skillCount}
                  onSkillCount={setSkillCount}
                  genModelId={genModelId}
                  onGenModel={setGenModelId}
                  chatTier={tierOf(modelId)}
                  onManual={addManualSkills}
                  addedCount={manualSkillsAdded}
                  onDone={finishManualSkills}
                  onSkip={async () => {
                    if (skillsData && !(await persistStudioPending(null))) return;
                    setSkillsData(null);
                    push({ who: 'skillsdone', skipped: true });
                    setPhase('build:sections');
                    ariaSays(t('ariaStudio.chat.skillsSkipSaid'));
                  }}
                />
              )}

              {/* Summary — LAST, so it can draw on everything above it. */}
              {ready && phase === 'build:summary' && (
                <SummaryFixCard
                  key="buildsummary"
                  draft={summaryDraft}
                  generating={summaryBusy}
                  applying={applyingFix}
                  wasReroll={summaryWasReroll}
                  careerStage={
                    careerStage ||
                    (cvData?.studioPending?.kind === 'summary' ? cvData.studioPending.stage : null)
                  }
                  cost={costForActionTier('GENERATE_SUMMARY', tierOf(genModelId)) ?? 3}
                  genModelId={genModelId}
                  onSelectGenModel={setGenModelId}
                  chatTier={tierOf(modelId)}
                  onGenerate={generateBuildSummary}
                  onApply={applyBuildSummary}
                  onCancel={async () => {
                    if (!(await persistStudioPending(null))) return;
                    setSummaryDraft('');
                    push({ who: 'summarydone', skipped: true });
                    setPhase('build:done');
                    ariaSays(t('ariaStudio.chat.summarySkipSaid'));
                  }}
                />
              )}

              {/* Build finish — CV health and contents, never a fabricated match score. */}
              {ready && phase === 'build:done' && (
                <FinishCard
                  key="buildfinish"
                  mode="build"
                  scan={{ title: cvData?.title }}
                  progress={progress}
                  contents={{
                    roles: (cvData?.experience || []).length,
                    projects: (cvData?.projects || []).length,
                    skills: (cvData?.skills || []).length,
                  }}
                  draftId={draftId}
                  onOpenEditor={
                    onOpenStudio || (() => window.open(`/resume/${draftId}`, '_blank', 'noopener'))
                  }
                  onOpenPanel={onOpenPanel}
                  onTailor={tailorThisCv}
                  // Only offered when a job was actually supplied at build-start —
                  // otherwise there is nothing to match against.
                  onScan={cvData?.targetJob?.description ? runScan : null}
                  scanCost={scanCost}
                />
              )}

              {/* Aria's three PROPOSALS, in front of the blank project. Reached only when
                the fetch actually returned ideas — every other outcome already fell
                through to enterSection('project'). */}
              {ready && phase === 'build:project-ideas' && !!projectIdeas?.length && (
                <ProjectIdeasCard
                  key="buildideas"
                  ideas={projectIdeas}
                  onUse={(idea) => buildFromIdea(idea, 'build')}
                  onStartBlank={() => startBlankProject('build')}
                  onSkip={() => skipProjectIdeas('build')}
                />
              )}

              {/* Certifications — a light sub-list of education. No AI, no credits. */}
              {ready && phase === 'build:certs' && (
                <CertificationsCard
                  key="certs"
                  certifications={cvData?.certifications || []}
                  busy={roleBusy}
                  onAdd={addCertification}
                  onRemove={removeCertification}
                  onDone={() =>
                    advance(() => {
                      push({ who: 'certsdone' });
                      setPhase('build:sections');
                      ariaSays(t('ariaStudio.chat.certsDone'));
                    }, t('ariaStudio.chat.thinking.certsSaved'))
                  }
                />
              )}

              {/* Capture — every scalar field for this entry, gathered in ONE form. */}
              {ready && pinnedEntry && pinnedStage === 'form' && (
                <EntryCaptureCard
                  key={`capture-${pinnedEntry._sortId}`}
                  entry={pinnedEntry}
                  section={pinnedSectionKey}
                  busy={roleBusy === 'field'}
                  onSubmit={captureRoleField}
                />
              )}

              {/* A saved qualification is a FINISHED entry — education has no achievements
                stage after its form, so this is where the conversation would otherwise
                stop. Both actions call the same handlers the pinned card's buttons do;
                the point is that they're visible, in the conversation, rather than behind
                a card that starts collapsed. */}
              {ready &&
                pinnedEntry &&
                pinnedSectionKey === 'education' &&
                pinnedStage === 'complete' && (
                  <EducationSavedCard
                    key={`edsaved-${pinnedEntry._sortId}`}
                    heading={[pinnedEntry.degree, pinnedEntry.school].filter(Boolean).join(' · ')}
                    busy={roleBusy}
                    onAddAnother={nextEntry}
                    onDone={finishSection}
                  />
                )}

              {ready && phase === 'build:contact' && (
                <ContactConfirmCard
                  key="contact"
                  personalInfo={cvData?.personalInfo || {}}
                  saving={applyingFix}
                  onChange={(info) => updateCvData({ personalInfo: info })}
                  onConfirm={confirmContact}
                />
              )}

              {/* "New CV" — V1 hands off to the CV builder rather than pretending to
                build in chat. The copy says so outright: an honest handoff beats a
                half-working in-chat build, and the round trip back here is the point. */}
              {ready && phase === 'build' && (
                <AriaCard cardKey="build" key="build">
                  <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                      {t('ariaStudio.chat.buildNewCvHeading')}
                    </p>
                    <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {t('ariaStudio.chat.buildNewCvBody')}
                    </p>
                    <div className="mt-4 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPhase('mode')}
                        className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 px-2 py-1.5 rounded-lg transition-colors"
                      >
                        {t('common.back')}
                      </button>
                      <a
                        href="/cv-builder/new/target-job"
                        className="btn-primary px-5 py-2 text-sm no-underline"
                      >
                        {t('ariaStudio.chat.openTheBuilder')} →
                      </a>
                    </div>
                  </div>
                </AriaCard>
              )}

              {ready && phase === 'job' && (
                <JobCaptureCard
                  key="job"
                  initialTitle={editingJob ? latestJob?.jobTitle || '' : ''}
                  initialDescription={editingJob ? latestJob?.jobDescription || '' : ''}
                  model={genModelId}
                  onSubmit={captureJob}
                  onCancel={() => {
                    if (editingJob) {
                      setEditingJob(false);
                      setPhase('brief');
                    } else {
                      setPhase('mode');
                    }
                  }}
                />
              )}

              {ready && phase === 'brief' && (
                <RoleBriefCard
                  key="brief"
                  brief={latestJob?.brief}
                  jobTitle={latestJob?.jobTitle}
                  onConfirm={confirmBrief}
                  onEdit={editBrief}
                />
              )}

              {ready && phase === 'cv' && (
                <CvPickerCard
                  key="cv"
                  busyId={pickBusyId}
                  onPick={pickCv}
                  onCancel={() => setPhase('brief')}
                />
              )}

              {/* The scan offer — the one charged action, priced before it's taken. */}
              {ready && phase === 'scanoffer' && (
                <AriaCard cardKey="scanoffer" key="scanoffer">
                  <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                        {t('ariaStudio.chat.scanOffer.heading')}
                      </p>
                      <span className="shrink-0 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        −{scanCost} cr
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {t('ariaStudio.chat.scanOffer.body')}
                    </p>
                    <button
                      type="button"
                      onClick={runScan}
                      className="btn-primary w-full mt-3 py-2 text-sm"
                    >
                      {t('ariaStudio.chat.scanOffer.cta')}
                    </button>
                  </div>
                </AriaCard>
              )}

              {/* Results — the verdict, then the section-by-section breakdown. Both read
                the live snapshot, so a recompute refreshes them in place. */}
              {ready && phase === 'results' && scan && (
                <ScoreCard
                  key="score"
                  scan={scan}
                  isDrafted={cvData?.targetJob?.source === 'ai_drafted'}
                />
              )}
              {ready && phase === 'results' && scan?.sections?.length > 0 && (
                <SectionBreakdownCard
                  key="sections"
                  sections={scan.sections}
                  onFix={handleFix}
                  onRecompute={runRecompute}
                  // Which one is running drives only the LABELS; `busy` below is what
                  // disables them, so neither op can be started while the other is in
                  // flight and neither claims to be running when it isn't.
                  recomputing={scanKind === 'recompute'}
                  onRescan={runScan}
                  rescanning={scanKind === 'rescan'}
                  rescanCost={scanCost}
                  onDismissSection={dismissSection}
                  onRestoreSection={restoreSection}
                  // Always on, unlike onFix — see reopenSection. A verdict with no door is
                  // the reason this exists.
                  onReopen={reopenSection}
                  busy={applyingFix || scanning}
                />
              )}

              {/* Finish — offered whenever there's a scan, and re-rendered after every
                re-score so the before → after stays current. */}
              {ready && phase === 'results' && scan && (
                <FinishCard
                  key="finish"
                  scan={{ ...scan, title: cvData?.title }}
                  draftId={draftId}
                  onOpenEditor={
                    onOpenStudio || (() => window.open(`/resume/${draftId}`, '_blank', 'noopener'))
                  }
                  onOpenPanel={onOpenPanel}
                />
              )}

              {/* ── The fix loop ── */}

              {/* Projects, nothing to sharpen → PROPOSALS instead of an empty picker. A
                "Build this" from here lands in the FIX loop, so finishFix still closes
                the session and re-scores. Dismiss stays available: not everyone has
                projects, and "not applicable" must not vanish because Aria had ideas. */}
              {ready && phase === 'fix:pick' && showFixIdeas && (
                <ProjectIdeasCard
                  key="fixideas"
                  ideas={projectIdeas || []}
                  busy={ideasBusy}
                  onUse={(idea) => buildFromIdea(idea, 'fix')}
                  onStartBlank={() => startBlankProject('fix')}
                  onSkip={() => skipProjectIdeas('fix')}
                  onDismissSection={dismissSection}
                />
              )}

              {/* experience / projects → pick the entry to sharpen */}
              {ready && phase === 'fix:pick' && !showFixIdeas && (
                <EntryPickerCard
                  key="fixpick"
                  entries={fixEntries}
                  missingKeywords={activeFix?.missingKeywords || []}
                  section={activeFix?.sectionKey}
                  draftId={draftId}
                  onPick={pickEntry}
                  onCancel={cancelFix}
                  onDismissSection={dismissSection}
                  busy={applyingFix}
                />
              )}

              {/* experience / projects → rewrite the entry's EXISTING bullets, before→after */}
              {ready && phase === 'fix:rewrite' && rewriteTarget && (
                <RewriteRoleCard
                  key={`rewrite-${rewriteTarget.sortId}`}
                  draftId={draftId}
                  section={rewriteTarget.section}
                  sortId={rewriteTarget.sortId}
                  model={genModelId}
                  rows={rewriteTarget.rows}
                  onLoaded={(rows) => {
                    const next = { ...rewriteTarget, rows };
                    setRewriteTarget(next);
                    persistStudioPending(next);
                  }}
                  onApply={applyRewrite}
                  onInterview={rewriteInterviewInstead}
                  onBack={() => {
                    clearRewrite();
                    setPhase('fix:pick');
                  }}
                  applying={applyingFix}
                />
              )}

              {/* skills → the SAME grounded card the build track uses.

                It replaces a checklist built from the scan's raw JD terms, which put
                requirement SENTENCES ("Previous experience in a hospitality role") on the
                CV as uncategorized "skills" — not skills, and not something an ATS reads
                as one. Aria picks from THIS CV's own history instead, in real categories,
                and the free "type your own" input sits right beside her paid button. */}
              {ready && phase === 'fix:skills' && (
                <SkillsBuildCard
                  key="fixskills"
                  phase={fixSkillsData ? 'card' : 'consent'}
                  data={fixSkillsData}
                  hasJob={!!cvData?.targetJob?.description}
                  existingSkills={cvData?.skills || []}
                  busy={roleBusy === 'skills' || applyingFix}
                  cost={costForActionTier('GENERATE_SKILLS', tierOf(genModelId)) ?? 10}
                  onGenerate={generateFixSkills}
                  onAdd={addPickedFixSkills}
                  onProveSkill={startHunt}
                  onDecline={recordSkillDeclines}
                  huntedRequirements={huntedRequirements}
                  skillCount={skillCount}
                  onSkillCount={setSkillCount}
                  genModelId={genModelId}
                  onGenModel={setGenModelId}
                  chatTier={tierOf(modelId)}
                  onManual={addManualFixSkills}
                  addedCount={fixSkillsAdded}
                  onDone={finishFixSkills}
                  onSkip={cancelFix}
                />
              )}

              {/* summary → stage chips, then the draft */}
              {ready && phase === 'fix:summary' && (
                <SummaryFixCard
                  key="fixsummary"
                  draft={summaryDraft}
                  generating={summaryBusy}
                  applying={applyingFix}
                  wasReroll={summaryWasReroll}
                  careerStage={
                    careerStage ||
                    (cvData?.studioPending?.kind === 'summary' ? cvData.studioPending.stage : null)
                  }
                  cost={costForActionTier('GENERATE_SUMMARY', tierOf(genModelId)) ?? 3}
                  genModelId={genModelId}
                  onSelectGenModel={setGenModelId}
                  chatTier={tierOf(modelId)}
                  onGenerate={generateSummary}
                  onApply={applySummaryDraft}
                  onCancel={async () => {
                    if (!(await persistStudioPending(null))) return;
                    setSummaryDraft('');
                    cancelFix();
                  }}
                />
              )}

              {/* education / contact → guidance only, no AI, no charge */}
              {ready && phase === 'fix:guide' && (
                <SectionGuidanceCard
                  key="fixguide"
                  section={activeFix?.sectionKey}
                  draftId={draftId}
                  note={sectionNote(
                    t,
                    scan?.sections?.find((s) => s.key === activeFix?.sectionKey)
                  )}
                  onBack={cancelFix}
                  onRescore={rescoreAfterGuide}
                  rescoring={scanning}
                />
              )}
            </AnimatePresence>
          </CardCollapseProvider>

          {/* The whole-CV call. Full screen, over everything; the chat fills in underneath. */}
          {buildCallOpen && (
            <BuildCall
              draftId={draftId}
              careerStage={careerStage}
              onStartEntry={buildCallStartEntry}
              onAddCertification={addCertification}
              onApplyBullets={(section, sortId, add) =>
                applyRoleBulletDiff(section, sortId, add, [])
              }
              onPush={push}
              onGetMinutes={() => onNavigate?.('/credits')}
              onClose={closeBuildCall}
            />
          )}

          {/* Achievements for the pinned role — the SAME SectionCoach protocol the fix
              loop uses, pointed at this entry. One coaching path, not two: the free
              interview, the count picker, the credited generation and applyRoleBulletDiff
              all behave identically here. */}
          {coachDrivesPin && !studioTransition && !thinking && !roleBusy && !transitionLabel && (
            <SectionCoach
              key={`rolecoach-${pinnedEntry._sortId}-${buildRoundNonce}`}
              draftId={draftId}
              dockNode={coachDock}
              onGetMinutes={() => onNavigate?.('/credits')}
              jobCoverage={jobCoverage}
              jobKeywords={jobKeywords}
              onBarOpen={closePinnedCard}
              onBarOpenChange={setBarOpen}
              barCollapseSignal={barCollapse}
              // No call from inside a section: the call is chosen once, on the New CV's
              // first card, or not at all (owner, Dec 2026).
              offerCall={false}
              entry={{
                // 'project' routes coachChatTurn to its project framing (type-aware,
                // problem → role → tech → outcome → link) instead of the job one.
                section: pinnedSectionKey === 'project' ? 'project' : 'experience',
                sortId: pinnedEntry._sortId,
                title: pinnedEntry.title,
                company: pinnedEntry.company,
                entryType: pinnedEntry.entryType,
              }}
              // No missingKeywords on the build track. Nothing has been scanned here, so
              // there are no measured gaps to name — the job's must-haves stood in for
              // them, which put the same two words under every role for the whole build.
              //
              // NO onBack. This track's Cancel lives on the pinned "Building" card, and
              // there only. It briefly also sat here, as a link under the textarea — but
              // the composer is where you ANSWER her question, and a quiet way to abandon
              // the interview directly beneath the box you are typing into is both easy to
              // hit by accident and the wrong place to reason about leaving. The pinned
              // card is where the interview's other exits ("next role", "done") already
              // are, so all three now read as one set of choices about this role.
              messages={messages}
              onPush={push}
              // A turn that didn't get through is marked on THEIR message, with the Retry
              // routed back into this interview rather than into the general chat — see retryFailed.
              onFailed={(reason) => markLastUserFailed(reason, 'coach')}
              onRegisterSend={(api) => {
                coachSendRef.current = api;
              }}
              onApply={async (add, remove) => {
                setTransitionLabel(t('ariaStudio.chat.thinking.bulletsSaved'));
                try {
                  const res = await applyRoleBulletDiff(
                    pinnedSectionKey === 'project' ? 'project' : 'experience',
                    pinnedEntry._sortId,
                    add,
                    remove
                  );
                  if (!res?.ok) setTransitionLabel(null); // failed — onDone won't fire, clear now
                  return res;
                } catch (e) {
                  setTransitionLabel(null);
                  throw e;
                }
              }}
              onDone={(result) => {
                setTimeout(() => {
                  setTransitionLabel(null);
                  if (result?.applied?.length) {
                    setAppliedReceipt({
                      sortId: pinnedEntry._sortId,
                      section: pinnedSectionKey,
                      title:
                        pinnedEntry.title ||
                        t(
                          pinnedSectionKey === 'project'
                            ? 'ariaStudio.chat.untitledProject'
                            : 'ariaStudio.chat.untitledRole'
                        ),
                      n: result.applied.length,
                      nonce: Date.now(),
                    });
                    // APPLY IS NOT THE END OF THE EDIT, on a finished build or an
                    // unfinished one.
                    //
                    // This used to treat a successful Apply on an already-complete CV as
                    // the completion moment: unpin, and put the finish card straight back.
                    // It read as the edit being cancelled. Someone who opened "Edit with
                    // Aria" to strengthen a role, applied the first two bullets and wanted
                    // to keep going was dropped out of focus mode with no way back except
                    // returning to the preview and starting a whole new interview on the
                    // same role — paying for another round to continue the one they were
                    // already in.
                    //
                    // Applying is a checkpoint, not a verdict. The user says when a
                    // section is done, using the pinned card's own control — which routes
                    // through finishSection(), and finishSection ALREADY knows this is an
                    // edit rather than a build step: on a completed build it records no
                    // duplicate receipt, stamps no DONE marker, walks no section chain,
                    // and calls returnToCompletedBuild({ unpin: true }) itself. So the
                    // finish card still comes back at the end — one click later, when it
                    // was asked for.
                    //
                    // Keep the interview going on the SAME role. Re-pin it so the coach's
                    // turn window (and prior-answer context, which primes the next paid
                    // generation) resets to a clean round — a transcript marker, so it
                    // survives refresh. Bump the round nonce to remount the coach back into
                    // its interview (its internal phase was left on 'results'). Aria invites
                    // more; the pinned card's "next role / done" is how the user moves on.
                    push({
                      who: 'pinrole',
                      sortId: pinnedEntry._sortId,
                      section: pinnedSectionKey,
                      // Re-opening the SAME entry, so it inherits what the original pin
                      // decided. Recomputing would hand a Cancel to a first role that
                      // started without one, just because it has now applied bullets.
                      cancellable: pinCanCancel,
                    });
                    setBuildRoundNonce((n) => n + 1);
                    ariaSays(
                      t(
                        pinnedSectionKey === 'project'
                          ? 'ariaStudio.chat.appliedContinueProject'
                          : 'ariaStudio.chat.appliedContinueRole'
                      )
                    );
                    // The interview is genuinely over and the bullets have landed — the
                    // one moment where "shall I look for this elsewhere?" is a natural
                    // question rather than an interruption. One at a time.
                    const offer = result.huntOffers?.[0];
                    if (offer?.requirementId) setHuntOffer(offer);
                  }
                }, 500);
              }}
              careerStage={careerStage}
              onPickCareerStage={setCareerStage}
            />
          )}

          {/* The focused build-with. Renders INTO this stream (its turns are ordinary
              aria/user messages, so they persist with everything else) and brings its
              own input, because here typing IS the interaction. */}
          {phase === 'fix:coach' && activeFix?.entry && !thinking && !scanning && (
            <SectionCoach
              key={`coach-${activeFix.entry.sortId}`}
              draftId={draftId}
              dockNode={coachDock}
              offerCall={false}
              entry={activeFix.entry}
              missingKeywords={activeFix.missingKeywords || []}
              messages={messages}
              onPush={push}
              // A turn that didn't get through is marked on THEIR message, with the Retry
              // routed back into this interview rather than into the general chat — see retryFailed.
              onGetMinutes={() => onNavigate?.('/credits')}
              onFailed={(reason) => markLastUserFailed(reason, 'coach')}
              onRegisterSend={(api) => {
                coachSendRef.current = api;
              }}
              onApply={(add, remove) =>
                applyRoleBulletDiff(activeFix.entry.section, activeFix.entry.sortId, add, remove)
              }
              onDone={(result) =>
                finishFix(
                  result && {
                    entry: activeFix.entry,
                    applied: result.applied,
                    what: t('ariaStudio.chat.nBullets', { count: result.applied?.length || 0 }),
                  }
                )
              }
              // Backing out of a fix without applying anything — the same path onDone(null)
              // took, now its own prop so the build track (where it did nothing) can simply
              // not render the button.
              onBack={() => finishFix(null)}
              careerStage={careerStage}
              onPickCareerStage={setCareerStage}
            />
          )}
        </div>
      </div>

      {/* Docked input — disabled while a card owns the stream, so the card is the focus,
          and hidden outright while the coach has its own (which docks below). */}
      {/* pb-[env(safe-area-inset-bottom)] keeps the input clear of the iOS home
          indicator. */}
      {/* Not rendered at all in a prep session, rather than hidden like the two cases
        below it. Those keep the composer mounted because it is coming back — a coach
        hands it over and takes it away again, and a transition ends. A prep session is
        driven entirely by its cards from beginning to end: pick a CV, give the job, read
        the analysis, take one of three actions. There is nothing to type in it, and the
        composer said so — its placeholder read "Use the card above ↑", which is an input
        explaining why it isn't one. */}
      {!inPrepSession && (
        <div className={`relative shrink-0 ${coachOwnsInput || studioTransition ? 'hidden' : ''}`}>
          <AriaComposer
            className="studio-composer-dock pb-[env(safe-area-inset-bottom)] relative z-20"
            inputRef={inputRef}
            value={input}
            onChange={setInput}
            onSend={send}
            disabled={inputDisabled}
            busy={thinking}
            placeholder={
              inputDisabled
                ? t('ariaStudio.chat.useCardAbove')
                : t('cvBuilder.ariaComposer.placeholder')
            }
            modelId={modelId}
            onSelectModel={selectModel}
            showModelPicker
            showModelNotice
            // GENIUS asked for the "ARIA is AI and can make mistakes" line under the chat
            // box to go.
            hideDisclaimer
            // Claude Duet's slim message box (GENIUS, Dec 2026).
            compact
          />
        </div>
      )}

      {/* Active-coach composer dock — a PINNED shrink-0 sibling below the scroll, mounted
          only while a coach drives (the default composer is hidden then). SectionCoach
          portals its own composer (free-note + textarea + Back/turns row) in here, so a
          focused-section input stays put and ONLY the messages scroll. Empty (zero-height)
          during the coach's picker/results phases, which have no input of their own. */}
      {/* Raised above the pinned entry card (sticky, z-20). The requirement bar's list
          grows UPWARD out of this dock into the conversation, and at the default stacking
          the card was painted over its top edge — on desktop the list simply disappeared
          under it. The dock is the input; it belongs on top of what scrolls behind it. */}
      {coachOwnsInput && <div ref={setCoachDock} className="relative z-30 shrink-0" />}

      {/* Stopping an interview asks first, and the answer decides whether the role stays.
          Portalled to the body from here, so it is reachable from the edit panel too —
          on a phone that panel is a full-width sheet covering this whole column, and a
          dialog rendered inside the chat would be invisible from one of its own triggers. */}
      <CancelInterviewConfirm
        open={!!cancelPrompt}
        entryTitle={cancelPrompt?.title || ''}
        bullets={cancelPrompt?.bullets || 0}
        onKeep={() => cancelFocus({ remove: false })}
        onDelete={() => cancelFocus({ remove: true })}
        onBack={() => setCancelPrompt(null)}
      />

      {/* Off-screen CV — the PDF path serialises a real DOM node, and a chat has none.
          Mounted only once there's something to print. */}
      {phase === 'results' && scan && !hidePrintSurface && (
        <StudioPrintSurface application={printApplication} userProfile={cvData?.personalInfo} />
      )}
    </div>
  );
};

export default StudioChat;
