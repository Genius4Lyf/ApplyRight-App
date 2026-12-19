// @vitest-environment jsdom
//
// THE FULL-SCREEN CALL AND THE HOLD SHEET (voice plan stage 1, Dec 2026).
//
// The call opens full screen and shows only ARIA's words. Push to talk is asked for by
// default. When ARIA finishes, the call goes on hold: the transcript is wrapped as before,
// and the bullets appear in a sheet over the call with ARIA's picks ticked, which she can
// read aloud on the held line.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from '../../i18n';
import { AriaStudioProvider } from '../../context/AriaStudioContext';
import CVService from '../../services/cv.service';
import UserService from '../../services/user.service';
import BillingService from '../../services/billing.service';
import { clearCachedEntitlement } from '../../lib/entitlementCache';
import SectionCoach from './SectionCoach';

const call = vi.hoisted(() => ({ opts: null, controller: null }));

vi.mock('../../lib/ariaLive', () => ({
  END_REASONS: {
    ARIA_FINISHED: 'aria_finished',
    USER_ENDED: 'user_ended',
    TIME_UP: 'time_up',
    DROPPED: 'dropped',
    HOLD_CLOSED: 'hold_closed',
  },
  isAriaLiveSupported: () => true,
  createAriaCall: vi.fn((opts) => {
    call.opts = opts;
    call.controller = {
      start: vi.fn().mockResolvedValue({ reservedSec: 120, mode: 'paid' }),
      stop: vi.fn(),
      secondsLeft: () => 100,
      getRemoteStream: () => null,
      getLocalStream: () => null,
      getTranscript: () => [],
      isClosed: () => false,
      activeSeconds: () => 42,
      isHolding: vi.fn(() => true),
      endHold: vi.fn(),
      speak: vi.fn(() => true),
      interrupt: vi.fn(),
      pressTalk: vi.fn(() => true),
      releaseTalk: vi.fn(),
      setTalkMode: vi.fn(),
      toggleMute: vi.fn(() => true),
    };
    return call.controller;
  }),
}));

// The orb draws on a canvas every animation frame; jsdom has no 2D context. Not what these
// tests are about.
vi.mock('./AriaLiveOrb', () => ({ default: () => null }));

vi.mock('../../services/cv.service', () => ({
  default: {
    coachChat: vi.fn(),
    saveDraft: vi.fn().mockResolvedValue({ _id: 'd1' }),
    getDraftById: vi.fn(),
    generateBullets: vi.fn(),
    // The name the coach actually calls. Absent from this mock until the bullet-generation
    // failure paths got tests — so it was undefined, and nothing noticed.
    coachGenerateBullets: vi.fn(),
    studioRecompute: vi.fn(),
  },
}));

vi.mock('../../services/billing.service', () => ({
  default: { getEntitlement: vi.fn() },
}));

vi.mock('../../services/user.service', () => ({
  default: {
    getProfile: vi.fn(),
    updateSettings: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('sonner', () => {
  const toast = vi.fn();
  toast.error = vi.fn();
  toast.success = vi.fn();
  toast.info = vi.fn();
  return { toast };
});

const t = (key, opts) => i18n.t(key, opts);
const entry = {
  section: 'experience',
  sortId: 'role-1',
  title: 'Sales Assistant',
  company: 'Shoprite',
};
const pin = { who: 'pinrole', sortId: 'role-1', section: 'experience' };

beforeEach(() => {
  call.opts = null;
  call.controller = null;
  CVService.coachChat.mockResolvedValue({
    reply: 'ok',
    readyToDraft: true,
    description: 'I ran the till and trained two new starters.',
    huntOffers: [],
  });
  // Default: minutes have been BOUGHT — there is no free taste on Aria calls.
  BillingService.getEntitlement.mockResolvedValue({ ariaCall: { secondsRemaining: 600 } });
  // The balance cache is MODULE-level — it is shared across every surface on a page, which is
  // the whole point of it. That also means it survives between tests, so a test that primed it
  // would decide the next one's balance. Cleared here, and each test that cares primes it.
  clearCachedEntitlement();
  // Default: the user has NOT turned the tips off. Read from the stored user, not fetched —
  // the profile request used to sit between the tap and the brief.
  localStorage.setItem('user', JSON.stringify({ token: 'tok', settings: {} }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const mount = ({ messages = [pin, { who: 'calltips' }], onPush = vi.fn() } = {}) => {
  render(
    <AriaStudioProvider>
      <SectionCoach
        draftId="d1"
        entry={entry}
        messages={messages}
        onPush={onPush}
        onApply={vi.fn()}
        onDone={vi.fn()}
        careerStage="experienced"
      />
    </AriaStudioProvider>
  );
  return { onPush };
};

const pressCall = async () => {
  fireEvent.click(screen.getByText(t('ariaStudio.ariaLive.talkInstead')));
  await waitFor(() => expect(call.controller?.start).toHaveBeenCalled());
};

// Something was actually said — a user turn and a reply.
const talk = () =>
  act(() => {
    call.opts.onTurn({ who: 'aria', text: 'Tell me what you did day to day.' });
    call.opts.onTurn({ who: 'user', text: 'I ran the till and trained two new starters.' });
  });

// "Write my bullets from this call" no longer writes anything on its own — it asks whether to
// write them now or let Aria check the call over first. Most existing tests want the former.

describe('the full-screen call (stage 1)', () => {
  it('opens full screen and shows only what ARIA says', async () => {
    mount();
    await pressCall();
    act(() => call.opts.onAriaText('What did a normal day look like?'));
    const dialog = await screen.findByRole('dialog', {
      name: t('ariaStudio.ariaLive.screen.title'),
    });
    expect(dialog.textContent).toContain('What did a normal day look like?');
    talk();
    expect(dialog.textContent).not.toContain('I ran the till');
  });

  it('asks for push to talk by default, and hold to talk drives the call', async () => {
    mount();
    await pressCall();
    expect(call.opts.preferTalkMode).toBe('hold');
    act(() => call.opts.onTalkMode('hold'));
    const btn = await screen.findByRole('button', {
      name: t('ariaStudio.ariaLive.screen.holdToTalk'),
    });
    act(() => {
      fireEvent.pointerDown(btn, { pointerId: 1 });
    });
    expect(call.controller.pressTalk).toHaveBeenCalled();
    act(() => {
      fireEvent.pointerUp(btn, { pointerId: 1 });
    });
    expect(call.controller.releaseTalk).toHaveBeenCalled();
  });
});

describe('on hold when ARIA finishes', () => {
  const bullets = [
    'Ran the till on busy weekend shifts.',
    'Trained two new starters on the till.',
    'Restocked the drinks aisle each morning.',
  ];

  beforeEach(() => {
    CVService.coachGenerateBullets.mockResolvedValue({
      bullets,
      bulletDetails: [
        { text: bullets[0], evidence: [{ id: 'e1' }], requirements: [] },
        {
          text: bullets[1],
          evidence: [{ id: 'e2' }],
          requirements: [{ id: 'r1', name: 'Training' }],
        },
        { text: bullets[2], evidence: [{ id: 'e3' }, { id: 'e4' }], requirements: [] },
      ],
      wasFree: false,
      remainingCredits: 40,
    });
  });

  it('wraps the call, then shows the bullets with ARIA’s picks ticked', async () => {
    mount();
    await pressCall();
    talk();
    act(() => call.opts.onHold({ durationSec: 42 }));

    expect(await screen.findByText(t('ariaStudio.ariaLive.screen.onHold'))).toBeTruthy();
    await waitFor(() => expect(CVService.coachChat).toHaveBeenCalledTimes(1));
    expect(CVService.coachChat).toHaveBeenCalledWith(expect.objectContaining({ buildTurns: 10 }));

    fireEvent.click(await screen.findByText(/^Write 6 bullets/));
    await waitFor(() => expect(CVService.coachGenerateBullets).toHaveBeenCalled());

    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes.map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true', 'true']);
    expect(screen.getAllByText(t('ariaStudio.ariaLive.hold.ariasPick'))).toHaveLength(2);
    expect(screen.getByText(t('ariaStudio.ariaLive.hold.save_other', { count: 2 }))).toBeTruthy();
    // The call stays open while the sheet is up.
    expect(call.controller.stop).not.toHaveBeenCalled();
  });

  it('has ARIA read her picks on the held line', async () => {
    mount();
    await pressCall();
    talk();
    act(() => call.opts.onHold({ durationSec: 42 }));
    fireEvent.click(await screen.findByText(/^Write 6 bullets/));
    fireEvent.click(await screen.findByText(t('ariaStudio.ariaLive.hold.listenPicks')));
    expect(call.controller.speak).toHaveBeenCalledWith(expect.stringContaining(bullets[1]));
    expect(call.controller.speak).toHaveBeenCalledWith(expect.not.stringContaining(bullets[0]));
  });

  it('closes the line when there was nothing to write from', async () => {
    mount();
    await pressCall();
    act(() => call.opts.onHold({ durationSec: 5 }));
    await waitFor(() => expect(call.controller.endHold).toHaveBeenCalled());
    expect(CVService.coachChat).not.toHaveBeenCalled();
  });
});
