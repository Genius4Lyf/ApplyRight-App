import api from '../services/api';
import { takePrimedAudio } from './callAudio';

// ARIA's cheaper voice engine, the browser half (voice plan stage 2, Dec 2026).
//
// Same controls and callbacks as the realtime session (lib/realtime.js), so lib/ariaLive.js
// can run a call on either engine. The difference is underneath: instead of a live audio
// link to a speech-to-speech model, the user's answer is RECORDED here (while the button is
// held, or until a pause in hands-free mode) and sent to our server as one clip. The server
// transcribes it (ElevenLabs), asks a light text model for ARIA's next line, and returns her
// words and her voice (ElevenLabs), which play here.
//
// Nothing is sent while nobody is talking, which is most of why this costs about half as
// much a minute as the realtime model.
//
// `deps` exists for the tests: every browser API this touches can be swapped for a fake.

// Hands-free turn taking. A pause this long after speech ends the answer; people stop to
// think, so it is generous (the realtime engine uses about 1.8 s for the same reason).
const SILENCE_MS = 1700;
// Sound above this level (RMS, 0..1) counts as speech.
const SPEECH_LEVEL = 0.035;
// Speech must last this long to start an answer, so a door or a cough does not.
const SPEECH_START_MS = 180;
// An answer shorter than this is thrown away rather than sent.
const MIN_CLIP_MS = 450;
// Longest single answer. Past this the clip is sent and listening starts again.
const MAX_CLIP_MS = 60000;
// The mic keeps recording this long after the button is let go, so the last word lands.
const RELEASE_TAIL_MS = 220;
// How long the call waits for the browser to start its audio before going on without it.
const RESUME_WAIT_MS = 400;
const VAD_TICK_MS = 50;

const pickMimeType = (MR) => {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  if (!MR || typeof MR.isTypeSupported !== 'function') return '';
  return types.find((t) => MR.isTypeSupported(t)) || '';
};

const extFor = (type) => (/mp4|m4a|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm');

const base64ToBlob = (b64, type) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
};

// iPhone, iPod, or an iPad (which reports itself as a Mac with a touch screen).
const isAppleMobile = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1));

const defaultDeps = () => ({
  getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
  AudioContextCtor:
    typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : undefined,
  MediaRecorderCtor: typeof window !== 'undefined' ? window.MediaRecorder : undefined,
  createAudio: () => new Audio(),
  takePrimed: () => takePrimedAudio(),
  isAppleMobile: () => isAppleMobile(),
  post: (url, body, config) => api.post(url, body, config),
  createObjectURL: (b) => URL.createObjectURL(b),
  revokeObjectURL: (u) => URL.revokeObjectURL(u),
  now: () => Date.now(),
});

export const isPipelineSupported = () =>
  typeof window !== 'undefined' &&
  !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
  typeof window.MediaRecorder !== 'undefined';

/**
 * @param {object} opts
 * @param {string} opts.reservationId   from POST /aria-live/session
 * @param {Function} [opts.onState]     'connecting'|'listening'|'thinking'|'speaking'|'idle'
 * @param {Function} [opts.onError]     ({ code, message })
 * @param {Function} [opts.onCaption]   ({ role: 'candidate'|'interviewer', text })
 * @param {Function} [opts.onAriaText]  her current line
 * @param {Function} [opts.onFinish]    she finished the interview and her goodbye has played
 * @param {string}   [opts.preferTalkMode] 'hold' | 'hands-free'
 * @param {Function} [opts.onTalkMode]  (mode, { rejected })
 * @param {boolean}  [opts.autoGreet]   ARIA opens the call
 * @param {Function} [opts.onAction]    the whole-CV call only: an entry to start or a fact to
 *                                      save ({ type, section, fields }). May return a promise;
 *                                      the next turn waits for it.
 * @param {Function} [opts.onBullets]   the whole-CV call only: the entry's interview is done
 *                                      and her line about it has played
 * @param {object}   [deps]
 */
export function createPipelineSession(
  {
    reservationId,
    onState,
    onError,
    onCaption,
    onAriaText,
    onFinish,
    preferTalkMode = 'hands-free',
    onTalkMode,
    autoGreet = true,
    onAction,
    onBullets,
    // (kind) => void. Whether ARIA heard the caller, for the call screen's cue:
    // 'sending' (their answer is on its way), 'heard' (it came back as words), 'missed'
    // (it came back empty), 'short' (released before there was anything to send),
    // 'failed' (her hearing failed on the server).
    onHeard,
  },
  deps = defaultDeps()
) {
  let stopped = false;
  let localStream = null;
  let micTrack = null;
  let ctx = null;
  let analyser = null;
  let levelData = null;
  let dest = null;
  let audioEl = null;
  let audioUrl = null;
  let recorder = null;
  let chunks = [];
  let clipStartedAt = 0;
  let sendClip = false;
  let recording = false;
  let releaseTimer = null;
  let vadTimer = null;
  let voiceSince = 0;
  let lastVoiceAt = 0;
  let talkMode = preferTalkMode === 'hold' ? 'hold' : 'hands-free';
  let pressing = false;
  let holdMuted = false;
  let userMuted = false;
  let speaking = false;
  let busy = false;
  let inFlight = null;
  let pendingFinish = false;
  let finishFired = false;
  let pendingNotes = [];
  // The whole-CV call: which entry is open (sent with every turn), whether the last part
  // was just saved (the server then starts the next part fresh), and an action the app is
  // still applying (the next turn waits for it, so the server sees the new entry).
  let focus = null;
  let resetNext = false;
  let actionPending = null;
  let pendingBullets = false;
  const transcript = [];

  const safely = (fn, ...args) => {
    try {
      fn?.(...args);
    } catch {
      /* a listener must never take the call down */
    }
  };
  const state = (s) => safely(onState, s);
  const heard = (kind) => safely(onHeard, kind);

  const applyMic = () => {
    if (micTrack) micTrack.enabled = !userMuted && !holdMuted;
  };

  // ── Recording ──
  const beginClip = () => {
    if (!recorder || recording || stopped) return;
    chunks = [];
    sendClip = false;
    recording = true;
    clipStartedAt = deps.now();
    try {
      recorder.start();
    } catch {
      recording = false;
    }
  };

  const endClip = (send) => {
    if (!recording) return;
    recording = false;
    const longEnough = deps.now() - clipStartedAt >= MIN_CLIP_MS;
    sendClip = !!send && longEnough;
    // A press too short to hold an answer: say so, or the caller is left wondering.
    if (send && !longEnough && talkMode === 'hold') heard('short');
    try {
      recorder.stop();
    } catch {
      /* already stopped */
    }
  };

  const onRecorded = () => {
    const type = recorder?.mimeType || chunks[0]?.type || 'audio/webm';
    const blob = new Blob(chunks, { type });
    chunks = [];
    if (sendClip && blob.size > 0 && !stopped && !holdMuted) {
      heard('sending');
      turn({ clip: blob, type });
    } else if (!speaking && !busy && !stopped) {
      state('listening');
    }
  };

  // ── Playback ──
  const finishIfDue = () => {
    if (pendingFinish && !finishFired) {
      finishFired = true;
      safely(onFinish);
      return;
    }
    if (pendingBullets) {
      pendingBullets = false;
      safely(onBullets);
    }
  };

  const play = (b64, type) =>
    new Promise((resolve) => {
      if (!audioEl || !b64) return resolve(false);
      if (audioUrl) deps.revokeObjectURL(audioUrl);
      audioUrl = deps.createObjectURL(base64ToBlob(b64, type || 'audio/mpeg'));
      audioEl.onended = () => resolve(true);
      audioEl.onerror = () => resolve(false);
      audioEl.src = audioUrl;
      speaking = true;
      state('speaking');
      const p = audioEl.play?.();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          // Only an autoplay refusal is the browser holding her back; anything else (a clip
          // it couldn't decode, a play cut short) is reported as itself. On a refusal, the
          // next tap anywhere plays her line, since a tap is all the browser is waiting for.
          const blocked = err?.name === 'NotAllowedError';
          safely(onError, {
            code: blocked ? 'AUDIO_BLOCKED' : 'VOICE_PLAYBACK_FAILED',
            message: [err?.name, err?.message].filter(Boolean).join(': '),
          });
          if (blocked && typeof document !== 'undefined') {
            const replay = () => {
              if (stopped || !audioEl) return;
              const again = audioEl.play?.();
              if (again && typeof again.catch === 'function') again.catch(() => resolve(false));
            };
            document.addEventListener('pointerdown', replay, { once: true, capture: true });
            return;
          }
          resolve(false);
        });
      }
    });

  const interrupt = () => {
    if (!speaking) return;
    try {
      audioEl?.pause?.();
    } catch {
      /* nothing playing */
    }
    speaking = false;
    if (audioEl?.onended) {
      const done = audioEl.onended;
      audioEl.onended = null;
      done();
    }
  };

  // ── One turn ──
  const turn = async ({ clip, type, greet = false, notes = [] } = {}) => {
    if (stopped) return;
    // A newer turn replaces one still in flight (the user pressed again).
    if (inFlight) inFlight.abort();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    inFlight = controller;
    busy = true;
    state('thinking');

    if (actionPending) {
      try {
        await actionPending;
      } catch {
        /* the app reports its own failures */
      }
      if (controller?.signal?.aborted || stopped) return;
    }

    const allNotes = [...pendingNotes, ...notes].filter(Boolean);
    pendingNotes = [];
    const form = new FormData();
    form.append('reservationId', reservationId);
    if (greet) form.append('greet', 'true');
    if (focus) form.append('focus', JSON.stringify(focus));
    if (resetNext) {
      form.append('reset', 'true');
      resetNext = false;
    }
    if (allNotes.length) form.append('notes', JSON.stringify(allNotes));
    if (clip) form.append('audio', clip, `turn.${extFor(type || clip.type || '')}`);

    let data = null;
    try {
      const res = await deps.post('/aria-live/turn', form, {
        signal: controller?.signal,
        timeout: 30000,
      });
      data = res?.data || null;
    } catch (err) {
      if (controller?.signal?.aborted || stopped) return;
      busy = false;
      inFlight = null;
      const status = err?.response?.status;
      if (status === 410) {
        safely(onError, { code: 'CONNECTION_LOST', message: 'call ended on the server' });
        return;
      }
      // Recoverable: the call carries on and the user can simply say it again. When it was
      // speech to text that failed, the call screen says she couldn't hear them.
      const hearingFailed = !!clip && err?.response?.data?.code === 'HEARING_FAILED';
      if (clip) heard(hearingFailed ? 'failed' : 'missed');
      safely(onError, {
        code: hearingFailed ? 'HEARING_FAILED' : 'TURN_FAILED',
        message: [status, err?.response?.data?.sttStatus, err?.message].filter(Boolean).join(' · '),
      });
      safely(onAriaText, null);
      state('listening');
      return;
    }
    if (controller?.signal?.aborted || stopped) return;
    inFlight = null;
    busy = false;

    const userText = String(data?.userText || '').trim();
    const ariaText = String(data?.ariaText || '').trim();
    if (userText) {
      const t = { role: 'candidate', text: userText };
      transcript.push(t);
      safely(onCaption, t);
      heard('heard');
    } else if (clip) {
      // Their clip came back with no words in it: say so, so they try again.
      heard('missed');
    }
    if (!ariaText) {
      state('listening');
      return;
    }
    const t = { role: 'interviewer', text: ariaText };
    transcript.push(t);
    safely(onAriaText, ariaText);
    safely(onCaption, t);
    if (data?.finish) pendingFinish = true;
    else if (data?.bullets) pendingBullets = true;
    if (data?.action && onAction) {
      let result;
      try {
        result = onAction(data.action);
      } catch {
        result = null;
      }
      actionPending = Promise.resolve(result).finally(() => {
        actionPending = null;
      });
    }

    if (data?.audio) await play(data.audio, data.audioType);
    else if (data?.voiceFailed) safely(onError, { code: 'VOICE_FAILED' });
    speaking = false;
    if (stopped) return;
    state('listening');
    finishIfDue();
  };

  // ── Hands-free listening ──
  const level = () => {
    if (!analyser || !levelData) return 0;
    analyser.getFloatTimeDomainData(levelData);
    let sum = 0;
    for (let i = 0; i < levelData.length; i += 1) sum += levelData[i] * levelData[i];
    return Math.sqrt(sum / levelData.length);
  };

  // Hands-free hears the caller through the audio context. A context the browser hasn't
  // started reads silence forever, so the call would never send a word. Say so once, and
  // wake it on the next tap.
  let listenBlockedSaid = false;
  const wakeOnTap = () => {
    if (stopped || !ctx || ctx.state !== 'suspended') return;
    try {
      ctx.resume?.();
    } catch {
      /* the next tap tries again */
    }
  };

  const vadTick = () => {
    if (stopped || talkMode !== 'hands-free' || holdMuted || userMuted || speaking || busy) {
      voiceSince = 0;
      return;
    }
    if (ctx && ctx.state === 'suspended') {
      if (!listenBlockedSaid) {
        listenBlockedSaid = true;
        safely(onError, { code: 'LISTEN_BLOCKED' });
      }
      return;
    }
    const now = deps.now();
    const voiced = level() > SPEECH_LEVEL;
    if (voiced) {
      lastVoiceAt = now;
      if (!recording) {
        if (!voiceSince) voiceSince = now;
        if (now - voiceSince >= SPEECH_START_MS) beginClip();
      }
    } else if (!recording) {
      voiceSince = 0;
    }
    if (recording) {
      if (now - lastVoiceAt >= SILENCE_MS || now - clipStartedAt >= MAX_CLIP_MS) {
        voiceSince = 0;
        endClip(true);
      }
    }
  };

  // ── Controls ──
  const pressTalk = () => {
    if (stopped || holdMuted || talkMode !== 'hold') return false;
    if (releaseTimer) {
      clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    interrupt();
    if (inFlight) {
      inFlight.abort();
      inFlight = null;
      busy = false;
    }
    pressing = true;
    beginClip();
    state('listening');
    return true;
  };

  const releaseTalk = () => {
    if (!pressing || releaseTimer) return;
    releaseTimer = setTimeout(() => {
      releaseTimer = null;
      pressing = false;
      endClip(true);
    }, RELEASE_TAIL_MS);
  };

  const setTalkMode = (mode) => {
    if (mode !== 'hold' && mode !== 'hands-free') return;
    if (recording) endClip(false);
    pressing = false;
    talkMode = mode;
    safely(onTalkMode, talkMode, { rejected: false });
  };

  const setHoldMuted = (muted) => {
    holdMuted = !!muted;
    if (holdMuted) {
      if (releaseTimer) {
        clearTimeout(releaseTimer);
        releaseTimer = null;
      }
      pressing = false;
      endClip(false);
    }
    applyMic();
  };

  const toggleMute = () => {
    userMuted = !userMuted;
    if (userMuted && recording) endClip(false);
    applyMic();
    return userMuted;
  };

  // A note for ARIA. With `respond`, she speaks now (reading the bullets aloud on hold);
  // otherwise it rides along with the user's next answer (a requirement they asked about,
  // time nearly up).
  const sendInstruction = (text, respond = false) => {
    if (!text || stopped) return;
    if (respond) turn({ notes: [text] });
    else pendingNotes.push(text);
  };

  const start = async () => {
    state('connecting');
    // The audio element and context the Call tap unlocked (lib/callAudio), if any.
    const primedAudio = deps.takePrimed?.() || null;
    try {
      localStream = await deps.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      safely(onError, { code: 'MIC_DENIED' });
      return;
    }
    if (stopped) return;
    micTrack = localStream.getAudioTracks?.()[0] || null;
    applyMic();

    try {
      const AC = deps.AudioContextCtor;
      if (primedAudio?.ctx || AC) {
        ctx = primedAudio?.ctx || new AC();
        // A context made outside a tap can start suspended (Safari, and Chrome on a page
        // that hasn't been tapped). Wait for it to wake before relying on it.
        // Not for long, though: a context the browser won't start yet leaves resume()
        // pending until the next tap, and the call must not wait on it.
        try {
          await Promise.race([
            Promise.resolve(ctx.resume?.()),
            new Promise((resolve) => setTimeout(resolve, RESUME_WAIT_MS)),
          ]);
        } catch {
          /* checked below */
        }
        const src = ctx.createMediaStreamSource(localStream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        levelData = new Float32Array(analyser.fftSize);
        src.connect(analyser);
      }
    } catch {
      analyser = null;
    }

    audioEl = primedAudio?.audio || deps.createAudio();
    // iPhone: play in the page, not full screen.
    try {
      audioEl.playsInline = true;
      audioEl.setAttribute?.('playsinline', '');
    } catch {
      /* not a real element (tests) */
    }
    try {
      // Her voice only goes through the audio context when the context is running. Once an
      // element is wired into a context, a suspended context silences it completely, which
      // is how a call could open with ARIA's words on screen and no sound (GENIUS, Dec 20
      // 2026). Played straight, the voice still works; only the circle's pulse is lost.
      //
      // On an iPhone or iPad it never does. Every browser there (Chrome too) is Safari
      // underneath, where sound through an audio context obeys the silent switch and a
      // plain audio element does not, so her voice there plays straight (GENIUS, Dec 20
      // 2026: "it works on web chrome but not on my chrome browser on mobile").
      if (ctx && !deps.isAppleMobile?.() && (ctx.state === undefined || ctx.state === 'running')) {
        // Her voice goes to the speaker AND to a stream the call screen's circle can read.
        const out = ctx.createMediaElementSource(audioEl);
        dest = ctx.createMediaStreamDestination();
        out.connect(ctx.destination);
        out.connect(dest);
      }
    } catch {
      dest = null;
    }

    const MR = deps.MediaRecorderCtor;
    if (!MR) {
      safely(onError, { code: 'HANDSHAKE_FAILED', message: 'recording not supported' });
      return;
    }
    const mimeType = pickMimeType(MR);
    recorder = new MR(localStream, mimeType ? { mimeType } : undefined);
    recorder.ondataavailable = (e) => {
      if (e?.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = onRecorded;

    vadTimer = setInterval(vadTick, VAD_TICK_MS);
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', wakeOnTap, { capture: true });
    }
    safely(onTalkMode, talkMode, { rejected: false });
    if (autoGreet) await turn({ greet: true });
    else state('listening');
  };

  const stop = () => {
    stopped = true;
    if (vadTimer) clearInterval(vadTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', wakeOnTap, { capture: true });
    }
    if (releaseTimer) clearTimeout(releaseTimer);
    if (inFlight) inFlight.abort();
    try {
      if (recording) recorder?.stop();
    } catch {
      /* noop */
    }
    recording = false;
    try {
      audioEl?.pause?.();
    } catch {
      /* noop */
    }
    if (audioUrl) deps.revokeObjectURL(audioUrl);
    try {
      localStream?.getTracks?.().forEach((t) => t.stop());
    } catch {
      /* noop */
    }
    try {
      ctx?.close?.();
    } catch {
      /* noop */
    }
    state('idle');
  };

  // The whole-CV call. setFocus: the entry the call is now about (null at the door).
  // markSaved: the part just worked on is saved, so the next turn starts the next part.
  const setFocus = (next) => {
    focus =
      next && (next.section === 'experience' || next.section === 'project') && next.sortId
        ? { section: next.section, sortId: next.sortId }
        : null;
  };
  const markSaved = () => {
    resetNext = true;
  };

  return {
    start,
    stop,
    setFocus,
    markSaved,
    pressTalk,
    releaseTalk,
    setTalkMode,
    getTalkMode: () => talkMode,
    setHoldMuted,
    interrupt,
    toggleMute,
    sendInstruction,
    isUserSpeaking: () => recording,
    getLocalStream: () => localStream,
    getRemoteStream: () => dest?.stream || null,
    getTranscript: () => transcript.slice(),
  };
}

export default createPipelineSession;
