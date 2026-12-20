import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
// `motion` is used only via <motion.div> in JSX; this eslint config lacks
// jsx-uses-vars so it reads as unused — suppress the false positive.
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Phone } from 'lucide-react';
import AnswerExamples from './AnswerExamples';
import CVService from '../../services/cv.service';
import { tierOf, costForActionTier } from '../../lib/models';
import { failureReason } from '../../lib/ariaFailure';
import { CAREER_STAGES } from '../../lib/careerStages';
import { useAriaModel } from '../../hooks/useAriaModel';
import { useGenerationModel } from '../../hooks/useGenerationModel';
import { useAriaStudio } from '../../context/AriaStudioContext';
import AriaComposer from '../cv/AriaComposer';
import AriaThinking from '../cv/AriaThinking';
import AriaCard from './AriaCard';
import AriaLiveOrb from './AriaLiveOrb';
import AriaCallTipsModal from './AriaCallTipsModal';
import AriaCallIntroModal from './AriaCallIntroModal';
import AriaCallSettingsButton from './AriaCallSettingsButton';
import { readStoredCallSettings, readStoredHideCallTips } from '../../lib/ariaCallSettings';
import { bankFailureReason, callRecapLines, callRecapMessage } from '../../lib/callRecovery';
import CallRecoveryCard from './CallRecoveryCard';
import CallWrapUpConfirm from './CallWrapUpConfirm';
import RequirementBar from './RequirementBar';
import { buildRequirementRows, askableRows, REQUIREMENT_STATE } from '../../lib/requirementRows';
import CardEyebrow from './CardEyebrow';
import { readCachedEntitlement, primeEntitlement } from '../../lib/entitlementCache';
import { callEnterAnim, dockCardAnim, pressable } from '../../lib/ariaMotion';
import CallEndedCard from './CallEndedCard';
import UserService from '../../services/user.service';
import BillingService from '../../services/billing.service';
import GenerationModelRow from '../cv/GenerationModelRow';
import { createAriaCall, isAriaLiveSupported, END_REASONS } from '../../lib/ariaLive';
import AriaCallScreen from './AriaCallScreen';
import CallBulletsSheet from './CallBulletsSheet';
import { choosePicks, readAloudInstruction } from '../../lib/ariaPicks';
import { readTalkMode, writeTalkMode } from '../../lib/ariaTalkMode';

// The focused build-with, ported to the Studio. This is a COPY OF THE PROTOCOL from
// the CV builder's AskAriaGenerate — not of the file, which is bound to CVContext and
// must not be touched. Same server contract, same turn cap, same charge points:
//
//   free Q&A (/coach/chat, focused → intent 'building'/'ready' is FREE)
//     → readyToDraft → count picker (GENERATE_BULLET × count)
//     → /coach/generate-bullets → results with per-bullet toggles
//     → apply through the provider writer → free re-band
//
// Studio allows enough turns to unpack several activities one at a time.
// tracked here and sent with every turn.
const TURN_CAP = 10;

// The Studio's section names vs the builder step vocabulary /coach/chat expects.
// Mapping rather than renaming keeps the existing section-specific prompts firing.
const STEP_FOR_SECTION = { experience: 'history', project: 'projects' };

const SectionCoach = ({
  draftId,
  entry, // { section: 'experience'|'project', sortId, title, company }
  // The MEASURED gaps for this section, straight off the scan — the terms this fix was
  // opened to close. Display only; the server sources its own gaps for the prompt
  // (scopedMissingKeywords), so nothing here steers what Aria asks.
  //
  // Only the fix loop has them. The build track used to pass the job's must-haves instead,
  // which meant the same two words sat under every role for the whole build: not measured,
  // not entry-specific, and claiming to "aim at" terms the entry may already cover is the
  // kind of small invented progress that teaches people to distrust the rest of the read.
  missingKeywords = [],
  // What this job asks for, and where it stands. Computed ONCE on the page
  // (useJobCoverage) and handed down, so the interview and the target panel can never
  // disagree about the same word — and so the debounced endpoint is not called twice.
  // Absent on the fix track, which has its own measured `missingKeywords`.
  jobCoverage = null,
  jobKeywords = [],
  // Two floating panels share this corner of the screen — this one and the pinned entry
  // card above the conversation. Opening either closes the other rather than letting them
  // stack into each other on a phone.
  onBarOpen,
  // Reports open AND close, so StudioChat can blur the thread behind the sheet.
  onBarOpenChange,
  barCollapseSignal = 0,
  messages = [], // the SHARED studio stream — coach turns persist with everything else
  onPush, // (…msgs) => void
  onApply, // (add[], remove[]) => Promise<{ ok, found }>
  onDone, // (result|null) => void — the interview produced bullets, or the entry vanished
  // () => void — leave without applying anything. Kept separate from onDone(null): that is
  // the 404 "entry deleted" contract.
  //
  // This USED to be omitted on the build track, on the reasoning that the pinned card's
  // "next role" / "done" were its exits. They are not exits: "next role" is disabled until
  // the entry is complete, and "done" stamps the section finished. Someone who opened the
  // interview by mistake had no way out of it at all, which is what the build track now
  // passes a cancel for.
  onBack,
  // What that control says. The fix track is going back somewhere ("Back to sections");
  // the build track is stopping ("Cancel"), and calling that "back" would promise a
  // destination it does not have.
  backLabel = '',
  dockNode = null, // the pinned DOM slot StudioChat provides for this composer (portal target)
  careerStage = null, // picked stage, lifted to StudioChat so it persists across roles
  onPickCareerStage, // (k) => void — lifts the pick to the parent
  // () => void — take the user to buy Aria call minutes. A CALLBACK rather than a
  // useNavigate in here: this component is mounted from several surfaces and by several
  // test harnesses, and reaching for router context makes it unmountable without a Router
  // it has no other need for.
  onGetMinutes,
  // true only on the BUILD track, where this coach opens straight after the entry form is
  // filled in. That is the one moment the choice between typing and talking is live and
  // unmade, so it is the one moment worth announcing calls at. Nothing happens on a second
  // showing — the account flag closes it for good — so this is about WHERE, not how often.
  announceCall = false,
  // false takes the call out of this coach altogether: no Talk instead chip, no call
  // settings under the composer, no announcement. The Studio passes false since the
  // call-first New CV (owner, Dec 2026): you are either on a call with ARIA from the start
  // or chatting, so a call is never offered halfway through a section.
  offerCall = true,
  // ─── A turn that didn't get through ───
  //
  // The interview writes into StudioChat's stream, so StudioChat owns the failure too: it
  // marks the user's own message "not sent" and renders the Retry under it. These two
  // props are the interview's half of that contract.
  onFailed, // (reasonKey) => void — mark THEIR last message, don't push an Aria bubble
  // (fn|null) => void — hand StudioChat this coach's send, so Retry re-runs the INTERVIEW
  // turn (focused on this entry, with its turn count) instead of dropping the answer into
  // the general chat, which is what a plain resend from the stream would do.
  onRegisterSend,
}) => {
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();
  const isProject = entry?.section === 'project';
  // Mirrors the backend: a non-'job' experience entry type (internship/part-time/
  // volunteering/coursework) is coached gently even in an experienced session, so the
  // defensive metric-strip on Aria's reply and sample example also applies here.
  const entryLevelType =
    entry?.section === 'experience' && !!entry?.entryType && entry.entryType !== 'job';
  const isGradCareer = careerStage === 'grad' || entryLevelType;
  const { cvData, updateCvData } = useAriaStudio();

  // Where every requirement of this job stands, joined once. The verdict itself is the
  // server's (useJobCoverage → the shared normalizer); this only puts it next to the
  // evidence ledger and the refusals the user has already voiced.
  const requirementRows = React.useMemo(
    () => buildRequirementRows({ cvData, coverage: jobCoverage, keywords: jobKeywords }),
    [cvData, jobCoverage, jobKeywords]
  );
  // The requirement a tap has steered toward but that Aria has not reached yet. On a call
  // nothing audible happens for several seconds, so without this people tap again.
  const [pendingRequirementId, setPendingRequirementId] = useState(null);
  // The one most recently asked about. Its tap stays spent for the rest of this interview
  // unless another is used — asking twice in a row for the same thing is the only press
  // here that can only repeat work.
  const [askedRequirementId, setAskedRequirementId] = useState(null);
  // The three the pre-flight card offers. Same cap the server applies when it ranks
  // candidates — a long posting must never turn a role into an interrogation.
  const preflightRows = React.useMemo(() => askableRows(requirementRows, 3), [requirementRows]);

  // Mirror a decline into the draft we hold. The server has already persisted it; this is
  // so the row stops asking immediately rather than at the next reload.
  const recordDecline = ({ requirementId, name, level }) => {
    const existing = Array.isArray(cvData?.skillDeclines) ? cvData.skillDeclines : [];
    const key = String(name || '').toLowerCase();
    if (existing.some((row) => String(row?.name || '').toLowerCase() === key)) return;
    updateCvData({
      skillDeclines: [
        ...existing,
        { requirementId: requirementId || '', name, level: level || 'never', source: 'interview' },
      ],
    });
  };
  // The charged generation still waiting on THIS entry, or null. One pending card is
  // shared by the whole Studio session, so it's matched on section + sortId.
  const pendingGeneration = cvData?.studioPending;
  const restored =
    pendingGeneration?.kind === 'bullets' &&
    pendingGeneration.section === entry?.section &&
    pendingGeneration.sortId === entry?.sortId
      ? pendingGeneration
      : null;

  // The session's Aria model. The coach owns the docked composer while it drives, so its
  // picker has to write through to the same per-draft choice as StudioChat's.
  const { modelId, selectModel } = useAriaModel({ draftId, cvData, updateCvData });

  // The GENERATION model — independent of the chat model above. A per-user
  // localStorage preference, defaulting to whatever the chat model is.
  const { genModelId, setGenModelId } = useGenerationModel(modelId);

  const REC = isProject ? 4 : 6;
  // Priced at the GENERATION model's tier, not the chat model's — Pro must be
  // quoted (and charged) the flagship rate.
  const per = costForActionTier('GENERATE_BULLET', tierOf(genModelId)) ?? 1;

  const [phase, setPhase] = useState(restored ? 'results' : 'chat'); // chat | picking | generating | results
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [description, setDescription] = useState(restored?.description || '');
  const [count, setCount] = useState(restored?.count || REC);
  const [bullets, setBullets] = useState(restored?.bullets || []);
  const [bulletDetails, setBulletDetails] = useState(restored?.bulletDetails || []);
  const [selected, setSelected] = useState(
    new Set((restored?.bullets || []).map((_, index) => index))
  );
  const [applying, setApplying] = useState(false);
  const [wasFree, setWasFree] = useState(!!restored?.wasFree);
  // The TWO sample answers for the question just asked. The server's `suggestions` — the
  // short first-person openings — are deliberately not held here, and that is now SAFE
  // rather than merely hoped-for: the prompt requires them in the reply and the server
  // appends them when the model forgets (utils/ariaStarters), so they arrive as bullets
  // inside Aria's message with their own copy control. This comment used to assert the
  // same thing with nothing enforcing it, which is why they vanished on half the turns.
  const [exampleAnswers, setExampleAnswers] = useState([]);
  // Set when the interview closes; handed to onDone so the parent can offer the
  // cross-history hunt AFTER the bullets land. See the readyToDraft branch below.
  const [huntOffers, setHuntOffers] = useState([]);
  // ── The full-screen call (stage 1 of the voice plan, Dec 2026) ──
  // ARIA's current line (her words only; the user's are never shown on the call screen),
  // talking mode, and the hold sheet that opens when she finishes.
  const [callExpanded, setCallExpanded] = useState(true);
  const [ariaLine, setAriaLine] = useState('');
  const [callElapsed, setCallElapsed] = useState(0);
  const [preferredTalkMode, setPreferredTalkMode] = useState(readTalkMode);
  const [talkMode, setTalkMode] = useState('hands-free');
  const [modePending, setModePending] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [holdSheet, setHoldSheet] = useState(false);
  const [reading, setReading] = useState(null); // 'picks' | 'all' | null
  const [picks, setPicks] = useState(() => new Set());
  const readingHeardRef = useRef(false);
  // The live call, for the few handlers above where `call` itself is declared.
  const holdCallRef = useRef(null);
  const inputRef = useRef(null);

  // Re-sync when a pending generation lands AFTER this mounted.
  //
  // The initialisers above read `studioPending` exactly once, so they only catch it when
  // the draft is already in context at mount. Often it isn't — the pin resolves from the
  // transcript, StudioChat remounts wholesale on sessionNonce, and the draft arrives on
  // its own fetch. On those orderings already-PAID-FOR bullets were dropped on the floor
  // and the card fell back to a fresh interview. Mirrors the skills/summary re-sync
  // StudioChat already runs for the same reason.
  useEffect(() => {
    if (!restored?.bullets?.length) return;
    // Never stomp what's on screen: a live result, or a re-roll still in flight.
    if (bullets.length || phase === 'generating') return;
    setBullets(restored.bullets);
    setBulletDetails(restored.bulletDetails || []);
    setSelected(new Set(restored.bullets.map((_, index) => index)));
    setDescription(restored.description || '');
    setCount(restored.count || REC);
    setWasFree(!!restored.wasFree);
    setPhase('results');
  }, [restored, bullets.length, phase, REC]);

  // The marker that OPENED this coach session — the entry's own `pinrole` in a build, or
  // the `fixstart` that aimed the coach at it in the fix loop. BOTH tracks have to be
  // matched here: the fix loop never writes a `pinrole`, so a pin-only search finds
  // nothing on that path and every window derived from it silently spans everything.
  const sessionStart = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m?.who === 'pinrole' && m.sortId === entry?.sortId) return i;
      if (m?.who === 'fixstart' && m.mode === 'coach' && m.entry?.sortId === entry?.sortId)
        return i;
    }
    return -1;
  })();

  // The visible Studio transcript spans every entry; the coach only ever sees THIS
  // session. Scoped from the marker that started it, in either track.
  //
  // This is the payload POSTed to /coach/chat, so the window is not cosmetic: a wider one
  // primes a PAID generation with another entry's answers, and the model duly attributes
  // that entry's achievements to this one. (It also makes a fresh entry read as
  // mid-conversation, suppressing its opening suggestions and example.)
  //
  // A message marked `failed` never reached the server, so it is not part of the
  // conversation: dropping it here is what lets Retry resend it without the model seeing
  // the same answer twice, and keeps an abandoned one out of the turn count below.
  const coachMessages = (sessionStart >= 0 ? messages.slice(sessionStart + 1) : messages).filter(
    (m) => !m.failed
  );

  // Turns already spent on THIS coach session — DERIVED from the restored transcript
  // rather than counted in a ref. The ref reset to 0 on every refresh, so Aria reopened
  // the interview at turn one (and misreported the cap) even though the whole Q&A was
  // sitting right there in the stream. Never counted from the whole transcript: the
  // backend turns `buildTurns` into a hard "wrap this up now", so over-counting would end
  // an interview on turn one.
  //
  // Two kinds of message do not count:
  //   · FAILED ones never reached the server (coachMessages already drops them), so they
  //     are not a turn, and counting them would let an abandoned answer eat the budget.
  //   · SPOKEN ones. The cap exists to bound FREE typed turns; call turns were paid for in
  //     minutes. Counting them meant that choosing "keep going in chat" after a long call hit
  //     the cap on the very first typed message, and the server forced a wrap-up — the
  //     opposite of what the user had just asked for.
  const turnsTaken =
    sessionStart >= 0 ? coachMessages.filter((m) => m.who === 'user' && !m.spoken).length : 0;

  // The turn budget is the AI CONVERSATION's, not the CV's — the server turns `buildTurns`
  // into a hard "wrap this up now". Shown as a permanent "1/10" it read like a score, and
  // now that the top bar carries a real progress number it would compete with it. So it
  // only speaks near the limit, where it is genuinely news: Aria is about to close the role.
  const nearTurnLimit = turnsTaken >= TURN_CAP - 3;

  // One free re-roll is granted per charged generation — the SERVER owns that via
  // genState, so this only tracks whether the last result claimed it.
  const rerollNote = wasFree ? t('ariaStudio.sectionCoach.rerollWasFree') : '';

  const persistPending = async (pending) => {
    updateCvData({ studioPending: pending });
    try {
      await CVService.saveDraft({ _id: draftId, studioPending: pending });
      return true;
    } catch (err) {
      console.error('Failed to persist pending bullet generation', err);
      toast.error(t('ariaStudio.chat.toast.saveFailed'));
      return false;
    }
  };

  // A call the USER ended (or the clock did), awaiting their choice of what happens next.
  // { reason, turns } — the turns are kept here because they are what gets banked if they
  // choose bullets. Null when there is nothing to decide.
  const [callEnded, setCallEnded] = useState(null);
  const [callTipsOpen, setCallTipsOpen] = useState(false);
  // A wrap-up the server refused: { reason, turns }. Held rather than toasted so the call has a
  // visible way forward — see bankCallTranscript.
  const [bankFailed, setBankFailed] = useState(null);
  // A bullet GENERATION the server refused, by the same four reasons. Rendered in the count
  // picker rather than the dock, because that is where the user is standing when it happens.
  const [generateFailed, setGenerateFailed] = useState(null);
  // Only ever true on the cold path — no wallet has primed the balance cache, so the brief
  // genuinely has to wait for one request. The button says so rather than ignoring the press.
  const [checkingBalance, setCheckingBalance] = useState(false);
  // How they like their calls. Seeded synchronously from the stored user so the chip shows
  // the real choice on first paint; saved to the account on every change so it follows them.
  const [callSettings, setCallSettings] = useState(readStoredCallSettings);

  // THE ONE-TIME ANNOUNCEMENT — decided once, at mount, and never re-evaluated.
  //
  // Read from the STORED user rather than fetched. requestCall's rule holds here for the same
  // reason: a coach mounts on every single entry of every build, and spending a round trip on
  // a question that is "no" for everyone who has already been told would be a tax on the
  // common path. The flag is written back through UserService.updateSettings, which refreshes
  // the same stored blob, so the next mount reads the truth without asking the server either.
  //
  // `announceCall` is the build track's say-so: this fires when a role form has just been
  // filled in, not when someone reopens a finished entry to fix its bullets.
  //
  // Unreadable storage means NO announcement. For an advert that is the right way to fail —
  // showing it twice is worse than never showing it.
  const [introOpen, setIntroOpen] = useState(() => {
    if (!announceCall || !offerCall) return false;
    if (entry?.section !== 'experience' && entry?.section !== 'project') return false;
    if (!isAriaLiveSupported()) return false;
    try {
      const user = JSON.parse(localStorage.getItem('user') || 'null');
      return !!user && !user?.settings?.seenAriaCallIntro;
    } catch {
      return false;
    }
  });

  // Seen on DISPLAY, not on dismissal. Escape, a reload, or closing the tab is still having
  // been told — an announcement that survives every exit but the two buttons is an advert.
  useEffect(() => {
    if (!introOpen) return;
    UserService.updateSettings({ seenAriaCallIntro: true }).catch((err) =>
      console.error('Failed to record the Aria call intro', err)
    );
  }, [introOpen]);

  // `opts.probe` runs this turn through the requirement HUNT rather than as a plain
  // message: the server then asks about that one requirement, verifies the answer against
  // what was actually said, banks the evidence on a yes and writes a DURABLE decline on a
  // no. Tapping a requirement is exactly that question, so it reuses that path instead of
  // growing a second, shallower one that would forget the answer.
  const send = async (text, opts = {}) => {
    const val = (text ?? input).trim();
    if (!val || thinking) return;

    // Typing instead of choosing IS a choice — carry on in chat — so the card steps aside.
    setCallEnded(null);
    const next = [...coachMessages, { who: 'user', text: val }];
    // `selected` renders the quieter chosen-answer bubble: this was a tap, not typing.
    // WHAT IS SHOWN AND WHAT IS SENT ARE NOT ALWAYS THE SAME SENTENCE.
    // The requirement tap shows the user's own words ("About Permit-to-Work", under "You
    // asked") while sending the server the same instruction it has always had. The probe
    // is what actually drives the hunt, but the free text rides along in the transcript,
    // and quietly weakening it to match a caption would be changing behaviour to fix copy.
    onPush({
      who: 'user',
      text: opts.display ?? val,
      ...(opts.selected ? { selected: true } : {}),
      ...(opts.eyebrowKey ? { eyebrowKey: opts.eyebrowKey } : {}),
    });
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setExampleAnswers([]);
    setThinking(true);

    try {
      const r = await CVService.coachChat({
        draftId,
        currentStepId: STEP_FOR_SECTION[entry.section] || 'history',
        // Markers carry no `text`, so the filter leaves the API a clean transcript.
        messages: next
          .filter((m) => m.who === 'aria' || m.who === 'user')
          .map((m) => ({ who: m.who, text: m.text })),
        focus: { section: entry.section, sortId: entry.sortId },
        buildTurns: turnsTaken + 1,
        studioInterview: true,
        // Thorough or quick — the same chip that configures a call. It governed calls
        // ONLY until now, while sitting in plain sight under the composer through every
        // typed interview, which made it a control that appeared to do nothing.
        depth: callSettings.depth,
        model: modelId,
        // Ride the picked stage along (undefined → backend infers from the draft).
        stage: careerStage,
        ...(opts.probe ? { probe: opts.probe } : {}),
      });

      // The selected career stage must win even if the provider slips back into its
      // experienced-role framing. Keep students/recent grads away from invented or
      // metric-shaped prompts at this final presentation boundary.
      const metricPrompt =
        /\b(?:efficiency|downtime|revenue|percentage|metric)s?\b|\bby\s+_+|\d+(?:\.\d+)?\s?%|\$\s?\d/i;
      // THE LAST-RESORT METRIC GUARD, for when the provider slips back into its
      // experienced-role framing after the server has stopped looking.
      //
      // It used to swap the ENTIRE reply for a canned sentence, which threw away Aria's
      // real question AND the answer starters underneath it — one stray word like
      // "efficiency" anywhere in a good reply and an entry-level user got a generic line
      // instead. Now only the offending PARAGRAPH is dropped; the canned line is the
      // fallback for when that leaves nothing, not the first move.
      const scrubMetricPressure = (markdown) => {
        const kept = String(markdown || '')
          .split(/\n{2,}/)
          .filter((para) => !metricPrompt.test(para));
        return kept.join('\n\n').trim();
      };
      const reply = r.readyToDraft
        ? t('ariaStudio.sectionCoach.readyForBullets')
        : isGradCareer && metricPrompt.test(r.reply || '')
          ? scrubMetricPressure(r.reply) || t('ariaStudio.sectionCoach.gradFollowUp')
          : r.reply;
      // The server already scrubs these for a grad stage; this is the same guard applied
      // at the last presentation boundary, for the case where the provider slips back into
      // its experienced-role framing after the server has stopped looking.
      //
      // `exampleAnswer` is still read as a fallback so a response from a not-yet-deployed
      // server still puts a real sample on screen instead of an empty panel.
      const safeExamples = (
        Array.isArray(r.exampleAnswers) && r.exampleAnswers.length
          ? r.exampleAnswers
          : [r.exampleAnswer]
      )
        .map((s) => String(s || '').trim())
        .filter((s) => s && !(isGradCareer && metricPrompt.test(s)));
      // `feedbackId` rides on the message so the 👍/👎 controls know what they rate, and
      // still know after a refresh. Dropping it made the build interview the only Aria
      // surface with no way to say an answer was wrong — on the turns that matter most.
      onPush({ who: 'aria', text: reply, feedbackId: r.feedbackId });
      setExampleAnswers(safeExamples);
      // A metered turn (flagship build-with, or general chat past the daily pool)
      // returns the post-charge balance — keep the wallet pill live without a refresh.
      if (r.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
      }

      // A "no" the server has just written to the draft. Mirrored into local state so the
      // checklist shows it at once — otherwise the row the user just answered would sit
      // there still asking, which reads as not having been heard.
      if (r.probeResult?.status === 'declined' && r.probeResult?.name) {
        recordDecline(r.probeResult);
      }

      if (r.readyToDraft) {
        const desc =
          (r.description || '').trim() ||
          next
            .filter((m) => m.who === 'user')
            .map((m) => m.text)
            .join('. ');
        setDescription(desc);
        // Requirements this entry could NOT prove, which the server says are worth taking
        // to the rest of the CV. Held rather than shown: interrupting here would put a
        // question between the user and the bullets they are two taps from getting. It
        // rides out on onDone, once the interview is genuinely over.
        setHuntOffers(Array.isArray(r.huntOffers) ? r.huntOffers : []);
        // Aria has enough truthful material; move directly to the bullet-count choice.
        setPhase('picking');
      }
    } catch (e) {
      if (e?.response?.status === 404) {
        // The entry was deleted WHILE this turn was in flight — the Live Preview's Remove,
        // or another tab. The backend answers 404 "that role is no longer in your CV" with
        // no `code`, so it's matched on status. Say what happened and close cleanly:
        // onDone(null) is the "backed out, nothing applied" contract, which early-returns
        // before any recompute. A red toast would be wrong — nothing failed, and the
        // deletion was almost certainly deliberate.
        onPush({ who: 'aria', text: t('ariaStudio.sectionCoach.entryGone') });
        onDone?.(null);
      } else {
        // Everything else is a turn that DIDN'T HAPPEN — a 500, a rate limit, no credits
        // for the Pro model, a daily cap. It used to be a red toast (gone by the time you
        // looked up) or an Aria bubble saying what went wrong, and either way the answer
        // they had just typed sat in the thread looking sent with no way forward but
        // retyping it. Mark THEIR message instead: StudioChat renders the reason and a
        // Retry under it, and the retry comes back through this same send.
        //
        // The toast survives ONLY as the fallback for a host that didn't wire onFailed —
        // a turn that fails and says nothing at all would be worse than the bug this
        // replaces.
        if (onFailed) onFailed(failureReason(e));
        else toast.error(t('ariaStudio.chat.chatUnreachable'));
      }
    } finally {
      setThinking(false);
    }
  };

  // StudioChat's Retry lives on the message, which is in its stream, not ours — so it
  // needs this send to call. Re-registered on EVERY render (no dep array) so the closure
  // it holds is never stale: `thinking`, the turn count and the picked model all move.
  //
  // `busy` rides along because the retry DROPS the failed message before resending it: a
  // send that refused (mid-turn) would leave it deleted and unsent, which is worse than
  // the bug being fixed. StudioChat waits instead.
  useEffect(() => {
    onRegisterSend?.({ send, busy: thinking });
    return () => onRegisterSend?.(null);
  });

  const generate = async (reroll = false) => {
    setGenerateFailed(null);
    setPhase('generating');
    try {
      const res = await CVService.coachGenerateBullets({
        draftId,
        section: entry.section,
        sortId: entry.sortId,
        description: description.trim(),
        count,
        reroll,
        model: genModelId,
      });
      setBullets(res.bullets || []);
      setBulletDetails(res.bulletDetails || []);
      // On a call's hold sheet ARIA marks her picks and only those start ticked, as in the
      // approved design. Everywhere else every bullet starts on, as before.
      const pickIdx = choosePicks(res.bulletDetails || [], res.bullets || []);
      setPicks(new Set(pickIdx));
      setSelected(
        holdSheet && pickIdx.length
          ? new Set(pickIdx)
          : new Set((res.bullets || []).map((_, i) => i))
      );
      setWasFree(!!res.wasFree);
      await persistPending({
        kind: 'bullets',
        section: entry.section,
        sortId: entry.sortId,
        description: description.trim(),
        count,
        bullets: res.bullets || [],
        bulletDetails: res.bulletDetails || [],
        wasFree: !!res.wasFree,
      });
      if (res.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
      setPhase('results');
    } catch (e) {
      // Named, and given somewhere to go. This is the second place a paid interview can dead-end
      // — the first being the wrap-up — and it used to end in a toast that said the same thing
      // whether they were out of credits, over the day's limit, or simply offline. A toast is
      // also gone by the time anyone looks up, leaving the picker sitting there as though the
      // press had not registered.
      //
      // Same four reasons and the same doors as the wrap-up card, so the two failures a person
      // is most likely to meet behave identically.
      const reason = bankFailureReason(e);
      setGenerateFailed(reason);
      // A re-roll still has the previous bullets on screen and must go back to them; a first
      // attempt goes back to the count, which is where the card renders.
      setPhase(reroll ? 'results' : 'picking');
      if (reroll) toast.error(t(`ariaStudio.ariaLive.recovery.${reason}.title`));
    }
  };

  const toggle = (i) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const apply = async () => {
    const add = [...selected].map((i) => bullets[i]).filter(Boolean);
    if (!add.length) return;
    setApplying(true);
    const res = await onApply(add, []);
    setApplying(false);
    if (res?.ok) {
      if (!(await persistPending(null))) return;
      // Saved from the hold sheet: the call has done its job, so the line closes now.
      if (holdSheet) {
        holdCallRef.current?.interrupt?.();
        holdCallRef.current?.endHold?.();
        setHoldSheet(false);
        setReading(null);
      }
      onDone?.({ entry, applied: add, huntOffers });
    } else if (res && !res.found) {
      toast.error(
        t('cvBuilder.askAria.couldntFind', {
          kind: isProject ? t('cvBuilder.common.project') : t('cvBuilder.common.role'),
        })
      );
    } else {
      toast.error(t('cvBuilder.askAria.syncFailed'));
    }
  };

  // The coach's own composer (floating free-status + textarea + Back/turns row). Rendered while
  // she's interviewing. It must stay PINNED, not scroll away with the stream — so it's
  // portaled into StudioChat's docked slot (`dockNode`) rather than sitting inside the
  // scroll region. Falls back to inline only if the slot isn't attached yet (one frame).
  // ─── ARIA LIVE ───
  //
  // Aria conducts the call herself, from a prompt built server-side out of this draft (the
  // role brief's must-haves, the career stage, the project funnel). She is NOT calling
  // coachChatTurn on each turn: Realtime tool calls are synchronous, so every turn would
  // stall 1.5-3s waiting on our backend, and past ~1.5s of silence people hang up.
  //
  // The brain still gets the last word. Each finalised turn is pushed straight into the
  // transcript as it is spoken, and when the call ends the whole thing goes to
  // coachChatTurn ONCE — which returns the description, the verified evidence ledger and
  // the hunt offers through exactly the path a typed interview uses.
  const [call, setCall] = useState(null);
  const [callStarting, setCallStarting] = useState(false);
  const [callState, setCallState] = useState('connecting');
  const [callStream, setCallStream] = useState(null);
  const [callSecondsLeft, setCallSecondsLeft] = useState(null);
  const [callOutOfMinutes, setCallOutOfMinutes] = useState(false);

  // Roles and projects only. Education, skills and the summary are short factual fields
  // where typing is faster than talking, so a call there would spend minutes to make the
  // user slower. isAriaLiveSupported is false in the Android WebView (no RECORD_AUDIO),
  // which is why the button simply does not render there rather than failing when pressed.
  const canCall =
    offerCall &&
    !call &&
    !callOutOfMinutes &&
    (entry?.section === 'experience' || entry?.section === 'project') &&
    isAriaLiveSupported();

  const endCall = () => {
    setCall((current) => {
      current?.stop();
      return null;
    });
    setCallStream(null);
    setCallSecondsLeft(null);
    setCallState('connecting');
    setPressing(false);
  };

  // Close the hold: the line (if it is still open) and the sheet.
  const closeHold = () => {
    call?.interrupt?.();
    call?.endHold?.();
    setHoldSheet(false);
    setReading(null);
  };

  const changeTalkMode = (mode) => {
    if (!call || modePending) return;
    setPreferredTalkMode(mode);
    writeTalkMode(mode);
    setModePending(true);
    call.setTalkMode(mode);
  };
  const pressTalk = () => {
    if (call?.pressTalk?.()) setPressing(true);
  };
  const releaseTalk = () => {
    setPressing(false);
    call?.releaseTalk?.();
  };
  const toggleCallMute = () => {
    const muted = call?.toggleMute?.();
    if (typeof muted === 'boolean') setCallMuted(muted);
  };

  // "Listen to ARIA's picks" / "Read all aloud": ARIA reads them on the held line, in her
  // own voice. Free to the user (the meter is stopped on hold).
  const readAloud = (which) => {
    if (!call?.isHolding?.()) return;
    const lines =
      which === 'picks' ? [...picks].sort((a, b) => a - b).map((i) => bullets[i]) : bullets;
    const text = readAloudInstruction(lines, { picks: which === 'picks' });
    if (text && call.speak(text)) {
      readingHeardRef.current = false;
      setReading(which);
    }
  };
  const stopReading = () => {
    call?.interrupt?.();
    setReading(null);
  };

  // ── TAPPING A REQUIREMENT ───────────────────────────────────────────────────
  //
  // In chat this is an ordinary turn carrying `probe`, so it runs through the hunt the
  // server already owns: it asks, it verifies the answer against what was really said, it
  // banks evidence on a yes and writes a durable "no" on a no.
  //
  // On a call there is nothing to type into, so it becomes a steering note instead —
  // injected as a SYSTEM item, which the model picks up at its NEXT turn. She is never cut
  // off mid-sentence, and the note reaches neither the graded transcript nor the one banked
  // to /coach/chat. The trade is that a call cannot verify the answer the way a typed turn
  // does; the transcript is banked at the end and judged there, as it already is.
  const askRequirement = (row) => {
    if (!row?.requirementId || askedRequirementId === row.requirementId) return;
    setAskedRequirementId(row.requirementId);
    if (call) {
      setPendingRequirementId(row.requirementId);
      call.steer?.(
        `The candidate has asked you to cover "${row.name}" next. At your next turn, ask ONE neutral question about whether they did it in THIS role. Do not claim they have it, and make clear that "no" is completely fine.`
      );
      return;
    }
    if (thinking) return;
    setPendingRequirementId(row.requirementId);
    // THE BUBBLE IS THE USER SPEAKING, so it has to sound like them.
    // It used to echo Aria's own invitation back as their words — "Ask me about this:
    // Permit-to-Work" under a label reading RESPONDED TO ARIA INTERVIEW — which is the
    // control's caption and a system event, not anything a person would say or do. What
    // they actually did was ask for a topic, so that is what it says now. Nothing about
    // the probe sent to the server changes; only what the user reads.
    // SENT: exactly the instruction this has always sent, unchanged.
    // SHOWN: the user's own words. The eyebrow and the body read as one line —
    //        "You asked · About Permit-to-Work" — rather than echoing the control's
    //        caption back at them under a label about answering an interview.
    // A COVERED row is a different request, and the server has to be told which.
    //
    // `scope: 'entry'` routes it away from the cross-history hunt, which files evidence
    // wherever the user names it and writes a CV-WIDE decline on a no — so tapping "I did
    // this here too" and then saying "actually not at this job" would have deleted a
    // requirement they genuinely hold at another one. Entry-scoped, it is one question
    // about one job: the answer banks HERE, and a no silences nothing.
    const alsoHere = row.state === REQUIREMENT_STATE.COVERED;
    send(t('ariaStudio.sectionCoach.checklist.askMe') + `: ${row.name}`, {
      probe: { requirementId: row.requirementId, ...(alsoHere ? { scope: 'entry' } : {}) },
      selected: true,
      display: t(
        alsoHere
          ? 'ariaStudio.sectionCoach.checklist.alsoHereMessage'
          : 'ariaStudio.sectionCoach.checklist.askedMessage',
        { name: row.name }
      ),
      eyebrowKey: 'ariaStudio.sectionCoach.checklist.askedEyebrow',
    }).finally(() => setPendingRequirementId(null));
  };

  const undoDecline = (row) => {
    // Optimistic: the row must stop reading "you said no" the moment it is tapped. A
    // failure here costs nothing that a reload will not restore, and blocking on the
    // network to un-say something is worse than the rare stale row.
    updateCvData({
      skillDeclines: (cvData?.skillDeclines || []).filter(
        (item) => String(item?.name || '').toLowerCase() !== String(row.name || '').toLowerCase()
      ),
    });
    if (draftId) {
      CVService.undeclineSkills(draftId, [row.name]).catch((err) =>
        console.error('Failed to take back a decline', err)
      );
    }
  };

  // What the call was FOR. One coachChatTurn over the spoken transcript, forced to wrap by
  // sending the turn cap as buildTurns (coach.controller's `mustFinish`) — the same
  // mechanism that ends a long typed interview. From here the flow is identical: a
  // description, an evidence ledger, and the bullet-count picker.
  //
  // Two turns is the floor. A call someone abandoned after "hello" has nothing in it, and
  // sending that would spend a turn to be told so.
  //
  // `force` decides which of the two wrap-ups this is:
  //   true  — WRITE THEM NOW. buildTurns at the cap makes the server's `mustFinish` fire, which
  //           forces a description out of whatever is there. Right when the user says they are
  //           done; wrong as a default, because most calls that reach the card were interrupted.
  //   false — ASK ARIA FIRST. An ordinary build turn over the transcript, so she answers the
  //           way she would in chat: readyToDraft if the call covered enough (and the bullet
  //           picker opens anyway), otherwise the one question still missing, free, in the chat.
  const bankCallTranscript = async (turns, { force = true } = {}) => {
    const messages = (turns || [])
      .map((turn) => ({
        who: turn.role === 'candidate' ? 'user' : 'aria',
        text: String(turn.text || '').trim(),
      }))
      .filter((m) => m.text);
    // END ON THE CANDIDATE'S WORD.
    //
    // /coach/chat's contract is that the last message is the user's new turn — true by
    // construction when typing, and false for almost every call, because Aria asks the
    // questions and so speaks last. That mismatch 400'd the wrap-up before anything else ran,
    // and the user was told "couldn't generate bullets" having already spent the minutes.
    //
    // The server now accepts a wrap-up ending on Aria, but this trim stays: it is what makes
    // the fix work on a frontend deployed ahead of the backend, and a trailing question nobody
    // answered is not part of the evidence anyway. Her earlier turns are all still here — they
    // are the questions the answers belong to.
    while (messages.length && messages[messages.length - 1].who === 'aria') messages.pop();
    if (messages.filter((m) => m.who === 'user').length < 1 || messages.length < 2) return false;

    setBankFailed(null);
    setThinking(true);
    try {
      const r = await CVService.coachChat({
        draftId,
        currentStepId: STEP_FOR_SECTION[entry.section] || 'history',
        messages,
        focus: { section: entry.section, sortId: entry.sortId },
        buildTurns: force ? TURN_CAP : Math.max(1, turnsTaken + 1),
        studioInterview: true,
        model: modelId,
        stage: careerStage,
      });

      if (r.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
      }

      // She read the call and is NOT done: her question goes into the chat and the typed
      // interview carries on from there. Only reachable from "ask Aria first" — a forced
      // wrap-up always comes back ready.
      if (!force && !r.readyToDraft) {
        onPush({ who: 'aria', text: r.reply, feedbackId: r.feedbackId });
        return;
      }

      const desc =
        (r.description || '').trim() ||
        messages
          .filter((m) => m.who === 'user')
          .map((m) => m.text)
          .join('. ');
      setDescription(desc);
      setHuntOffers(Array.isArray(r.huntOffers) ? r.huntOffers : []);
      setPhase('picking');
      return true;
    } catch (err) {
      console.error('[AriaLive] could not bank the call', err);
      // NOT A TOAST. This is the moment someone has just spent paid minutes, and a red line
      // that says "couldn't generate bullets" for four unrelated reasons — and disappears
      // before they look up — leaves a paid call with no visible way forward. The card names
      // what actually happened and offers only the doors that lead somewhere from here.
      //
      // The turns are kept so every one of those doors still has the call to work from.
      setBankFailed({ reason: bankFailureReason(err), turns });
      return true;
    } finally {
      setThinking(false);
    }
  };

  const startCall = async () => {
    if (callStarting || call) return;
    setCallEnded(null);
    setCallStarting(true);
    setCallOutOfMinutes(false);
    let spokenTurns = [];
    setBankFailed(null);
    setCallExpanded(true);
    setAriaLine('');
    setCallElapsed(0);
    setCallMuted(false);
    setPressing(false);
    setTalkMode('hands-free');
    setModePending(preferredTalkMode === 'hold');
    const controller = createAriaCall({
      preferTalkMode: preferredTalkMode,
      onTalkMode: (mode) => {
        setTalkMode(mode);
        setModePending(false);
      },
      onAriaText: setAriaLine,
      // ARIA finishing puts the call on hold, and the bullets sheet opens over it.
      holdOnFinish: true,
      onHold: () => {
        const turns = spokenTurns;
        spokenTurns = [];
        setPressing(false);
        setCallExpanded(true);
        setHoldSheet(true);
        Promise.resolve(bankCallTranscript(turns)).then((started) => {
          // Nothing to write from (she finished before they said anything): close the line.
          if (started === false) {
            controller.endHold();
            setHoldSheet(false);
          }
        });
      },
      draftId,
      section: entry.section,
      // WHICH entry. Without it the server falls back to "the newest one in the list", which is
      // right during a build and wrong the moment someone reopens an earlier role — and it is
      // also how the call finds the conversation it should already remember.
      sortId: entry.sortId,
      lang: i18n.language?.slice(0, 2) || 'en',
      callSettings,
      // Both sides into the chat as they are said — the transcript IS the record, and a
      // returning user should be able to read the conversation their bullets came out of.
      onTurn: ({ who, text }) => {
        spokenTurns.push({ role: who === 'user' ? 'candidate' : 'aria', text });
        onPush({ who, text, spoken: true });
      },
      onState: setCallState,
      onEnded: ({ reason }) => {
        setCall(null);
        setCallStream(null);
        setCallSecondsLeft(null);
        setPressing(false);
        setModePending(false);
        // A held call closing: the transcript was handed over when the hold began, and the
        // sheet (if still open) carries on without the line.
        if (holdCallRef.current === controller) holdCallRef.current = null;
        if (reason === END_REASONS.HOLD_CLOSED) {
          setReading(null);
          return;
        }
        const turns = spokenTurns;
        spokenTurns = [];

        // HOW it ended decides what happens next.
        //
        // Aria ended it: she recapped, asked if there was anything else, and heard a clear
        // yes before calling finish_interview. The interview is done by the same standard a
        // typed one is — go straight to the bullets, exactly as typing does.
        if (reason === END_REASONS.ARIA_FINISHED) {
          bankCallTranscript(turns);
          return;
        }

        // The user, the clock, or a lost connection ended it: none of those mean the interview
        // is done. Ask. A call abandoned before they said anything has nothing to decide about
        // — except a DROP, where saying nothing at all is itself worth explaining, or the orb
        // just disappears and the user is left guessing.
        if (turns.some((turn) => turn.role === 'candidate')) {
          setCallEnded({ reason, turns });
        } else if (reason === END_REASONS.DROPPED) {
          toast.error(t('ariaStudio.ariaLive.ended.droppedEmpty'));
        }
      },
      // Logged, not shown. A fatal one already ends the call through onEnded above, which
      // explains itself far better than a toast; the rest are recoverable and not the user's
      // problem.
      onError: (err) => console.error('[AriaLive]', err),
    });

    holdCallRef.current = controller;
    try {
      await controller.start();
      setCall(controller);
      setCallStream(controller.getRemoteStream());
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === 'NO_ARIA_MINUTES') {
        // Not a failure — a boundary. Say so in the stream and offer both doors rather
        // than a red toast that vanishes.
        setCallOutOfMinutes(true);
      } else {
        // A call that would not start has three causes a user can act on, and they need
        // different actions: a refused microphone is a browser permission, a voice feature
        // that is down is worth waiting out, and everything else is worth pressing again.
        // One line for all three told nobody what to do next.
        const failure =
          err?.code === 'MIC_DENIED'
            ? 'micDenied'
            : err?.response?.status === 503
              ? 'unavailable'
              : 'couldntStart';
        toast.error(t(`ariaStudio.ariaLive.start.${failure}`));
      }
      controller.stop();
    } finally {
      setCallStarting(false);
    }
  };

  // THE BUTTON. Shows the brief first when it should, otherwise starts straight away.
  //
  // "Should" = the user has not turned the tips off on their account, AND this build session
  // has not shown them yet. The session half is a transcript marker rather than component
  // state, so a refresh does not bring the tips back after someone has already read them.
  //
  // ── THE PRESS HAS TO BE INSTANT ──
  //
  // This used to `await` TWO requests before it was allowed to do anything visible: the
  // entitlement, for the balance, and the profile, for the tips preference. On a warm server
  // that is a few hundred milliseconds of a tap doing nothing; on a Render dyno that has gone
  // to sleep it is seconds, and it read — correctly — as the feature being slow. Neither
  // request was necessary:
  //
  //   · the tips preference is in the stored user blob, so the browser already knew it;
  //   · the balance was already fetched on page load by the sidebar's wallet, and is shared
  //     through entitlementCache.
  //
  // Both are now read synchronously, and the fetch below runs only in the case where nothing
  // has primed the cache at all — a surface with no wallet mounted. `checkingBalance` covers
  // that path so a slow press is never a dead one.
  const tipsSeenThisSession = messages.some((m) => m?.who === 'calltips');

  // Aria calls have no free taste, so someone who has never bought minutes must not be handed
  // a whole brief to read and a Start button that cannot work. Returns true when the call is
  // refused, having already shown the out-of-minutes card.
  const refusedForNoMinutes = (entitlement) => {
    if (!entitlement) return false; // nothing known — the session endpoint's 402 is the gate
    if ((entitlement?.ariaCall?.secondsRemaining ?? 0) > 0) return false;
    setCallOutOfMinutes(true);
    return true;
  };

  const requestCall = async () => {
    if (callStarting || call || checkingBalance) return;

    // Going straight to the call needs no pre-check at all: startCall's own NO_ARIA_MINUTES
    // 402 shows the same card, and the button reads "Connecting…" the whole time.
    const showTips = !tipsSeenThisSession && !readStoredHideCallTips();
    if (!showTips) return startCall();

    const cached = readCachedEntitlement();
    if (cached) {
      if (!refusedForNoMinutes(cached)) setCallTipsOpen(true);
      return undefined;
    }

    setCheckingBalance(true);
    try {
      const entitlement = await BillingService.getEntitlement();
      primeEntitlement(entitlement);
      if (refusedForNoMinutes(entitlement)) return undefined;
    } catch {
      /* the session endpoint's 402 is the real gate */
    } finally {
      setCheckingBalance(false);
    }
    setCallTipsOpen(true);
    return undefined;
  };

  // Applied locally at once — the call reads this state, not the profile — and saved in
  // the background. A failed save costs the choice on the next device, never this call.
  const changeCallSettings = (next) => {
    setCallSettings(next);
    UserService.updateSettings({ ariaCall: next }).catch((err) =>
      console.error('Failed to save call settings', err)
    );
  };

  const startFromTips = ({ dontShowAgain }) => {
    setCallTipsOpen(false);
    onPush({ who: 'calltips' });
    if (dontShowAgain) {
      UserService.updateSettings({ hideAriaCallTips: true }).catch((err) =>
        console.error('Failed to save the call tips preference', err)
      );
    }
    startCall();
  };

  // The card's "write my bullets" does not write anything yet — it opens the choice between
  // writing them now and letting Aria say whether the call actually covered enough. The calls
  // that reach this card are the interrupted ones, so that question is worth asking before
  // credits are spent on them.
  const [wrapUpTurns, setWrapUpTurns] = useState(null);
  const writeBulletsFromCall = () => {
    setWrapUpTurns(callEnded?.turns || []);
    setCallEnded(null);
  };

  const finishWrapUp = (force) => {
    const turns = wrapUpTurns || [];
    setWrapUpTurns(null);
    bankCallTranscript(turns, { force });
  };

  // CARRY ON IN CHAT, WITH ARIA SHOWING SHE WAS LISTENING.
  //
  // Built entirely on the client, out of their own sentences. That is not a shortcut — this is
  // reached when the wrap-up was REFUSED, most often for want of credits, so asking the model
  // to write a summary is the one thing that cannot work here. Their words are already in the
  // browser; reading them back costs nothing and cannot be refused.
  //
  // The typed interview then continues for real: every spoken turn is in the chat window that
  // goes to the server on the next message, so she answers knowing the whole call.
  const continueInChatFrom = (turns, reason) => {
    setBankFailed(null);
    setCallEnded(null);
    const lines = callRecapLines(turns);
    onPush({
      who: 'aria',
      text: callRecapMessage({
        lines,
        lead: t(`ariaStudio.ariaLive.recap.lead.${reason === 'credits' ? 'credits' : 'generic'}`),
        heard: t('ariaStudio.ariaLive.recap.heard'),
        tail: t('ariaStudio.ariaLive.recap.tail'),
        nothing: t('ariaStudio.ariaLive.recap.nothing'),
      }),
    });
  };

  const keepChattingAfterCall = () => {
    setCallEnded(null);
    // In Aria's voice, into the stream, so the typed interview visibly picks up where the
    // call stopped. Nothing is sent to the model: her next real question comes when they
    // type, with every spoken turn already in the window it reads.
    onPush({ who: 'aria', text: t('ariaStudio.ariaLive.ended.carryOn') });
  };

  // The countdown chip. Display only — the actual wrap-up warning and the hard stop at zero
  // live in lib/ariaLive.js, next to the session they act on. (An earlier version of this
  // comment said the server hangs up via a sideband; that was the gpt-live design and is no
  // longer true — Realtime never tells our server the session id.)
  useEffect(() => {
    if (!call) return undefined;
    const tick = () => {
      setCallSecondsLeft(call.secondsLeft());
      setCallElapsed(call.activeSeconds?.() || 0);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [call]);

  // The remote track arrives a beat after the answer is set, so the orb's analyser has to
  // wait for it rather than capture null once at start.
  useEffect(() => {
    if (!call || callStream) return undefined;
    const id = setInterval(() => {
      const s = call.getRemoteStream();
      if (s) setCallStream(s);
    }, 250);
    return () => clearInterval(id);
  }, [call, callStream]);

  // Leaving the interview ends the call. Without this, moving to the bullet-count picker
  // (which readyToDraft does on its own) would leave a paid call running with nobody
  // talking to it.
  useEffect(() => {
    if (call && phase !== 'chat' && !holdSheet) endCall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(
    () => () => {
      call?.stop();
    },
    [call]
  );

  // Reading aloud ends when ARIA has spoken and gone quiet again.
  useEffect(() => {
    if (!reading) return;
    if (callState === 'speaking') readingHeardRef.current = true;
    else if (callState === 'listening' && readingHeardRef.current) {
      readingHeardRef.current = false;
      setReading(null);
    }
  }, [callState, reading]);

  // ── THE CALL, standing where the textarea does ──
  //
  // Replaces the composer rather than joining it: during a call there is nothing to type
  // into, and a disabled textarea is just furniture. The coach already renders no input at
  // all in three of its four phases, so this is the seam, not a new one.
  // Only when the full-screen call is collapsed (the chevron) does the slim strip stand in the
  // composer's place; tapping it opens the call again.
  // The job's requirements during a call: on the collapsed strip, and above the controls of
  // the full-screen call, so "ask me about this" stays one tap away either way.
  const callRequirementBar = (
    <RequirementBar
      rows={requirementRows}
      onAsk={askRequirement}
      onUndo={undoDecline}
      pendingId={pendingRequirementId}
      askedId={askedRequirementId}
      onOpen={onBarOpen}
      onOpenChange={onBarOpenChange}
      collapseSignal={barCollapseSignal}
      canAsk={callState !== 'connecting' && !(callSecondsLeft != null && callSecondsLeft <= 75)}
      onCall
    />
  );

  const callComposer = phase === 'chat' && call && !callExpanded && !holdSheet && (
    // The whole input surface changing hands. Given its own entrance so the orb arrives
    // rather than replacing the textarea between two frames.
    <motion.div
      {...callEnterAnim(reduce)}
      className="relative shrink-0 pb-[env(safe-area-inset-bottom)]"
    >
      {/* The ONLY thing on screen during a call used to be the orb and its End button.
          Gated twice: the data channel may still be opening while `callState` is
          'connecting' (a steer sent then is silently dropped and reports nothing back),
          and inside the last 75 seconds Aria is already being told to wrap up — a steer
          landing in that window would fight it. */}
      {callRequirementBar}
      <AriaLiveOrb
        state={callState}
        stream={callStream}
        secondsLeft={callSecondsLeft}
        onEnd={endCall}
        onExpand={() => setCallExpanded(true)}
      />
    </motion.div>
  );

  const composer = phase === 'chat' && !call && (
    <div className="relative shrink-0 pb-[env(safe-area-inset-bottom)]">
      {/* Both notices open ABOVE the textarea, so they push it down. Animating the height
          (dockCardAnim) makes that a movement rather than a jump — and, on the way out, lets
          the composer rise back into the space instead of snapping into it. */}
      <AnimatePresence initial={false}>
        {callEnded && (
          <motion.div key="callended" {...dockCardAnim(reduce)}>
            <CallEndedCard
              reason={callEnded.reason}
              busy={thinking}
              onWriteBullets={writeBulletsFromCall}
              onKeepChatting={keepChattingAfterCall}
            />
          </motion.div>
        )}
        {/* The wrap-up was refused. Named, with the doors that still lead somewhere. */}
        {bankFailed && (
          <motion.div key="bankfailed" {...dockCardAnim(reduce)}>
            <CallRecoveryCard
              reason={bankFailed.reason}
              busy={thinking}
              onGetCredits={() => onGetMinutes?.()}
              onRetry={() => bankCallTranscript(bankFailed.turns, { force: true })}
              onContinueChat={() => continueInChatFrom(bankFailed.turns, bankFailed.reason)}
            />
          </motion.div>
        )}
        {/* Out of Aria call minutes. Deliberately NOT a red toast: running out is a boundary,
            not a failure, and it arrives at the exact moment the user most needs to know that
            the other way of answering still works. Both doors are on screen — buy more, or
            carry on typing — and the typed path is never taken away. */}
        {callOutOfMinutes && (
          <motion.div key="outofminutes" {...dockCardAnim(reduce)}>
            <div className="mb-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                {t('ariaStudio.ariaLive.outOfMinutes')}
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onGetMinutes?.()}
                  className="btn-primary aria-keep-size h-11 w-full rounded-xl px-4 py-0 text-[15px] sm:h-10 sm:w-auto sm:text-[14px]"
                >
                  {t('ariaStudio.ariaLive.getMinutes')}
                </button>
                <button
                  type="button"
                  onClick={() => setCallOutOfMinutes(false)}
                  className="aria-keep-size inline-flex h-11 items-center justify-center sm:h-10 w-full rounded-xl border border-slate-300 px-4 text-[15px] font-semibold sm:w-auto sm:text-[14px] text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800 sm:w-auto"
                >
                  {t('ariaStudio.ariaLive.keepTyping')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Sits directly above the input, collapsed, and renders nothing at all when this CV
          has no job to aim at. Ignoring it must stay a complete way to use the interview. */}
      <RequirementBar
        rows={requirementRows}
        onAsk={askRequirement}
        onUndo={undoDecline}
        pendingId={pendingRequirementId}
        askedId={askedRequirementId}
        onOpen={onBarOpen}
        onOpenChange={onBarOpenChange}
        collapseSignal={barCollapseSignal}
        canAsk={!thinking}
      />
      <AriaComposer
        className=""
        inputRef={inputRef}
        value={input}
        onChange={setInput}
        onSend={send}
        disabled={thinking}
        busy={thinking}
        // Was the hard-coded English string "Tell ARIA...". The translation has existed
        // in both locales all along (activityPlaceholder), so a French user was reading
        // English here — and SectionCoach.test.jsx, which finds the composer BY that
        // locale string, could not find it: seven tests in this file have been failing
        // ever since, none of them for the reason they are named after.
        placeholder={t('ariaStudio.sectionCoach.activityPlaceholder')}
        modelId={modelId}
        onSelectModel={selectModel}
        showModelPicker
        showModelNotice
        // No "ARIA is AI and can make mistakes" line, the same as the main chat box.
        hideDisclaimer
        // The same slim, Duet-style box as the main chat.
        compact
        // What this fix was opened to close. It used to sit in the footer below, at 9px and
        // truncated to two terms, between a nav link and a turn counter — a row of chrome,
        // holding the one substantive thing on screen. It belongs above the input, because
        // this is the ONLY place the gaps are ever shown: the "Fixing Experience" divider
        // names the section and nothing else. Same treatment as every other composer note.
        note={
          missingKeywords.length > 0 ? (
            <p className="mb-1.5 text-center font-mono text-[10px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {t('ariaStudio.sectionCoach.aimingAt', { keywords: missingKeywords.join(', ') })}
            </p>
          ) : null
        }
        footer={
          onBack || nearTurnLimit ? (
            <div
              data-coach-footer=""
              className={`mt-1.5 flex items-center gap-2 ${onBack ? 'justify-between' : 'justify-end'}`}
            >
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  {backLabel || `← ${t('ariaStudio.sectionCoach.backToSections')}`}
                </button>
              )}
              {nearTurnLimit && (
                <span className="font-mono text-[9px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  {t('ariaStudio.sectionCoach.questionsLeft', {
                    count: Math.max(0, TURN_CAP - turnsTaken),
                  })}
                </span>
              )}
            </div>
          ) : null
        }
      />
      {/* The way IN to a call. Offered only where speaking genuinely beats typing — a role
          or a project — and only on the web: the Capacitor WebView has no microphone
          permission wired up, so on Android this simply is not here and the textarea above
          is the whole feature, which is the correct degradation. */}
      {canCall && (
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
          {/* Takes the press. On a phone this chip is the doorway to a paid feature and the
              only feedback was a hover colour, which a touch screen never shows — so the tap
              landed with nothing to confirm it while the mic permission prompt was still
              being decided. */}
          <motion.button
            type="button"
            onClick={requestCall}
            disabled={thinking || callStarting || checkingBalance}
            {...pressable(reduce)}
            className="flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:border-slate-900 hover:text-slate-900 disabled:opacity-50 dark:border-slate-600 dark:text-slate-400 dark:hover:border-white dark:hover:text-white"
          >
            <Phone className="h-3 w-3" aria-hidden="true" />
            {callStarting || checkingBalance
              ? t('ariaStudio.ariaLive.connecting')
              : t('ariaStudio.ariaLive.talkInstead')}
          </motion.button>
          {/* How the call will go, right beside the way into it. Shows the current choice so
            nobody has to open it to know; most people won't need to. */}
          <AriaCallSettingsButton
            value={callSettings}
            onChange={changeCallSettings}
            disabled={thinking || callStarting}
          />
        </div>
      )}
    </div>
  );

  // ─── The live card for whichever step of the build we're on ───
  return (
    <>
      {/* A sent answer is already in the stream; make the model round-trip visible so
          the composer never looks stalled while Aria is preparing her follow-up. */}
      {phase === 'chat' && thinking && <AriaThinking variant="chat" />}

      {/* THE PRE-FLIGHT. What she will be listening for in this role, said once, before
          the first answer — so the list is something the user agrees to rather than
          something that happens to them. Three at most, which is the same cap the server
          already applies when it ranks candidates.

          Doing nothing is a complete answer: it disappears after the first turn either
          way, and the interview is identical if it is ignored. */}
      {phase === 'chat' && !thinking && !call && !turnsTaken && preflightRows.length > 0 && (
        <AriaCard cardKey="preflight">
          <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <CardEyebrow>{t('ariaStudio.chat.preflight.eyebrow')}</CardEyebrow>
            <p className="mt-2 text-[13px] text-slate-600 dark:text-slate-300">
              {t('ariaStudio.chat.preflight.lead', { count: preflightRows.length })}
            </p>
            <div className="mt-3 flex flex-col gap-1.5">
              {preflightRows.map((row) => (
                <button
                  key={row.requirementId}
                  type="button"
                  onClick={() => askRequirement(row)}
                  className="flex w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-[13px] font-semibold text-slate-700 transition-colors hover:border-slate-900 dark:border-slate-800 dark:text-slate-200 dark:hover:border-slate-500"
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 rounded-full border border-slate-300 dark:border-slate-700"
                  />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-slate-400 dark:text-slate-500">
              {t('ariaStudio.chat.preflight.orJustTalk')}
            </p>
          </div>
        </AriaCard>
      )}

      {/* Career stage, offered inline when the session never captured one. A TAILOR
          session skips StudioChat's CareerStageAskCard entirely, and 'changer' is the one
          stage that CANNOT be inferred from CV shape — so without this, someone who only
          ever tailors an uploaded CV can never be coached as a career changer.

          Deliberately NOT a blocking card: it sits beside the conversation and can be
          ignored. Interrupting "Edit with Aria" with a questionnaire before the thing the
          user actually clicked is the wrong trade. Answering re-aims the very next
          question, which is when it starts to matter. */}
      {phase === 'chat' && !thinking && !careerStage && onPickCareerStage && (
        <div className="self-start pl-6 flex flex-col gap-1.5 mb-3">
          <span className="font-mono text-[8.5px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {t('ariaStudio.sectionCoach.stageNudge')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CAREER_STAGES.map((s) => (
              <button
                key={s.k}
                type="button"
                onClick={() => onPickCareerStage(s.k)}
                className="text-[13px] sm:text-[11.5px] font-semibold px-3 py-1.5 rounded-full border border-slate-200 text-slate-600 hover:border-slate-900 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-white dark:hover:text-white transition-colors"
              >
                {t(s.labelKey)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* A FULL ANSWER SOUNDS LIKE — two sample answers, under Aria's build-with question.

          This was a lone "Show me an example" pill revealing one italic sentence. One
          example reads as a coincidence: people either copy it wholesale or decide it does
          not describe them. Two that differ in angle read as a range, which is what makes
          them a model rather than a script.

          The server's `suggestions` — the short first-person openings — are deliberately
          NOT shown here: Aria already writes those as bullets in her reply, where each can
          be copied on its own, so a second copy underneath would be the same text twice. */}
      {phase === 'chat' && !thinking && (
        <AnswerExamples
          // Keyed on the samples themselves, so a new turn REMOUNTS it and the panel comes
          // up collapsed for the new question instead of inheriting the last one's state.
          key={exampleAnswers.join('|')}
          examples={exampleAnswers}
        />
      )}

      <AnimatePresence>
        {/* Count picker — the first point anything costs, priced before the click. */}
        {phase === 'picking' && !holdSheet && (
          <AriaCard cardKey="picking" key="picking">
            {/* Duet-style (GENIUS, Dec 2026): one white card, the question and its note up
                top, the count as one row of equal tiles, the model as its own row, and the
                two actions along the bottom edge. */}
            <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              {/* A refused generation, named, above the picker it came from. The count controls
                  stay usable underneath — a smaller number may well be affordable. */}
              {generateFailed && (
                <div className="px-4 pt-4">
                  <CallRecoveryCard
                    reason={generateFailed}
                    busy={thinking}
                    onGetCredits={() => onGetMinutes?.()}
                    onRetry={() => generate(false)}
                    onContinueChat={() => {
                      setGenerateFailed(null);
                      setPhase('chat');
                    }}
                  />
                </div>
              )}
              <div className="px-4 pb-4 pt-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  {t('cvBuilder.askAria.howManyBullets')}
                </p>
                <p className="aria-keep-size mt-1.5 text-[15px] leading-snug text-slate-600 dark:text-slate-300 sm:text-[14px]">
                  {isProject
                    ? t('cvBuilder.askAria.pickerNoteProject')
                    : t('cvBuilder.askAria.pickerNoteRole')}
                </p>
                <div className="mt-5 grid grid-cols-5 gap-2">
                  {[3, 4, 5, 6, 8].map((n) => {
                    const active = count === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCount(n)}
                        className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2.5 transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                            : 'border-slate-200 text-slate-900 hover:border-slate-400 dark:border-slate-700 dark:text-slate-100'
                        }`}
                      >
                        <span className="aria-keep-size text-[18px] font-bold leading-none tabular-nums">
                          {n}
                        </span>
                        <span
                          className={`font-mono text-[10px] ${
                            active
                              ? 'text-white/70 dark:text-slate-900/60'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {n * per} cr
                        </span>
                        {n === REC && (
                          <span className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
                            {t('cvBuilder.askAria.bestFit')}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                <GenerationModelRow
                  action={isProject ? 'project' : 'experience'}
                  value={genModelId}
                  onSelect={setGenModelId}
                  chatTier={tierOf(modelId)}
                  unit="each"
                />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPhase('chat')}
                  className="aria-keep-size rounded-lg px-2 py-1.5 text-[14px] font-semibold text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {t('common.back')}
                </button>
                <button
                  type="button"
                  onClick={() => generate(false)}
                  className="btn-primary aria-keep-size h-10 rounded-full px-5 py-0 text-[15px] sm:text-[14px]"
                >
                  {t('ariaStudio.sectionCoach.draftCount', { n: count, cr: count * per })}
                </button>
              </div>
            </div>
          </AriaCard>
        )}

        {phase === 'generating' && !holdSheet && (
          <AriaThinking variant="draft" label={t('ariaStudio.sectionCoach.generatingBullets')} />
        )}

        {/* Results — per-bullet toggles, a free-re-roll offer, and Apply. */}
        {phase === 'results' && bullets.length > 0 && !holdSheet && (
          <AriaCard wide cardKey="results" key="results">
            {/* ONE CARD. The rows used to sit in a bordered list inside the bordered card,
                so on a phone the eye met two outlines before any words. Now the card is
                the only outline: a title row, the bullets as full-width rows split by
                hairlines, and the actions along the bottom edge. */}
            <div
              data-bullet-results=""
              className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-baseline justify-between gap-3 px-4 pb-3 pt-4">
                <p className="aria-keep-size text-[16px] font-semibold text-slate-900 dark:text-white sm:text-[15px]">
                  {t('ariaStudio.sectionCoach.pickWhatsTrue')}
                </p>
                <span className="aria-keep-size shrink-0 text-[13px] tabular-nums text-slate-400 dark:text-slate-500">
                  {t('ariaStudio.sectionCoach.pickedCount', {
                    n: selected.size,
                    total: bullets.length,
                  })}
                </span>
              </div>
              {rerollNote && (
                <p className="aria-keep-size -mt-1 px-4 pb-3 text-[13px] text-slate-500 dark:text-slate-400">
                  {rerollNote}
                </p>
              )}
              <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
                {bullets.map((b, i) => {
                  const on = selected.has(i);
                  const detail = bulletDetails[i];
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(i)}
                        className={`w-full text-left flex items-start gap-3 px-4 py-3.5 transition-[background-color,opacity] hover:bg-slate-50/70 dark:hover:bg-white/[0.04] ${
                          on ? '' : 'opacity-55'
                        }`}
                      >
                        <span
                          className={`shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                            // Neutral, like every other pick and edit (GENIUS: no green while
                            // editing); green stays for a finished thing.
                            on
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'border-[1.5px] border-slate-300 dark:border-slate-600 text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                        {/* SIZED FOR THE DESKTOP TOO, not only under it.
                            index.css forces every non-mono p/span/li inside an
                            .aria-response-card to 17px below 640px — so on a phone these
                            three lines were comfortable (and completely flat: bullet,
                            evidence and match all at one size). Above 640px that rule
                            stops and the raw values took over: 12.5px of bullet with a
                            10.5px reason under it and a 9px match under that. This is
                            the one card in the build where the user has to READ closely
                            and decide what is true about their own work, and it was the
                            smallest type in the app to do it in.
                            The `sm:` breakpoint is exactly the mobile rule's ceiling, so
                            the two never overlap — and stepping each line separately
                            keeps the hierarchy that the phone's blanket 17px flattens. */}
                        <span className="min-w-0 text-[12.5px] leading-relaxed text-slate-700 sm:text-[14.5px] dark:text-slate-200">
                          <span className="block">{b}</span>
                          {!!detail?.evidence?.length && (
                            <span className="mt-1.5 block text-[10.5px] leading-snug text-slate-500 sm:text-[12.5px] dark:text-slate-400">
                              {t('ariaStudio.sectionCoach.supportedBy', {
                                evidence: detail.evidence
                                  .slice(0, 2)
                                  .map((item) => item.claim)
                                  .join(' · '),
                              })}
                            </span>
                          )}
                          {!!detail?.requirements?.length && (
                            <span className="mt-1 block font-mono text-[9px] uppercase tracking-wide text-emerald-700 sm:text-[10.5px] dark:text-emerald-400">
                              {t('ariaStudio.sectionCoach.matchesRequirements', {
                                requirements: detail.requirements
                                  .map((item) => item.name)
                                  .join(', '),
                              })}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => generate(true)}
                  disabled={applying}
                  className="aria-keep-size text-[14px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 px-2 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  {t('ariaStudio.sectionCoach.tryAnotherAngle')}
                </button>
                <button
                  type="button"
                  onClick={apply}
                  disabled={applying || selected.size === 0}
                  className="btn-primary aria-keep-size h-10 rounded-full px-5 py-0 text-[15px] disabled:opacity-50 sm:text-[14px]"
                >
                  {applying
                    ? t('cvBuilder.askAria.applying')
                    : t('cvBuilder.askAria.applyN', { n: selected.size })}
                </button>
              </div>
            </div>
          </AriaCard>
        )}
      </AnimatePresence>

      {/* The coach's own input lives in the DOCKED slot (StudioChat's dockNode), so it
          stays pinned while the messages scroll. Inline fallback covers the one frame
          before the slot attaches (or if StudioChat provided none). */}
      {callComposer ? (dockNode ? createPortal(callComposer, dockNode) : callComposer) : null}
      {((call && callExpanded) || holdSheet) && (
        <AriaCallScreen
          state={callState}
          stream={callStream}
          ariaLine={ariaLine}
          entryLabel={entry?.title || ''}
          elapsedSec={callElapsed}
          secondsLeft={callSecondsLeft}
          talkMode={modePending ? preferredTalkMode : talkMode}
          modePending={modePending}
          pressing={pressing}
          muted={callMuted}
          holding={holdSheet}
          onCollapse={() => setCallExpanded(false)}
          onTalkModeChange={changeTalkMode}
          onPressTalk={pressTalk}
          onReleaseTalk={releaseTalk}
          onToggleMute={toggleCallMute}
          onEnd={endCall}
          onCloseHold={closeHold}
          footer={phase === 'chat' && call ? callRequirementBar : null}
          holdContent={
            <CallBulletsSheet
              title={entry?.title || ''}
              stage={
                phase === 'results' && bullets.length
                  ? 'results'
                  : phase === 'generating'
                    ? 'generating'
                    : phase === 'picking'
                      ? 'picking'
                      : 'wrapping'
              }
              count={count}
              per={per}
              rec={REC}
              onCount={setCount}
              onWrite={() => generate(false)}
              bullets={bullets}
              picks={picks}
              selected={selected}
              onToggle={toggle}
              canListen={!!call && call.isHolding?.()}
              reading={reading}
              onListenPicks={() => readAloud('picks')}
              onReadAll={() => readAloud('all')}
              onStopReading={stopReading}
              onSave={apply}
              applying={applying}
              onReroll={() => generate(true)}
              failure={
                bankFailed ? (
                  <CallRecoveryCard
                    reason={bankFailed.reason}
                    busy={thinking}
                    onGetCredits={() => onGetMinutes?.()}
                    onRetry={() => bankCallTranscript(bankFailed.turns, { force: true })}
                    onContinueChat={() => {
                      const turns = bankFailed.turns;
                      closeHold();
                      continueInChatFrom(turns, bankFailed.reason);
                    }}
                  />
                ) : generateFailed ? (
                  <CallRecoveryCard
                    reason={generateFailed}
                    busy={thinking}
                    onGetCredits={() => onGetMinutes?.()}
                    onRetry={() => generate(false)}
                    onContinueChat={() => {
                      setGenerateFailed(null);
                      closeHold();
                      setPhase('chat');
                    }}
                  />
                ) : null
              }
            />
          }
        />
      )}
      {/* ── The two call dialogs ──
          Each is mounted ONLY while open, which starts them clean every time: the tips box
          keeps no tick from a dialog that was cancelled, and the announcement keeps no tab.
          AnimatePresence is what lets them still animate closed despite that — it holds the
          subtree for the length of its exit, and the `exit` props inside the modals fire
          through its presence context. Without it, closing would be a hard cut.

          The announcement can never coincide with the tips: it closes before the call button
          it talks about is reachable. */}
      {/* Write them now, or let Aria say whether the call covered enough first. */}
      <CallWrapUpConfirm
        open={!!wrapUpTurns}
        busy={thinking}
        onWriteNow={() => finishWrapUp(true)}
        onAskAria={() => finishWrapUp(false)}
        onCancel={() => setWrapUpTurns(null)}
      />
      <AnimatePresence>
        {introOpen && (
          <AriaCallIntroModal
            key="intro"
            open
            onKeepTyping={() => setIntroOpen(false)}
            onGetMinutes={() => {
              setIntroOpen(false);
              onGetMinutes?.();
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {callTipsOpen && (
          <AriaCallTipsModal
            key="tips"
            open
            settings={callSettings}
            onSettingsChange={changeCallSettings}
            onStart={startFromTips}
            onCancel={() => setCallTipsOpen(false)}
          />
        )}
      </AnimatePresence>
      {composer ? (dockNode ? createPortal(composer, dockNode) : composer) : null}
    </>
  );
};

export default SectionCoach;
