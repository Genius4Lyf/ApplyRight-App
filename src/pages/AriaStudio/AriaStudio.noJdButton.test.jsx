// @vitest-environment jsdom
//
// The header keeps ONE way to the job posting: the job pill with the white briefcase
// (TargetJobStrip). The JD button beside Edit is gone (GENIUS, Dec 21 2026: "Let's
// remove the JD with the color close to edit, we are only going to use the one with
// white icon").
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const loadSession = vi.fn();
const newSession = vi.fn();
const openApplication = vi.fn();
const setPanelView = vi.fn();

// The bound document, mutated between renders to stand in for loadSession landing.
// Read lazily inside the mock factories, never at hoist time.
let studio = { cvData: null, draftId: null };

let routerState = null;

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useLocation: () => ({ pathname: '/aria-studio', state: routerState }) };
});

vi.mock('../../context/AriaStudioContext', () => ({
  AriaStudioProvider: ({ children }) => <>{children}</>,
  useAriaStudio: () => ({
    cvData: studio.cvData,
    draftId: studio.draftId,
    applicationId: null,
    loadSession,
    openApplication,
    newSession,
    flushChats: vi.fn(),
    sessionNonce: 0,
    renameCv: vi.fn(),
    updateCvData: vi.fn(),
  }),
}));

vi.mock('../../hooks/useStudioLayout', () => ({
  useStudioLayout: () => ({
    isMobile: false,
    railInline: true,
    panelInline: false,
    railOpen: true,
    setRailOpen: vi.fn(),
    panelView: 'target',
    // Stable across renders, exactly as the real hook's useCallback setter is — the
    // effect under test names it in its dep array.
    setPanelView,
    closePreview: vi.fn(),
    railOverlay: false,
    setRailOverlay: vi.fn(),
    panelOverlay: false,
    setPanelOverlay: vi.fn(),
    panelUsesSheet: false,
  }),
  studioMainAttrs: () => ({}),
}));

vi.mock('../../hooks/useAriaModel', () => ({
  useAriaModel: () => ({ modelId: null, selectModel: vi.fn() }),
}));
vi.mock('../../hooks/useJobCoverage', () => ({
  useJobCoverage: () => ({ coverage: { covered: 1, total: 3 }, keywords: ['Excel'], ready: true }),
}));
vi.mock('../../hooks/useBodyScrollLock', () => ({ default: () => {} }));

vi.mock('../../services/cv.service', () => ({
  default: { studioSessions: vi.fn().mockResolvedValue({ sessions: [] }) },
}));

// The desk's furniture. None of it participates in choosing a session, and mounting the
// real chat would drag in the whole Studio. Each factory is written out in full because
// vi.mock is hoisted above every declaration in the file — a shared `stub` helper is not
// in scope by the time these run.
vi.mock('../../components/ariaStudio/StudioChat', () => ({
  default: () => <div data-testid="chat" />,
}));
vi.mock('../../components/ariaStudio/StudioArtifactPanel', () => ({
  default: () => <div data-testid="artifact" />,
}));
vi.mock('../../components/ariaStudio/JobTargetPanel', () => ({
  default: () => <div data-testid="job-target" />,
}));
vi.mock('../../components/ariaStudio/StudioLivePreview', () => ({
  default: () => <div data-testid="preview" />,
}));
vi.mock('../../components/ariaStudio/SessionRail', () => ({
  default: () => <div data-testid="rail" />,
}));
vi.mock('../../components/ariaStudio/DeleteSessionModal', () => ({
  default: () => <div data-testid="delete-modal" />,
}));
vi.mock('../../components/ariaStudio/StudioWelcomeGuide', () => ({
  default: () => <div data-testid="welcome" />,
}));
vi.mock('../../components/ariaStudio/EditModeUnlockedGuide', () => ({
  default: () => <div data-testid="edit-guide" />,
}));
vi.mock('../../components/ariaStudio/TargetJobStrip', () => ({
  default: () => <div data-testid="target-strip" />,
}));
vi.mock('../../components/ariaStudio/StudioOverlay', () => ({
  default: ({ children, open }) => (open ? <div>{children}</div> : null),
}));
vi.mock('../../components/ModelPicker', () => ({
  default: () => <div data-testid="model-picker" />,
}));

import '../../i18n';
import i18n from '../../i18n';
import AriaStudio from './AriaStudio';
import { screen } from '@testing-library/react';

beforeEach(() => {
  vi.clearAllMocks();
  routerState = null;
  studio = {
    cvData: { _id: 'd1', personalInfo: { fullName: 'Ada' }, targetJob: { title: 'Analyst' } },
    draftId: 'd1',
  };
  window.localStorage.setItem('ariaStudio:welcome-guide-seen:v1', '1');
});
afterEach(() => cleanup());

describe('Aria Studio header: one way to the job posting', () => {
  it('has no JD button, and keeps the job pill', async () => {
    render(
      <MemoryRouter>
        <AriaStudio />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('target-strip')).toBeTruthy());
    expect(
      screen.queryByRole('button', { name: i18n.t('ariaStudio.jobTarget.pillAria') })
    ).toBeNull();
    expect(screen.queryByText(i18n.t('ariaStudio.jobTarget.pillLabel'))).toBeNull();
  });
});
