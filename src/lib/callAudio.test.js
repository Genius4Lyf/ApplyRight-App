// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { primeCallAudio, takePrimedAudio } from './callAudio';

afterEach(() => {
  takePrimedAudio();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('unlocking ARIA’s voice on the Call tap', () => {
  it('plays a silent clip now and hands that element to the call once', () => {
    const play = vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue();
    primeCallAudio();
    expect(play).toHaveBeenCalledTimes(1);

    const primed = takePrimedAudio();
    expect(primed.audio).toBeInstanceOf(window.HTMLAudioElement);
    expect(takePrimedAudio()).toBeNull();
  });

  it('does not hand over audio unlocked long before the call', () => {
    vi.useFakeTimers();
    vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue();
    primeCallAudio();
    vi.advanceTimersByTime(61000);
    expect(takePrimedAudio()).toBeNull();
  });
});
