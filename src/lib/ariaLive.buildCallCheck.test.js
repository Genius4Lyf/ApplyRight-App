// @vitest-environment jsdom
//
// The New CV's Call option shows only when the server says the whole-CV call is on. A yes
// is kept for the page load; a no is asked again, so switching the engine on in Admin shows
// the option without a reload.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

import api from '../services/api';
import { isBuildCallAvailable, _resetBuildCallCheck } from './ariaLive';

beforeEach(() => {
  _resetBuildCallCheck();
  vi.clearAllMocks();
});

describe('isBuildCallAvailable', () => {
  it('asks again after a no, so an engine switched on later shows up', async () => {
    api.get.mockResolvedValueOnce({ data: { engine: 'realtime', buildCall: false } });
    expect(await isBuildCallAvailable()).toBe(false);

    api.get.mockResolvedValueOnce({ data: { engine: 'pipeline', buildCall: true } });
    expect(await isBuildCallAvailable()).toBe(true);
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('keeps a yes for the page load', async () => {
    api.get.mockResolvedValue({ data: { engine: 'pipeline', buildCall: true } });
    expect(await isBuildCallAvailable()).toBe(true);
    expect(await isBuildCallAvailable()).toBe(true);
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('reads a failure as off and asks again next time', async () => {
    api.get.mockRejectedValueOnce(new Error('offline'));
    expect(await isBuildCallAvailable()).toBe(false);
    api.get.mockResolvedValueOnce({ data: { buildCall: true } });
    expect(await isBuildCallAvailable()).toBe(true);
  });
});
