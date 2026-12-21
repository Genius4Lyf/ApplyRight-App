// @vitest-environment jsdom
//
// The New CV's Call or Chat card comes AFTER "How do you want to start?": tapping Start
// fresh brings it up (GENIUS, Dec 20 2026). With calls off, Start fresh starts the typed
// build as it always did.
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';

import i18n from '../../i18n';
import { AriaStudioProvider } from '../../context/AriaStudioContext';
import StudioChat from './StudioChat';
import CVService from '../../services/cv.service';

vi.mock('../../services/cv.service', () => ({
  default: {
    getDraftById: vi.fn(),
    saveDraft: vi.fn().mockResolvedValue({ _id: 'd1' }),
    studioRecompute: vi.fn().mockResolvedValue({ studioScan: null }),
    studioBuildStart: vi.fn(),
    getJobKeywords: vi.fn(),
    studioBriefPreview: vi.fn(),
    coachChat: vi.fn(),
  },
}));
vi.mock('sonner', () => {
  const toast = vi.fn();
  toast.error = vi.fn();
  toast.success = vi.fn();
  toast.info = vi.fn();
  return { toast };
});
const engine = vi.hoisted(() => ({ on: true, hang: false }));
vi.mock('../../lib/ariaLive', async (orig) => ({
  ...(await orig()),
  isAriaLiveSupported: () => true,
  isBuildCallAvailable: vi.fn(() =>
    engine.hang ? new Promise(() => {}) : Promise.resolve(engine.on)
  ),
}));

const t = (k) => i18n.t(k);

const openNewCv = async () => {
  render(
    <AriaStudioProvider>
      <StudioChat />
    </AriaStudioProvider>
  );
  fireEvent.click(await screen.findByText(t('ariaStudio.modeChooser.buildTitle')));
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  engine.on = true;
  engine.hang = false;
  window.HTMLElement.prototype.scrollTo = () => {};
});
afterEach(cleanup);

describe('Create a new CV', () => {
  // GENIUS, Dec 21 2026: "Here's how it'll run" with no card under it until a refresh.
  it('shows the first card even while the call check has not answered', async () => {
    engine.hang = true;
    await openNewCv();
    expect(await screen.findByText(t('ariaStudio.buildRoadmap.title'))).toBeTruthy();
    expect(screen.getByText(t('ariaStudio.buildRoadmap.startBuilding'))).toBeTruthy();
  });

  it('asks how to start first, then Call or Chat after Start fresh', async () => {
    await openNewCv();

    const fresh = await screen.findByText(t('ariaStudio.buildRoadmap.startBuilding'));
    expect(screen.getByText(t('ariaStudio.buildRoadmap.title'))).toBeTruthy();
    expect(screen.queryByText(t('ariaStudio.startChoice.call'))).toBeNull();

    fireEvent.click(fresh);

    expect(await screen.findByText(t('ariaStudio.startChoice.call'))).toBeTruthy();
    expect(screen.getByText(t('ariaStudio.startChoice.chat'))).toBeTruthy();
    // The first card makes way for it (after its exit animation).
    await waitFor(() => expect(screen.queryByText(t('ariaStudio.buildRoadmap.title'))).toBeNull());
  });

  it('starts the typed build when they pick Chat', async () => {
    await openNewCv();
    fireEvent.click(await screen.findByText(t('ariaStudio.buildRoadmap.startBuilding')));
    expect(CVService.studioBuildStart).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByText(t('ariaStudio.startChoice.chat')));

    await waitFor(() => expect(CVService.studioBuildStart).toHaveBeenCalled());
  });

  it('goes straight into the typed build after Start fresh when calls are off', async () => {
    engine.on = false;
    await openNewCv();

    fireEvent.click(await screen.findByText(t('ariaStudio.buildRoadmap.startBuilding')));

    // Start fresh creates the draft straight away, with no Call or Chat card in between.
    await waitFor(() => expect(CVService.studioBuildStart).toHaveBeenCalled());
    expect(screen.queryByText(t('ariaStudio.startChoice.call'))).toBeNull();
  });
});
