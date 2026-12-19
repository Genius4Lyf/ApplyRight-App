// @vitest-environment jsdom
//
// ON HOLD (voice plan stage 1, Dec 2026): when ARIA finishes, the call stays open with the mic
// off and the minute meter stopped, so the bullets can be read aloud. Only talking time is
// settled, and the hold always closes before the server's own settle timer would charge the
// whole reservation.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const realtime = vi.hoisted(() => ({ opts: null, session: null }));

vi.mock('./realtime', () => ({
  createRealtimeSession: vi.fn((opts) => {
    realtime.opts = opts;
    realtime.session = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn(),
      setHoldMuted: vi.fn(),
      sendInstruction: vi.fn(),
      interrupt: vi.fn(),
    };
    return realtime.session;
  }),
}));

vi.mock('../services/api', () => ({ default: { post: vi.fn() } }));

import api from '../services/api';
import { createAriaCall, END_REASONS } from './ariaLive';

const SESSION = {
  data: { clientSecret: 'ek_1', model: 'm', reservationId: 'r1', reservedSec: 300 },
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-19T05:00:00Z'));
  api.post.mockResolvedValue(SESSION);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const startHeld = async () => {
  const onHold = vi.fn();
  const onEnded = vi.fn();
  const call = createAriaCall({
    draftId: 'd1',
    section: 'experience',
    holdOnFinish: true,
    onHold,
    onEnded,
  });
  await call.start();
  return { call, onHold, onEnded };
};

describe('ARIA finishing puts the call on hold', () => {
  it('mutes the mic, stops the meter and keeps the line open', async () => {
    const { call, onHold, onEnded } = await startHeld();
    vi.advanceTimersByTime(90_000);
    realtime.opts.onFinish();

    expect(onHold).toHaveBeenCalledWith({ durationSec: 90 });
    expect(realtime.session.setHoldMuted).toHaveBeenCalledWith(true);
    expect(onEnded).not.toHaveBeenCalled();
    expect(call.isHolding()).toBe(true);

    const left = call.secondsLeft();
    vi.advanceTimersByTime(60_000);
    expect(call.secondsLeft()).toBe(left);
  });

  it('settles only the talking time when the hold is closed', async () => {
    const { call, onEnded } = await startHeld();
    vi.advanceTimersByTime(90_000);
    realtime.opts.onFinish();
    vi.advanceTimersByTime(120_000);
    call.endHold();

    expect(onEnded).toHaveBeenCalledWith({ reason: END_REASONS.HOLD_CLOSED, durationSec: 90 });
    expect(api.post).toHaveBeenCalledWith('/aria-live/end', {
      reservationId: 'r1',
      durationSec: 90,
    });
  });

  it('closes itself before the server would charge the whole reservation', async () => {
    const { onEnded } = await startHeld();
    vi.advanceTimersByTime(100_000);
    realtime.opts.onFinish();
    // reserved 300 + server grace 60 - margin 20 = 340s of wall time in all.
    vi.advanceTimersByTime(239_000);
    expect(onEnded).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(onEnded).toHaveBeenCalledWith({ reason: END_REASONS.HOLD_CLOSED, durationSec: 100 });
  });

  it('does not run out the clock while on hold', async () => {
    const { onEnded } = await startHeld();
    vi.advanceTimersByTime(250_000);
    realtime.opts.onFinish();
    vi.advanceTimersByTime(60_000);
    expect(onEnded).not.toHaveBeenCalledWith(
      expect.objectContaining({ reason: END_REASONS.TIME_UP })
    );
  });

  it('lets ARIA speak only while on hold', async () => {
    const { call } = await startHeld();
    expect(call.speak('read these')).toBe(false);
    realtime.opts.onFinish();
    expect(call.speak('read these')).toBe(true);
    expect(realtime.session.sendInstruction).toHaveBeenCalledWith('read these', true);
  });

  it('ends the call as before when hold is not asked for', async () => {
    const onEnded = vi.fn();
    const call = createAriaCall({ draftId: 'd1', section: 'experience', onEnded });
    await call.start();
    realtime.opts.onFinish();
    expect(onEnded).toHaveBeenCalledWith(
      expect.objectContaining({ reason: END_REASONS.ARIA_FINISHED })
    );
  });
});
