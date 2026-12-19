// @vitest-environment jsdom
//
// The server picks the engine for each call (admin switch, voice plan stage 2). A call the
// server opened on the ElevenLabs engine must run on it; anything else stays on realtime.
import { afterEach, describe, expect, it, vi } from 'vitest';

const made = vi.hoisted(() => ({ realtime: 0, pipeline: null }));
const fakeSession = () => ({ start: vi.fn().mockResolvedValue(undefined), stop: vi.fn() });

vi.mock('./realtime', () => ({
  isRealtimeSupported: () => true,
  createRealtimeSession: vi.fn(() => {
    made.realtime += 1;
    return fakeSession();
  }),
}));
vi.mock('./ariaPipeline', () => ({
  createPipelineSession: vi.fn((opts) => {
    made.pipeline = opts;
    return fakeSession();
  }),
}));
vi.mock('../services/api', () => ({ default: { post: vi.fn() } }));

import api from '../services/api';
import { createAriaCall } from './ariaLive';

afterEach(() => {
  made.realtime = 0;
  made.pipeline = null;
  vi.clearAllMocks();
});

describe('which engine runs the call', () => {
  it('runs on the ElevenLabs engine when the server says so', async () => {
    api.post.mockResolvedValue({
      data: { engine: 'pipeline', reservationId: 'r9', reservedSec: 300 },
    });
    const call = createAriaCall({ draftId: 'd', section: 'experience', preferTalkMode: 'hold' });
    await call.start();
    expect(made.pipeline).toEqual(expect.objectContaining({ reservationId: 'r9' }));
    expect(made.pipeline.preferTalkMode).toBe('hold');
    expect(made.realtime).toBe(0);
    expect(call.getEngine()).toBe('pipeline');
  });

  it('stays on realtime otherwise, as before', async () => {
    api.post.mockResolvedValue({
      data: { clientSecret: 'ek', model: 'm', reservationId: 'r1', reservedSec: 300 },
    });
    const call = createAriaCall({ draftId: 'd', section: 'experience' });
    await call.start();
    expect(made.realtime).toBe(1);
    expect(made.pipeline).toBeNull();
    expect(call.getEngine()).toBe('realtime');
  });
});
