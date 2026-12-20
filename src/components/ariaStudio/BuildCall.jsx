import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import CVService from '../../services/cv.service';
import { tierOf, costForActionTier } from '../../lib/models';
import { useAriaModel } from '../../hooks/useAriaModel';
import { useGenerationModel } from '../../hooks/useGenerationModel';
import { useAriaStudio } from '../../context/AriaStudioContext';
import { readStoredCallSettings } from '../../lib/ariaCallSettings';
import { bankFailureReason } from '../../lib/callRecovery';
import { createAriaCall, END_REASONS } from '../../lib/ariaLive';
import { choosePicks, readAloudInstruction } from '../../lib/ariaPicks';
import { readTalkMode, writeTalkMode } from '../../lib/ariaTalkMode';
import useHeardCue from './useHeardCue';
import { STEP_FOR_FOCUS } from '../../lib/studioFlow';
import AriaCallScreen from './AriaCallScreen';
import CallBulletsSheet from './CallBulletsSheet';
import CallRecoveryCard from './CallRecoveryCard';

// ONE CALL THAT BUILDS THE CV (voice mode, stage 3 of the approved plan, Dec 2026).
//
// Opened from the section menu. ARIA greets them by name and asks where to start; they can go
// in any order. When she has confirmed the basics of an entry, the server hands an action back
// and this component asks StudioChat to create it, so the CV fills in while they talk. A job or
// project then becomes the call's focus, and the interview for it is the same one the per-entry
// call has always run. When she has enough she says she is writing the bullets: the call goes
// on hold (the meter stops), the bullets are written through the typed path, they pick the ones
// that are true, and the call carries on with the next part.
//
// The call screen shows only ARIA's words, never theirs (stated by the owner). Both sides still
// go into the chat, which is the record the bullets are written from.
//
// Only offered when the three-part engine is on: that is where the server sees each turn.

// How many bullets to suggest, the same defaults as the per-entry call.
const REC = { experience: 6, project: 4 };
// The interview's turn cap, sent so the wrap-up writes the description now.
const TURN_CAP = 10;

// What the call screen says when the call carries on through a problem.
const CALL_WARNINGS = {
  VOICE_FAILED: 'voiceFailed',
  AUDIO_BLOCKED: 'audioBlocked',
  TURN_FAILED: 'turnFailed',
  VOICE_PLAYBACK_FAILED: 'playbackFailed',
  HEARING_FAILED: 'hearingFailed',
  LISTEN_BLOCKED: 'listenBlocked',
};

const BuildCall = ({
  draftId,
  careerStage = null,
  // (section, fields) => Promise<sortId|null>. Creates the entry and fills it in.
  onStartEntry,
  // (fields) => Promise<void>
  onAddCertification,
  // (section, sortId, bullets) => Promise<{ ok }>
  onApplyBullets,
  // (...msgs) => void. Both sides of the call, into the chat as they are said.
  onPush,
  // () => void. Take them to buy call minutes.
  onGetMinutes,
  // ({ reason, opened }) => void. The call is over. `opened` is 'skills' or 'summary' when
  // ARIA handed one of those to the chat.
  onClose,
}) => {
  const { t, i18n } = useTranslation();
  const { cvData, updateCvData } = useAriaStudio();
  const { modelId } = useAriaModel({ draftId, cvData, updateCvData });
  const { genModelId } = useGenerationModel(modelId);
  const per = costForActionTier('GENERATE_BULLET', tierOf(genModelId)) ?? 1;

  const [call, setCall] = useState(null);
  const [callState, setCallState] = useState('connecting');
  const [callStream, setCallStream] = useState(null);
  const [ariaLine, setAriaLine] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [preferredTalkMode, setPreferredTalkMode] = useState(readTalkMode);
  const [talkMode, setTalkMode] = useState('hands-free');
  const [modePending, setModePending] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [muted, setMuted] = useState(false);
  const heard = useHeardCue();
  // The entry the call is about right now: { section, sortId, title } or null at the door.
  const [focus, setFocusState] = useState(null);
  // The hold: 'wrapping' | 'picking' | 'generating' | 'results', or null when not on hold.
  const [hold, setHold] = useState(null);
  const [bankFailed, setBankFailed] = useState(null);
  const [description, setDescription] = useState('');
  const [count, setCount] = useState(REC.experience);
  const [bullets, setBullets] = useState([]);
  const [picks, setPicks] = useState(() => new Set());
  const [selected, setSelected] = useState(() => new Set());
  const [applying, setApplying] = useState(false);
  const [reading, setReading] = useState(null);

  const callRef = useRef(null);
  const focusRef = useRef(null);
  // The turns since the current entry was opened: what its bullets are written from.
  const segmentRef = useRef([]);
  const openedRef = useRef(false);
  const startedRef = useRef(false);
  const warned = useRef(new Set());

  const setFocus = (next) => {
    focusRef.current = next;
    setFocusState(next);
    callRef.current?.setFocus?.(next);
  };

  // ── What ARIA confirmed ──
  const handleAction = async (action) => {
    if (!action) return;
    if (action.type === 'start_entry') {
      const sortId = await onStartEntry?.(action.section, action.fields || {});
      if (!sortId) return;
      if (action.section === 'experience' || action.section === 'project') {
        segmentRef.current = [];
        setCount(REC[action.section]);
        setFocus({ section: action.section, sortId, title: action.fields?.title || '' });
      } else {
        // Education is finished in one go: the next part starts fresh.
        callRef.current?.markSaved?.();
      }
      return;
    }
    if (action.type === 'add_certification') {
      await onAddCertification?.(action.fields || {});
      callRef.current?.markSaved?.();
      return;
    }
    if (action.type === 'open_section') {
      openedRef.current = action.section;
    }
  };

  // ── The hold: write the bullets for the entry just covered ──
  const bank = async () => {
    const f = focusRef.current;
    if (!f) return false;
    const messages = segmentRef.current
      .map((turn) => ({ who: turn.who, text: String(turn.text || '').trim() }))
      .filter((m) => m.text);
    while (messages.length && messages[messages.length - 1].who === 'aria') messages.pop();
    if (!messages.some((m) => m.who === 'user')) return false;

    setBankFailed(null);
    setHold('wrapping');
    try {
      const r = await CVService.coachChat({
        draftId,
        currentStepId: STEP_FOR_FOCUS[f.section] || 'history',
        messages,
        focus: { section: f.section, sortId: f.sortId },
        buildTurns: TURN_CAP,
        studioInterview: true,
        model: modelId,
        stage: careerStage,
      });
      if (r.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: r.remainingCredits }));
      }
      const desc =
        (r.description || '').trim() ||
        messages
          .filter((m) => m.who === 'user')
          .map((m) => m.text)
          .join('. ');
      setDescription(desc);
      setHold('picking');
      return true;
    } catch (err) {
      console.error('[BuildCall] could not bank the entry', err);
      setBankFailed({ reason: bankFailureReason(err) });
      return true;
    }
  };

  const generate = async (reroll = false) => {
    const f = focusRef.current;
    if (!f) return;
    setBankFailed(null);
    setHold('generating');
    try {
      const res = await CVService.coachGenerateBullets({
        draftId,
        section: f.section,
        sortId: f.sortId,
        description,
        count,
        reroll,
        model: genModelId,
      });
      const list = res.bullets || [];
      const pickIdx = choosePicks(res.bulletDetails || [], list);
      setBullets(list);
      setPicks(new Set(pickIdx));
      setSelected(new Set(pickIdx.length ? pickIdx : list.map((_, i) => i)));
      if (res.remainingCredits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.remainingCredits }));
      }
      setHold('results');
    } catch (err) {
      setBankFailed({ reason: bankFailureReason(err), generating: true });
      setHold(reroll ? 'results' : 'picking');
    }
  };

  // Back to talking, with a note for ARIA about what just happened.
  const carryOn = (note) => {
    const c = callRef.current;
    c?.interrupt?.();
    setHold(null);
    setReading(null);
    setBullets([]);
    setPicks(new Set());
    setSelected(new Set());
    setDescription('');
    setBankFailed(null);
    setFocus(null);
    c?.markSaved?.();
    if (c?.resume?.()) c.prompt?.(note);
  };

  const save = async () => {
    const f = focusRef.current;
    const add = [...selected]
      .sort((a, b) => a - b)
      .map((i) => bullets[i])
      .filter(Boolean);
    if (!f || !add.length) return;
    setApplying(true);
    const res = await onApplyBullets?.(f.section, f.sortId, add);
    setApplying(false);
    if (!res?.ok) {
      toast.error(t('cvBuilder.askAria.syncFailed'));
      return;
    }
    carryOn(
      `The person saved ${add.length} bullet point${add.length === 1 ? '' : 's'} to "${f.title || 'this entry'}". Say in a few words that it is on their CV, then ask what they would like to do next. Do not greet them again.`
    );
  };

  // Closing the sheet without saving: the entry stays, without bullets, and the call goes on.
  const skipBullets = () => {
    const f = focusRef.current;
    carryOn(
      `The person closed the bullet points for "${f?.title || 'this entry'}" without saving any. Say that is fine and they can add them later in the chat, then ask what they would like to do next.`
    );
  };

  const readAloud = (which) => {
    const c = callRef.current;
    if (!c?.isHolding?.()) return;
    const lines =
      which === 'picks' ? [...picks].sort((a, b) => a - b).map((i) => bullets[i]) : bullets;
    const text = readAloudInstruction(lines, { picks: which === 'picks' });
    if (text && c.speak(text)) setReading(which);
  };
  const stopReading = () => {
    callRef.current?.interrupt?.();
    setReading(null);
  };

  const toggle = (i) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  // The call's callbacks are set up once, when it starts, so they reach this render's
  // handlers (and StudioChat's, whose closures read the live entry) through a ref.
  const latest = useRef({});
  latest.current = { handleAction, bank, carryOn, onPush, onClose };

  // ── The call ──
  const start = async () => {
    setModePending(preferredTalkMode === 'hold');
    const controller = createAriaCall({
      draftId,
      section: 'cv',
      lang: i18n.language?.slice(0, 2) || 'en',
      callSettings: readStoredCallSettings(),
      preferTalkMode: preferredTalkMode,
      onTalkMode: (mode) => {
        setTalkMode(mode);
        setModePending(false);
      },
      onAriaText: setAriaLine,
      onHeard: heard.onHeard,
      onAction: (action) => latest.current.handleAction(action),
      onHold: () => {
        setPressing(false);
        Promise.resolve(latest.current.bank()).then((started) => {
          // Nothing to write from: carry straight on.
          if (started === false) {
            latest.current.carryOn(
              'There was nothing to write bullet points from yet. Ask them, in one question, what they actually did there.'
            );
          }
        });
      },
      onTurn: ({ who, text }) => {
        if (focusRef.current) segmentRef.current.push({ who, text });
        latest.current.onPush?.({ who, text, spoken: true });
      },
      onState: setCallState,
      onEnded: ({ reason }) => {
        callRef.current = null;
        setCall(null);
        setCallStream(null);
        if (reason === END_REASONS.DROPPED) toast.error(t('ariaStudio.ariaLive.buildCall.dropped'));
        latest.current.onClose?.({ reason, opened: openedRef.current || null });
      },
      onError: (err) => {
        console.error('[BuildCall]', err);
        // Problems the call carries on through, said once each per call so a silent ARIA
        // never looks like a working one.
        const key = CALL_WARNINGS[err?.code];
        if (key && !warned.current.has(err.code)) {
          warned.current.add(err.code);
          // A playback failure carries what the browser said, so it can be traced.
          toast.error(
            t(`ariaStudio.ariaLive.buildCall.${key}`),
            (err.code === 'VOICE_PLAYBACK_FAILED' || err.code === 'HEARING_FAILED') && err.message
              ? { description: err.message }
              : undefined
          );
        }
      },
    });
    callRef.current = controller;
    try {
      await controller.start();
      setCall(controller);
      setCallStream(controller.getRemoteStream());
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === 'NO_ARIA_MINUTES') {
        toast.error(t('ariaStudio.ariaLive.buildCall.noMinutes'));
        onGetMinutes?.();
      } else {
        console.error('[BuildCall] could not start', err);
        const failure =
          err?.code === 'MIC_DENIED'
            ? 'micDenied'
            : code === 'CALL_IN_PROGRESS'
              ? 'callInProgress'
              : err?.response?.status === 503 || code === 'BUILD_CALL_UNAVAILABLE'
                ? 'unavailable'
                : 'couldntStart';
        // With the reason underneath, so a failure can be traced from a screenshot.
        const reason =
          failure === 'couldntStart'
            ? [err?.response?.status, code || err?.response?.data?.message || err?.message]
                .filter(Boolean)
                .join(' · ')
            : '';
        toast.error(
          t(`ariaStudio.ariaLive.start.${failure}`),
          reason ? { description: reason } : undefined
        );
      }
      callRef.current = null;
      controller.stop();
      onClose?.({ reason: 'not_started', opened: null });
    }
  };

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    start();
    return () => {
      callRef.current?.stop?.();
    };
    // Starts once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!call) return undefined;
    const tick = () => {
      setSecondsLeft(call.secondsLeft());
      setElapsed(call.activeSeconds?.() || 0);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [call]);

  useEffect(() => {
    if (!call || callStream) return undefined;
    const id = setInterval(() => {
      const s = call.getRemoteStream();
      if (s) setCallStream(s);
    }, 300);
    return () => clearInterval(id);
  }, [call, callStream]);

  const changeTalkMode = (mode) => {
    if (!call || modePending) return;
    setPreferredTalkMode(mode);
    writeTalkMode(mode);
    setModePending(true);
    call.setTalkMode(mode);
  };

  return (
    <AriaCallScreen
      state={callState}
      stream={callStream}
      ariaLine={ariaLine}
      entryLabel={focus?.title || t('ariaStudio.ariaLive.buildCall.label')}
      elapsedSec={elapsed}
      secondsLeft={secondsLeft}
      talkMode={modePending ? preferredTalkMode : talkMode}
      modePending={modePending}
      pressing={pressing}
      heard={heard.cue}
      muted={muted}
      holding={!!hold}
      onTalkModeChange={changeTalkMode}
      onPressTalk={() => {
        heard.clear();
        if (call?.pressTalk?.()) setPressing(true);
      }}
      onReleaseTalk={() => {
        setPressing(false);
        call?.releaseTalk?.();
      }}
      onToggleMute={() => {
        const m = call?.toggleMute?.();
        if (typeof m === 'boolean') setMuted(m);
      }}
      onEnd={() => (callRef.current ? callRef.current.stop() : onClose?.({ reason: 'user_ended' }))}
      onCloseHold={skipBullets}
      holdContent={
        <CallBulletsSheet
          title={focus?.title || ''}
          stage={hold || 'wrapping'}
          count={count}
          per={per}
          rec={REC[focus?.section] || REC.experience}
          onCount={setCount}
          onWrite={() => generate(false)}
          bullets={bullets}
          picks={picks}
          selected={selected}
          onToggle={toggle}
          canListen={!!call?.isHolding?.()}
          reading={reading}
          onListenPicks={() => readAloud('picks')}
          onReadAll={() => readAloud('all')}
          onStopReading={stopReading}
          onSave={save}
          applying={applying}
          onReroll={() => generate(true)}
          failure={
            bankFailed ? (
              <CallRecoveryCard
                reason={bankFailed.reason}
                busy={hold === 'wrapping' || hold === 'generating'}
                onGetCredits={() => onGetMinutes?.()}
                onRetry={() => (bankFailed.generating ? generate(false) : bank())}
                onContinueChat={skipBullets}
              />
            ) : null
          }
        />
      }
    />
  );
};

export default BuildCall;
