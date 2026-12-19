// @vitest-environment jsdom
//
// PUSH TO TALK on today's realtime engine (voice plan stage 1, Dec 2026).
//
// The session is always minted hands-free. Push to talk is asked for over the data channel,
// and only counts once the server confirms it: answering by button while the server is still
// detecting turns would make ARIA answer every sentence twice. These tests pin that, the
// commit-on-release rule, and the hold mute.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/platform', () => ({ getPlatform: () => 'web' }));

import { createRealtimeSession } from './realtime';

let dc;
let track;

class FakePC {
  constructor() {
    this.connectionState = 'new';
  }
  addTrack() {}
  createDataChannel() {
    dc = { readyState: 'open', send: vi.fn(), close: vi.fn(), onopen: null, onmessage: null };
    return dc;
  }
  async createOffer() {
    return { sdp: 'offer' };
  }
  async setLocalDescription() {}
  async setRemoteDescription() {}
  getSenders() {
    return [];
  }
  close() {}
}

const sent = () => dc.send.mock.calls.map(([raw]) => JSON.parse(raw));
const sentTypes = () => sent().map((e) => e.type);
const serverSays = (msg) => dc.onmessage({ data: JSON.stringify(msg) });

const open = async (opts = {}) => {
  const session = createRealtimeSession({
    clientSecret: 'ek',
    model: 'm',
    onState: vi.fn(),
    onError: vi.fn(),
    ...opts,
  });
  await session.start();
  dc.onopen();
  return session;
};

beforeEach(() => {
  vi.useFakeTimers();
  track = { enabled: true, stop: vi.fn() };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  Object.defineProperty(globalThis.navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
  globalThis.RTCPeerConnection = FakePC;
  globalThis.fetch = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 200, text: async () => 'answer' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('asking for push to talk', () => {
  it('turns server turn detection off and waits for the server to confirm', async () => {
    const onTalkMode = vi.fn();
    const s = await open({ preferTalkMode: 'hold', onTalkMode });

    const update = sent().find((e) => e.type === 'session.update');
    expect(update.session.audio.input.turn_detection).toBeNull();
    expect(s.getTalkMode()).toBe('hands-free');
    expect(onTalkMode).not.toHaveBeenCalled();

    serverSays({
      type: 'session.updated',
      session: { audio: { input: { turn_detection: null } } },
    });
    expect(s.getTalkMode()).toBe('hold');
    expect(onTalkMode).toHaveBeenCalledWith('hold', { rejected: false });
  });

  it('stays hands-free when the switch is refused, without failing the call', async () => {
    const onTalkMode = vi.fn();
    const onError = vi.fn();
    const s = await open({ preferTalkMode: 'hold', onTalkMode, onError });

    serverSays({ type: 'error', error: { event_id: 'ar_mode', message: 'unknown parameter' } });
    expect(s.getTalkMode()).toBe('hands-free');
    expect(onTalkMode).toHaveBeenCalledWith('hands-free', { rejected: true });
    expect(onError).not.toHaveBeenCalled();
  });

  it('treats no answer as a refusal', async () => {
    const onTalkMode = vi.fn();
    await open({ preferTalkMode: 'hold', onTalkMode });
    vi.advanceTimersByTime(4100);
    expect(onTalkMode).toHaveBeenCalledWith('hands-free', { rejected: true });
  });

  it('does not ask when the user prefers hands-free', async () => {
    await open();
    expect(sentTypes()).not.toContain('session.update');
  });
});

describe('holding the button', () => {
  const holdMode = async (opts) => {
    const s = await open({ preferTalkMode: 'hold', ...opts });
    serverSays({
      type: 'session.updated',
      session: { audio: { input: { turn_detection: null } } },
    });
    dc.send.mockClear();
    return s;
  };

  it('opens the mic only while held, then commits the turn and asks for a reply', async () => {
    const s = await holdMode();
    expect(track.enabled).toBe(false);

    expect(s.pressTalk()).toBe(true);
    expect(track.enabled).toBe(true);
    expect(sentTypes()).toContain('input_audio_buffer.clear');

    vi.advanceTimersByTime(1200);
    s.releaseTalk();
    // The tail: the last word still has to reach the server.
    expect(track.enabled).toBe(true);
    vi.advanceTimersByTime(300);
    expect(track.enabled).toBe(false);
    const types = sentTypes();
    expect(types.indexOf('input_audio_buffer.commit')).toBeGreaterThan(-1);
    expect(types.indexOf('response.create')).toBeGreaterThan(
      types.indexOf('input_audio_buffer.commit')
    );
  });

  it('a quick tap is thrown away, not answered', async () => {
    const s = await holdMode();
    s.pressTalk();
    vi.advanceTimersByTime(100);
    s.releaseTalk();
    vi.advanceTimersByTime(300);
    expect(sentTypes()).not.toContain('input_audio_buffer.commit');
    expect(sentTypes()).not.toContain('response.create');
  });

  it('pressing while ARIA talks stops her', async () => {
    const s = await holdMode();
    serverSays({ type: 'output_audio_buffer.started' });
    s.pressTalk();
    expect(sentTypes()).toEqual(
      expect.arrayContaining(['response.cancel', 'output_audio_buffer.clear'])
    );
  });

  it('does nothing in hands-free mode', async () => {
    const s = await open();
    expect(s.pressTalk()).toBe(false);
  });

  it('the hold mute keeps the mic shut even while the button is held', async () => {
    const s = await holdMode();
    s.pressTalk();
    s.setHoldMuted(true);
    expect(track.enabled).toBe(false);
    expect(s.pressTalk()).toBe(false);
  });
});

describe('ARIA finishing and her words', () => {
  it('answers finish_interview without asking for another reply', async () => {
    const onFinish = vi.fn();
    await open({ onFinish });
    dc.send.mockClear();
    serverSays({
      type: 'response.function_call_arguments.done',
      name: 'finish_interview',
      call_id: 'c1',
      arguments: '{}',
    });
    const out = sent().find((e) => e.type === 'conversation.item.create');
    expect(out.item).toEqual({
      type: 'function_call_output',
      call_id: 'c1',
      output: '{"ok":true}',
    });
    expect(sentTypes()).not.toContain('response.create');
  });

  it('streams her line as she says it', async () => {
    const onAriaText = vi.fn();
    await open({ onAriaText });
    serverSays({
      type: 'response.output_audio_transcript.delta',
      response_id: 'r1',
      delta: 'What did ',
    });
    serverSays({
      type: 'response.output_audio_transcript.delta',
      response_id: 'r1',
      delta: 'you do?',
    });
    expect(onAriaText).toHaveBeenLastCalledWith('What did you do?');
    serverSays({
      type: 'response.output_audio_transcript.delta',
      response_id: 'r2',
      delta: 'And then?',
    });
    expect(onAriaText).toHaveBeenLastCalledWith('And then?');
  });
});
