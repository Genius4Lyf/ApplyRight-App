// @vitest-environment jsdom
//
// ARIA's cheaper voice engine, browser half (voice plan stage 2, Dec 2026).
//
// Every browser API it touches is a fake here: the mic, the recorder, the audio graph, the
// speaker and the server. What is pinned: ARIA opens the call; push to talk sends one clip
// per press; a quick tap sends nothing; hands-free ends an answer on a pause; her goodbye
// plays before the call is reported finished; a lost call on the server ends the call.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPipelineSession } from './ariaPipeline';

let clock = 0;
let level = 0;
let recorders = [];
let audio;
let post;

class FakeRecorder {
  static isTypeSupported(t) {
    return t === 'audio/webm;codecs=opus';
  }
  constructor(stream, opts) {
    this.mimeType = opts?.mimeType || 'audio/webm';
    this.state = 'inactive';
    recorders.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

class FakeCtx {
  constructor() {
    this.destination = {};
  }
  resume() {}
  close() {}
  createMediaStreamSource() {
    return { connect() {} };
  }
  createAnalyser() {
    return {
      fftSize: 1024,
      getFloatTimeDomainData(arr) {
        arr.fill(level);
      },
    };
  }
  createMediaElementSource() {
    return { connect() {} };
  }
  createMediaStreamDestination() {
    return { stream: { id: 'aria-voice' } };
  }
}

const reply = (data) => Promise.resolve({ data });

const make = (opts = {}) => {
  const callbacks = {
    onState: vi.fn(),
    onError: vi.fn(),
    onCaption: vi.fn(),
    onAriaText: vi.fn(),
    onFinish: vi.fn(),
    onTalkMode: vi.fn(),
  };
  const session = createPipelineSession(
    { reservationId: 'r1', ...callbacks, ...opts },
    {
      getUserMedia: vi.fn().mockResolvedValue({
        getAudioTracks: () => [{ enabled: true, stop() {} }],
        getTracks: () => [{ stop() {} }],
      }),
      AudioContextCtor: FakeCtx,
      MediaRecorderCtor: FakeRecorder,
      createAudio: () => audio,
      post,
      createObjectURL: () => 'blob:x',
      revokeObjectURL: () => {},
      now: () => clock,
    }
  );
  return { session, ...callbacks };
};

const sentForm = (i) => post.mock.calls[i][1];

// start() waits for ARIA's greeting to finish playing, which only happens as fake time moves.
const boot = async (session) => {
  const p = session.start();
  await vi.advanceTimersByTimeAsync(30);
  await p;
};

beforeEach(() => {
  vi.useFakeTimers();
  clock = 0;
  level = 0;
  recorders = [];
  audio = {
    play: vi.fn(() => {
      // The clip "plays" and ends on the next tick.
      setTimeout(() => audio.onended?.(), 10);
      return Promise.resolve();
    }),
    pause: vi.fn(),
  };
  post = vi.fn(() => reply({ userText: '', ariaText: 'Hi, I am ARIA.', audio: 'AAAA' }));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('opening the call', () => {
  it('ARIA greets first, and her words reach the caption', async () => {
    const { session, onAriaText, onTalkMode } = make({ preferTalkMode: 'hold' });
    await boot(session);
    expect(sentForm(0).get('greet')).toBe('true');
    expect(onAriaText).toHaveBeenCalledWith('Hi, I am ARIA.');
    expect(onTalkMode).toHaveBeenCalledWith('hold', { rejected: false });
    expect(session.getRemoteStream()).toEqual({ id: 'aria-voice' });
  });
});

describe('push to talk', () => {
  const ready = async () => {
    const m = make({ preferTalkMode: 'hold' });
    await boot(m.session);
    post.mockClear();
    post.mockImplementation(() =>
      reply({ userText: 'I ran the till.', ariaText: 'What else?', audio: 'AAAA' })
    );
    return m;
  };

  it('sends one clip per press and shows only what comes back', async () => {
    const { session, onCaption } = await ready();
    expect(session.pressTalk()).toBe(true);
    clock += 1500;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(300);
    expect(post).toHaveBeenCalledTimes(1);
    expect(sentForm(0).get('audio')).toBeInstanceOf(Blob);
    expect(onCaption).toHaveBeenCalledWith({ role: 'candidate', text: 'I ran the till.' });
    expect(onCaption).toHaveBeenCalledWith({ role: 'interviewer', text: 'What else?' });
  });

  it('sends nothing for a quick tap', async () => {
    const { session } = await ready();
    session.pressTalk();
    clock += 100;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(300);
    expect(post).not.toHaveBeenCalled();
  });

  it('pressing while ARIA talks stops her voice', async () => {
    const { session } = await ready();
    audio.play.mockImplementation(() => Promise.resolve()); // a long line, still playing
    session.sendInstruction('Read these aloud', true);
    await vi.advanceTimersByTimeAsync(5);
    session.pressTalk();
    expect(audio.pause).toHaveBeenCalled();
  });

  it('the hold mute throws away a clip being recorded', async () => {
    const { session } = await ready();
    session.pressTalk();
    clock += 2000;
    session.setHoldMuted(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(post).not.toHaveBeenCalled();
    expect(session.pressTalk()).toBe(false);
  });
});

describe('hands-free', () => {
  it('ends an answer on a pause and sends it', async () => {
    const { session } = make({ preferTalkMode: 'hands-free' });
    await boot(session);
    post.mockClear();
    post.mockImplementation(() => reply({ userText: 'Yes.', ariaText: 'Good.', audio: null }));

    level = 0.2; // talking
    for (let i = 0; i < 30; i += 1) {
      clock += 50;
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(recorders[0].state).toBe('recording');
    level = 0; // quiet
    for (let i = 0; i < 40; i += 1) {
      clock += 50;
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('ending', () => {
  it('reports the finish only after her goodbye has played', async () => {
    const { session, onFinish } = make({ preferTalkMode: 'hold' });
    await boot(session);
    post.mockImplementation(() =>
      reply({ userText: "That's all.", ariaText: 'Thanks, bye!', finish: true, audio: 'AAAA' })
    );
    session.pressTalk();
    clock += 1000;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(225);
    expect(onFinish).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('a call the server no longer knows is a lost connection', async () => {
    post.mockImplementationOnce(() => Promise.reject({ response: { status: 410 } }));
    const { session, onError } = make();
    await boot(session);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'CONNECTION_LOST' }));
  });

  it('a failed turn is recoverable', async () => {
    post.mockImplementationOnce(() => Promise.reject({ response: { status: 502 } }));
    const { session, onError, onState } = make();
    await boot(session);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'TURN_FAILED' }));
    expect(onState).toHaveBeenLastCalledWith('listening');
  });
});

// Voice mode stage 3: the whole-CV call. The app tells the server which entry is open and
// when the last part was saved; the server hands back entries to create and says when an
// entry's bullets are due.
describe('the whole-CV call', () => {
  const ready = async (opts = {}) => {
    const m = make({ preferTalkMode: 'hold', ...opts });
    await boot(m.session);
    post.mockClear();
    return m;
  };
  const answer = async (session) => {
    session.pressTalk();
    clock += 1500;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(300);
  };

  it('hands the app a confirmed entry, and waits for it before the next turn', async () => {
    let finishEntry;
    const onAction = vi.fn(
      () =>
        new Promise((resolve) => {
          finishEntry = resolve;
        })
    );
    const { session } = await ready({ onAction });
    const action = { type: 'start_entry', section: 'experience', fields: { title: 'Teacher' } };
    post.mockImplementationOnce(() =>
      reply({ userText: 'Yes', ariaText: 'Saved. What did you do there?', audio: null, action })
    );
    await answer(session);
    expect(onAction).toHaveBeenCalledWith(action);

    // The app opens the entry, then tells the session about it.
    post.mockImplementation(() => reply({ userText: 'I taught', ariaText: 'Go on.', audio: null }));
    session.pressTalk();
    clock += 1500;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(300);
    expect(post).toHaveBeenCalledTimes(1); // the second turn is waiting
    session.setFocus({ section: 'experience', sortId: 'e1' });
    finishEntry('e1');
    await vi.advanceTimersByTimeAsync(10);
    expect(post).toHaveBeenCalledTimes(2);
    expect(JSON.parse(sentForm(1).get('focus'))).toEqual({ section: 'experience', sortId: 'e1' });
  });

  it('says when the bullets are due, after her line has played', async () => {
    const onBullets = vi.fn();
    const { session } = await ready({ onBullets });
    audio.play.mockImplementation(() => {
      setTimeout(() => audio.onended?.(), 500);
      return Promise.resolve();
    });
    post.mockImplementationOnce(() =>
      reply({ userText: "That's all", ariaText: 'Writing them now.', audio: 'AAAA', bullets: true })
    );
    session.pressTalk();
    clock += 1500;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(400);
    expect(onBullets).not.toHaveBeenCalled(); // still speaking
    await vi.advanceTimersByTimeAsync(400);
    expect(onBullets).toHaveBeenCalledTimes(1);
  });

  it('starts the next part fresh once, after something is saved', async () => {
    const { session } = await ready();
    post.mockImplementation(() => reply({ userText: 'ok', ariaText: 'Next?', audio: null }));
    session.markSaved();
    await answer(session);
    await answer(session);
    expect(sentForm(0).get('reset')).toBe('true');
    expect(sentForm(1).get('reset')).toBeNull();
    expect(sentForm(0).get('focus')).toBeNull();
  });
});

// A call that opened with ARIA's words on screen and no sound (GENIUS, Dec 20 2026).
describe('ARIA is never silently silent', () => {
  it('plays her voice straight when the audio context stays suspended', async () => {
    const routed = vi.fn(() => ({ connect() {} }));
    class SuspendedCtx extends FakeCtx {
      constructor() {
        super();
        this.state = 'suspended';
      }
      createMediaElementSource(...args) {
        return routed(...args);
      }
    }
    const callbacks = { onError: vi.fn(), onAriaText: vi.fn() };
    const session = createPipelineSession(
      { reservationId: 'r1', preferTalkMode: 'hold', ...callbacks },
      {
        getUserMedia: vi.fn().mockResolvedValue({
          getAudioTracks: () => [{ enabled: true, stop() {} }],
          getTracks: () => [{ stop() {} }],
        }),
        AudioContextCtor: SuspendedCtx,
        MediaRecorderCtor: FakeRecorder,
        createAudio: () => audio,
        post,
        createObjectURL: () => 'blob:x',
        revokeObjectURL: () => {},
        now: () => clock,
      }
    );
    await boot(session);
    // Wired into a suspended context, the element would make no sound at all.
    expect(routed).not.toHaveBeenCalled();
    expect(audio.play).toHaveBeenCalled();
  });

  it('says so when her words come back without her voice', async () => {
    post = vi.fn(() =>
      reply({ userText: '', ariaText: 'Hi, I am ARIA.', audio: null, voiceFailed: true })
    );
    const { session, onError, onAriaText } = make({ preferTalkMode: 'hold' });
    await boot(session);
    expect(onAriaText).toHaveBeenCalledWith('Hi, I am ARIA.');
    expect(onError).toHaveBeenCalledWith({ code: 'VOICE_FAILED' });
  });

  it('says so when the browser blocks her voice, and plays her on the next tap', async () => {
    const refusal = Object.assign(new Error('play() needs a gesture'), { name: 'NotAllowedError' });
    let calls = 0;
    audio.play = vi.fn(() => {
      calls += 1;
      if (calls === 1) return Promise.reject(refusal);
      setTimeout(() => audio.onended?.(), 10);
      return Promise.resolve();
    });
    const { session, onError } = make({ preferTalkMode: 'hold' });
    const p = session.start();
    await vi.advanceTimersByTimeAsync(30);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'AUDIO_BLOCKED' }));

    document.dispatchEvent(new Event('pointerdown'));
    await vi.advanceTimersByTimeAsync(30);
    await p;
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it('reports any other playback failure as itself, not as the browser blocking her', async () => {
    const decode = Object.assign(new Error('no supported source'), { name: 'NotSupportedError' });
    audio.play = vi.fn(() => Promise.reject(decode));
    const { session, onError } = make({ preferTalkMode: 'hold' });
    await boot(session);
    expect(onError).toHaveBeenCalledWith({
      code: 'VOICE_PLAYBACK_FAILED',
      message: 'NotSupportedError: no supported source',
    });
    expect(onError).not.toHaveBeenCalledWith(expect.objectContaining({ code: 'AUDIO_BLOCKED' }));
  });

  it('plays her through the audio the Call tap unlocked', async () => {
    const unlocked = {
      play: vi.fn(() => {
        setTimeout(() => unlocked.onended?.(), 10);
        return Promise.resolve();
      }),
      pause: vi.fn(),
    };
    const session = createPipelineSession(
      { reservationId: 'r1', preferTalkMode: 'hold' },
      {
        getUserMedia: vi.fn().mockResolvedValue({
          getAudioTracks: () => [{ enabled: true, stop() {} }],
          getTracks: () => [{ stop() {} }],
        }),
        AudioContextCtor: FakeCtx,
        MediaRecorderCtor: FakeRecorder,
        createAudio: () => audio,
        takePrimed: () => ({ audio: unlocked, ctx: new FakeCtx() }),
        post,
        createObjectURL: () => 'blob:x',
        revokeObjectURL: () => {},
        now: () => clock,
      }
    );
    await boot(session);
    expect(unlocked.play).toHaveBeenCalled();
    expect(audio.play).not.toHaveBeenCalled();
  });
});

describe('a browser that will not start its audio yet', () => {
  it('opens the call anyway instead of waiting on the audio context', async () => {
    class StuckCtx extends FakeCtx {
      constructor() {
        super();
        this.state = 'suspended';
      }
      resume() {
        return new Promise(() => {}); // pending until a tap that never comes
      }
    }
    const onAriaText = vi.fn();
    const session = createPipelineSession(
      { reservationId: 'r1', preferTalkMode: 'hold', onAriaText },
      {
        getUserMedia: vi.fn().mockResolvedValue({
          getAudioTracks: () => [{ enabled: true, stop() {} }],
          getTracks: () => [{ stop() {} }],
        }),
        AudioContextCtor: StuckCtx,
        MediaRecorderCtor: FakeRecorder,
        createAudio: () => audio,
        post,
        createObjectURL: () => 'blob:x',
        revokeObjectURL: () => {},
        now: () => clock,
      }
    );
    const p = session.start();
    await vi.advanceTimersByTimeAsync(500);
    await p;
    expect(onAriaText).toHaveBeenCalledWith('Hi, I am ARIA.');
    expect(audio.play).toHaveBeenCalled();
  });
});

describe('on an iPhone or iPad', () => {
  it('plays her voice straight, never through the audio context', async () => {
    const routed = vi.fn(() => ({ connect() {} }));
    class RunningCtx extends FakeCtx {
      constructor() {
        super();
        this.state = 'running';
      }
      createMediaElementSource(...args) {
        return routed(...args);
      }
    }
    const session = createPipelineSession(
      { reservationId: 'r1', preferTalkMode: 'hold' },
      {
        getUserMedia: vi.fn().mockResolvedValue({
          getAudioTracks: () => [{ enabled: true, stop() {} }],
          getTracks: () => [{ stop() {} }],
        }),
        AudioContextCtor: RunningCtx,
        MediaRecorderCtor: FakeRecorder,
        createAudio: () => audio,
        isAppleMobile: () => true,
        post,
        createObjectURL: () => 'blob:x',
        revokeObjectURL: () => {},
        now: () => clock,
      }
    );
    await boot(session);
    expect(routed).not.toHaveBeenCalled();
    expect(audio.play).toHaveBeenCalled();
    expect(audio.playsInline).toBe(true);
  });
});

// GENIUS, Dec 20 2026: "I'm talking back on the browser to aria but I don't think my
// response is going through". The call now says whether she heard each answer.
describe('whether ARIA heard the caller', () => {
  const ready = async (talk = 'hold') => {
    const onHeard = vi.fn();
    const m = make({ preferTalkMode: talk, onHeard });
    await boot(m.session);
    post.mockClear();
    return { ...m, onHeard };
  };
  const answer = async (session) => {
    session.pressTalk();
    clock += 1500;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(300);
  };

  it('says the answer is on its way, then that she heard it', async () => {
    const { session, onHeard } = await ready();
    post.mockImplementation(() => reply({ userText: 'I ran the till.', ariaText: 'Ok.' }));
    await answer(session);
    expect(onHeard.mock.calls.map((c) => c[0])).toEqual(['sending', 'heard']);
  });

  it('says she missed it when the answer comes back with no words', async () => {
    const { session, onHeard } = await ready();
    post.mockImplementation(() => reply({ userText: '', ariaText: '', heard: false }));
    await answer(session);
    expect(onHeard).toHaveBeenLastCalledWith('missed');
  });

  it('says she could not hear when speech to text fails on the server', async () => {
    const { session, onHeard, onError } = await ready();
    post.mockImplementation(() =>
      Promise.reject({
        response: { status: 502, data: { code: 'HEARING_FAILED', sttStatus: 401 } },
        message: 'Request failed',
      })
    );
    await answer(session);
    expect(onHeard).toHaveBeenLastCalledWith('failed');
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'HEARING_FAILED', message: '502 · 401 · Request failed' })
    );
  });

  it('asks them to keep holding after a press too short to send', async () => {
    const { session, onHeard } = await ready();
    session.pressTalk();
    clock += 100;
    session.releaseTalk();
    await vi.advanceTimersByTimeAsync(300);
    expect(post).not.toHaveBeenCalled();
    expect(onHeard).toHaveBeenCalledWith('short');
  });

  it('hands-free says once when the browser has not started listening, and wakes on a tap', async () => {
    let ctxMade;
    class AsleepCtx extends FakeCtx {
      constructor() {
        super();
        this.state = 'suspended';
        ctxMade = this;
      }
      resume() {
        return new Promise(() => {});
      }
    }
    const onError = vi.fn();
    const session = createPipelineSession(
      { reservationId: 'r1', preferTalkMode: 'hands-free', onError },
      {
        getUserMedia: vi.fn().mockResolvedValue({
          getAudioTracks: () => [{ enabled: true, stop() {} }],
          getTracks: () => [{ stop() {} }],
        }),
        AudioContextCtor: AsleepCtx,
        MediaRecorderCtor: FakeRecorder,
        createAudio: () => audio,
        post,
        createObjectURL: () => 'blob:x',
        revokeObjectURL: () => {},
        now: () => clock,
      }
    );
    const p = session.start();
    await vi.advanceTimersByTimeAsync(500);
    await p;
    await vi.advanceTimersByTimeAsync(300);
    const blocked = onError.mock.calls.filter((c) => c[0]?.code === 'LISTEN_BLOCKED');
    expect(blocked).toHaveLength(1);

    const resume = vi.spyOn(ctxMade, 'resume').mockImplementation(() => {
      ctxMade.state = 'running';
      return Promise.resolve();
    });
    document.dispatchEvent(new Event('pointerdown'));
    expect(resume).toHaveBeenCalled();
    session.stop();
  });
});
