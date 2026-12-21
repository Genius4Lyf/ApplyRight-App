import api from '../services/api';
import { createRealtimeSession, isRealtimeSupported } from './realtime';
import { createPipelineSession } from './ariaPipeline';

// Aria Live — the browser half of a spoken CV build.
//
// ── A THIN ADAPTER, NOT A SECOND TRANSPORT ──
//
// This began as its own WebRTC stack for `gpt-live-1`. It now runs on the SAME engine as the
// mock interview (`gpt-realtime-2.1-mini`), because that is measured at ~₦45/min against
// GPT-Live's flat $0.05/min (~₦78) and a build call is even more listening-heavy than an
// interview — Aria asks one short question, the user talks. For the students this feature
// exists for, ~40% off the voice bill mattered more than the architecture did.
//
// So `lib/realtime.js` does all the hard work — SDP exchange, transcript collection, the
// speaking/listening state machine, mic handling — and this file is:
//
//   1. our session endpoint (reserve the minutes, mint through the server), and
//   2. an adapter that presents the interface SectionCoach already talks to:
//      { start, stop, secondsLeft, getRemoteStream, getLocalStream, getTranscript, steer,
//        isClosed }.
//
// Nothing above this file changed when the engine did, which is the whole point of that
// boundary existing.
//
// ── WHY THERE IS NO DELEGATION HERE ANY MORE ──
//
// GPT-Live let the voice model hand each turn to `coachChatTurn` and wait. Realtime tool
// calling is SYNCHRONOUS — the model cannot say another word until `function_call_output`
// lands — and a `coachChatTurn` round trip is 1.5-3s, which reads as a dropped call. So Aria
// conducts the interview herself from the prompt (see backend `buildAriaLiveInstructions`),
// and the transcript is handed to `coachChatTurn` ONCE at the end, off the latency path.
//
// Not unit-testable under jsdom — no RTCPeerConnection, no getUserMedia. Same constraint, and
// the same reason, as lib/realtime.js: verify a real call by hand in desktop Chrome.

// Web only. The Capacitor Android WebView has no RECORD_AUDIO wired up, so callers MUST check
// this and keep the textarea reachable rather than rendering a button that fails when pressed.
export const isAriaLiveSupported = () => isRealtimeSupported();

// What a call costs once any bought minutes are used up (voice plan stage 4, owner's
// decision 2026-12-19). Billed per 30 seconds; time on hold is free. The server's
// config/catalog.js ARIA_CALL_CREDITS_PER_MINUTE is what is actually charged.
export const CALL_CREDITS_PER_MINUTE = 10;

// Whether the whole-CV call (voice mode, stage 3) is on: it needs the three-part engine,
// which admin switches on. A yes is kept for the page load. A no, or a failure, is asked
// again next time: it used to be kept too, so switching the engine on in Admin left the
// Call option hidden until the page was reloaded (GENIUS, Dec 20 2026).
//
// It answers within ENGINE_CHECK_MS, as off if the server hasn't by then. The New CV's
// first card waited on this answer, and on a slow phone connection or a server waking up
// the request could hang for the app's full two-minute timeout, leaving "Here's how it'll
// run" with no card under it until a refresh (GENIUS, Dec 21 2026).
export const ENGINE_CHECK_MS = 4000;
let buildCallCheck = null;
export const isBuildCallAvailable = () => {
  if (!buildCallCheck) {
    const ask = api
      .get('/aria-live/engine', { timeout: ENGINE_CHECK_MS })
      .then((res) => !!res?.data?.buildCall)
      .catch(() => false);
    const late = new Promise((resolve) => setTimeout(() => resolve(false), ENGINE_CHECK_MS));
    const check = Promise.race([ask, late]).then((on) => {
      if (!on && buildCallCheck === check) buildCallCheck = null;
      return on;
    });
    buildCallCheck = check;
  }
  return buildCallCheck;
};
export const _resetBuildCallCheck = () => {
  buildCallCheck = null;
};

// How the call can end, so the caller can tell a DECISION from an interruption.
//
//   aria_finished — Aria recapped, asked if there was anything else, the user said that's
//                   everything, and she called finish_interview. The interview is done.
//   user_ended    — the End button. Could be done, could be mid-sentence.
//   time_up       — the reservation ran out.
//
// Only the first means "go and write the bullets". The other two ask the user what they want.
export const END_REASONS = {
  ARIA_FINISHED: 'aria_finished',
  USER_ENDED: 'user_ended',
  TIME_UP: 'time_up',
  // The connection went, rather than the call being finished by anyone. Treated like a hang-up
  // from here on — what was said still counts — but named separately so the user is told the
  // truth about why their call stopped.
  DROPPED: 'dropped',
  // The call was on hold (ARIA finished and the bullets sheet is open) and has now been
  // closed: the user saved, or the hold ran up against the reservation. The transcript was
  // already handed over when the hold began, so there is nothing more to bank.
  HOLD_CLOSED: 'hold_closed',
};

// The server charges a reservation in full if it has not been settled within reservedSec + 60s
// of the call starting (ariaLive.controller STALE_GRACE_SEC). A held call is closed this long
// before that, so the settle that reports the real talking time always lands first.
const SERVER_SETTLE_GRACE_SEC = 60;
const HOLD_SAFETY_MARGIN_SEC = 20;

// Transport errors there is no coming back from. A call that hits one of these is over,
// whatever the UI still shows.
const FATAL_ERRORS = new Set(['CONNECTION_LOST', 'HANDSHAKE_FAILED', 'MIC_DENIED']);

// When to warn Aria that the clock is running out. Long enough for her to recap, ask if there
// is anything else, hear the answer and say goodbye — roughly four short turns.
const WRAP_UP_WARNING_SEC = 75;

/**
 * Open a build call.
 *
 * @param {object}   opts
 * @param {string}   opts.draftId
 * @param {string}   opts.section       'experience' | 'project'
 * @param {string}   opts.lang
 * @param {object}   [opts.callSettings] { depth, style, voice, pace } — normalised again server-side
 * @param {Function} [opts.onTurn]      ({ who, text }) => void — a finalised turn, for the chat
 * @param {Function} [opts.onState]     (state) => void  'connecting'|'listening'|'speaking'|'ended'
 * @param {Function} [opts.onEnded]     ({ reason, durationSec }) => void
 * @param {Function} [opts.onError]     (error) => void
 */
export function createAriaCall({
  draftId,
  section,
  // Which entry this call is about. The server needs it for two things: to describe the right
  // role in the prompt, and to find what has already been said about it — a second call must
  // not open by asking someone to repeat an interview they have already given.
  sortId,
  lang = 'en',
  callSettings,
  onTurn,
  onState,
  onEnded,
  onError,
  // 'hold' | 'hands-free'. Push to talk is asked for once the call connects; onTalkMode
  // reports the mode actually in force (it falls back to hands-free if the switch is refused).
  preferTalkMode = 'hands-free',
  onTalkMode,
  // ARIA's current line as she says it, for the call screen's caption.
  onAriaText,
  // (kind) => void. Whether ARIA heard the caller (the ElevenLabs engine only), for the
  // call screen's cue. See lib/ariaPipeline.
  onHeard,
  // When true, ARIA finishing the interview puts the call ON HOLD instead of ending it: the
  // mic goes off, the minute meter stops, and the line stays open so she can read the bullets
  // aloud. onHold({ durationSec }) fires once, with the talking time so far.
  holdOnFinish = false,
  onHold,
  // The whole-CV call (section 'cv', three-part engine only). onAction gets each entry or
  // fact ARIA confirmed ({ type, section, fields }) and may return a promise; the next turn
  // waits for it. When an entry's interview is done the call goes on hold, exactly as
  // holdOnFinish does, and onHold fires; resume() carries the call on afterwards.
  onAction,
}) {
  let session = null;
  let reservationId = null;
  let reservedSec = 0;
  let startedAt = 0;
  // Talking time, which is what the user pays for. Wall time minus time on hold.
  let activeMs = 0;
  let runningSince = 0;
  let holding = false;
  let holdTimer = null;
  let engine = 'realtime';
  let closed = false;
  let clock = null;
  let warned = false;

  const safely = (fn, arg) => {
    try {
      fn?.(arg);
    } catch {
      /* a listener must never take the call down */
    }
  };

  // Tear-down, idempotent. Settles the reservation so the balance is right before the user
  // looks at it. The server settles it anyway — on a timer, and by sweeping a stale one on
  // the next call — so a failed request here costs nothing but a moment's staleness.
  const activeSec = () =>
    Math.round((activeMs + (runningSince ? Date.now() - runningSince : 0)) / 1000);

  // ARIA is done and the bullets are being written. Nothing the user says now is part of the
  // interview, so the mic goes off and the meter stops. The line stays open only so she can
  // read the bullets aloud when asked.
  const hold = () => {
    if (closed || holding) return;
    holding = true;
    if (runningSince) activeMs += Date.now() - runningSince;
    runningSince = 0;
    try {
      session?.setHoldMuted?.(true);
    } catch {
      /* the meter is already stopped, which is what matters */
    }
    const wallSec = startedAt ? (Date.now() - startedAt) / 1000 : 0;
    const budgetSec = reservedSec + SERVER_SETTLE_GRACE_SEC - HOLD_SAFETY_MARGIN_SEC - wallSec;
    holdTimer = setTimeout(() => finish(END_REASONS.HOLD_CLOSED), Math.max(0, budgetSec) * 1000);
    safely(onHold, { durationSec: activeSec() });
  };

  const finish = async (reason = END_REASONS.USER_ENDED) => {
    if (closed) return;
    closed = true;
    if (clock) clearInterval(clock);
    if (holdTimer) clearTimeout(holdTimer);
    safely(onState, 'ended');

    try {
      session?.stop();
    } catch {
      /* already stopped */
    }

    const durationSec = startedAt ? activeSec() : 0;

    // TELL THE UI FIRST, settle in the background.
    //
    // This used to await the settle request before reporting the end, which made the whole
    // ending hostage to one round trip. On a hang-up that is a barely-visible pause; on a
    // DROPPED call it is the worst possible moment to wait on the network, because the network
    // is the thing that just failed — the request sits there until it times out, and for all
    // that time the orb is still up over a call that is already dead.
    //
    // Nothing is lost by not waiting: the response is not read, and the server settles the
    // reservation on its own timer and sweeps a stale one on the next call, so this request is
    // an optimisation (the balance is right sooner) rather than the mechanism.
    safely(onEnded, { reason, durationSec });

    if (reservationId) {
      api.post('/aria-live/end', { reservationId, durationSec }).catch(() => {
        // The server's timer settles it regardless; not worth surfacing to someone who has
        // just hung up.
      });
    }
  };

  const start = async () => {
    safely(onState, 'connecting');

    // OUR server: it reserves the minutes, builds the interview prompt from the draft, and
    // mints the ephemeral secret. A 402 here is the out-of-minutes boundary SectionCoach
    // turns into a card.
    // The settings ride with the call rather than being read from the profile server-side,
    // so a change made seconds before pressing the button applies to THIS call even if the
    // profile save has not landed yet.
    const { data } = await api.post('/aria-live/session', {
      section,
      draftId,
      sortId,
      lang,
      callSettings,
    });
    reservationId = data.reservationId;
    reservedSec = data.reservedSec || 0;

    // The server says which engine runs this call (admin switch): today's realtime model, or
    // the cheaper ElevenLabs engine, which goes turn by turn through our server. Both take
    // the same options and give the same controls, so the rest of this file is shared.
    const createSession =
      data.engine === 'pipeline'
        ? (opts) => createPipelineSession({ ...opts, reservationId: data.reservationId })
        : createRealtimeSession;
    engine = data.engine === 'pipeline' ? 'pipeline' : 'realtime';
    session = createSession({
      preferTalkMode,
      onTalkMode: (mode, info) => {
        try {
          onTalkMode?.(mode, info);
        } catch {
          /* a listener must never take the call down */
        }
      },
      onAriaText: (text) => safely(onAriaText, text),
      onHeard: (kind) => safely(onHeard, kind),
      clientSecret: data.clientSecret,
      model: data.model,
      onState: (s) => safely(onState, s),
      // AN ERROR THAT KILLS THE TRANSPORT IS THE END OF THE CALL, not a note about it.
      //
      // This used to only forward the error, and SectionCoach only logged it. So when a phone
      // lost its connection mid-interview, nothing ended: `finish` never ran, so the orb sat
      // there looking live, `/aria-live/end` was never posted (the reservation waited for the
      // server's own sweep), and — worst of it — everything that had been said was stranded.
      // The user had six minutes of paid conversation in the chat, no bullets, and no way to
      // ask for any. Observed on a real call: 379 seconds spent, zero bullets written.
      //
      // Ending here routes a drop down the same path as hanging up: the reservation settles on
      // the real duration, and the card comes up offering to write the bullets from what was
      // already said. REALTIME_EVENT is deliberately not in the list — the server sends those
      // for recoverable problems mid-session, and ending a good call over one would be worse
      // than the bug this fixes.
      onError: (err) => {
        safely(onError, err);
        if (FATAL_ERRORS.has(err?.code)) finish(END_REASONS.DROPPED);
      },
      // Finalised turns only — realtime emits no partial transcript, which is why the
      // in-flight bubble the GPT-Live version drew is gone. Both sides land in the chat.
      onCaption: (turn) => {
        if (!turn?.text) return;
        safely(onTurn, {
          who: turn.role === 'candidate' ? 'user' : 'aria',
          text: turn.text,
        });
      },
      // Aria speaks first: she has to open the interview, not wait to be prompted by someone
      // who does not yet know what the call is for.
      autoGreet: true,
      // She decided the interview is done AND the user agreed — and her goodbye has finished
      // playing. The one ending that means "write the bullets now".
      // With holdOnFinish the call goes on hold instead, so the bullets can be read aloud.
      onFinish: () => (holdOnFinish ? hold() : finish(END_REASONS.ARIA_FINISHED)),
      // The whole-CV call only (the realtime engine never sends these).
      onAction: (action) => (onAction ? onAction(action) : undefined),
      onBullets: () => hold(),
    });

    await session.start();
    startedAt = Date.now();
    runningSince = startedAt;

    // THE CLOCK. Two jobs, and the second one was missing entirely.
    //
    // 1. A time check a little before the end, injected as a system note rather than forcing
    //    a response — so it never makes Aria talk over someone mid-answer; she acts on it at
    //    her next turn by going straight to the recap (see "IF YOU ARE TOLD TIME IS NEARLY UP"
    //    in the backend prompt).
    //
    // 2. A hard stop at the reservation. Realtime never tells our server the session id, so
    //    the server cannot hang up — and nothing in the browser did either. The countdown chip
    //    reached 0:00 and the call simply carried on, on our OpenAI bill, past the minutes the
    //    user had paid for. The clamp meant the USER was never overcharged; WE were.
    clock = setInterval(() => {
      // On hold the meter is stopped, and the hold has its own deadline (see hold()).
      if (holding) return;
      const left = reservedSec - activeSec();
      if (!warned && left <= WRAP_UP_WARNING_SEC && reservedSec > WRAP_UP_WARNING_SEC) {
        warned = true;
        try {
          session?.sendInstruction(
            'TIME IS NEARLY UP: about a minute left on this call. Stop opening new topics. At your next turn, go straight to the recap and ask if there is anything else. Then say goodbye and call finish_interview.',
            false
          );
        } catch {
          /* best-effort: the hard stop below still ends the call */
        }
      }
      if (left <= 0) finish(END_REASONS.TIME_UP);
    }, 1000);

    return { reservedSec, mode: data.mode };
  };

  return {
    start,
    stop: () => finish(END_REASONS.USER_ENDED),
    /** Seconds left in this call, for the countdown chip. */
    secondsLeft: () => (startedAt ? Math.max(0, reservedSec - activeSec()) : reservedSec),
    /** Talking time so far, in seconds. Time on hold is not counted. */
    activeSeconds: () => (startedAt ? activeSec() : 0),
    isHolding: () => holding,
    /** 'realtime' | 'pipeline' — which engine the server chose for this call. */
    getEngine: () => engine,
    /** Close a held call. The transcript was handed over when the hold began. */
    endHold: () => finish(END_REASONS.HOLD_CLOSED),
    /**
     * The whole-CV call: take the call off hold and carry on. The meter starts again and the
     * mic comes back. Returns false if the call is over.
     */
    resume: () => {
      if (closed) return false;
      if (!holding) return true;
      holding = false;
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
      runningSince = Date.now();
      try {
        session?.interrupt?.();
        session?.setHoldMuted?.(false);
      } catch {
        /* the mic follows the next press */
      }
      return true;
    },
    /**
     * The whole-CV call: have ARIA speak now, off hold, from an app note (what was just
     * saved, and what next). Returns false if the call is over or still on hold.
     */
    prompt: (text) => {
      if (closed || holding || !text) return false;
      try {
        session?.sendInstruction?.(text, true);
        return true;
      } catch {
        return false;
      }
    },
    /** The whole-CV call: the entry the call is now about, or null at the door. */
    setFocus: (focus) => session?.setFocus?.(focus),
    /** The whole-CV call: the part just worked on is saved; the next part starts fresh. */
    markSaved: () => session?.markSaved?.(),
    /**
     * On hold only: have ARIA say something, in her own voice, on the open line. Used to read
     * the bullets aloud. The mic stays off, so this never starts a turn for the user.
     */
    speak: (text) => {
      if (closed || !holding || !text) return false;
      try {
        session?.interrupt?.();
        session?.sendInstruction?.(text, true);
        return true;
      } catch {
        return false;
      }
    },
    /** Stop ARIA mid-sentence (the Stop control while she reads). */
    interrupt: () => {
      try {
        session?.interrupt?.();
      } catch {
        /* nothing playing */
      }
    },
    pressTalk: () => (!closed && !holding ? !!session?.pressTalk?.() : false),
    releaseTalk: () => session?.releaseTalk?.(),
    setTalkMode: (mode) => {
      if (closed || holding) return;
      session?.setTalkMode?.(mode);
    },
    getTalkMode: () => session?.getTalkMode?.() || 'hands-free',
    /** Hands-free only: mute or unmute the mic. Returns the new muted state. */
    toggleMute: () => (closed || holding ? undefined : session?.toggleMute?.()),
    /** The live remote stream, for the orb's audio analyser. */
    getRemoteStream: () => session?.getRemoteStream() || null,
    getLocalStream: () => session?.getLocalStream() || null,
    /** Every finalised turn, in order — the material the bullets get built from. */
    getTranscript: () => session?.getTranscript() || [],
    /**
     * Steer the live call without interrupting it.
     *
     * The note goes in as a SYSTEM conversation item, so the model picks it up at its NEXT
     * turn rather than being forced to answer now — she is never cut off mid-sentence. It
     * reaches neither the graded transcript (collectTranscript records only audio
     * transcription events) nor the turns banked to /coach/chat (those come from onCaption),
     * so a steer can never end up as evidence on someone's CV.
     *
     * Silent when the call is over or the data channel has not opened yet; the caller gates
     * on callState for that, because nothing is reported back from here.
     */
    steer: (text) => {
      if (closed || !text) return;
      try {
        session?.sendInstruction?.(text);
      } catch (err) {
        console.error('Aria call steer failed', err);
      }
    },
    isClosed: () => closed,
  };
}

export default createAriaCall;
