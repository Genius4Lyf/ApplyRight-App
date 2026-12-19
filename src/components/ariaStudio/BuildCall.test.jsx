// @vitest-environment jsdom
//
// ONE CALL THAT BUILDS THE CV (voice mode, stage 3, Dec 2026).
//
// Pinned: the call opens at the door; an entry ARIA confirmed is created through the app
// and becomes the call's focus; the call screen never shows the person's words; the hold
// writes bullets from that entry's part of the call only; saving files them, takes the call
// off hold and starts the next part fresh; skills and the summary are handed to the chat.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from '../../i18n';
import { AriaStudioProvider } from '../../context/AriaStudioContext';
import CVService from '../../services/cv.service';
import BuildCall from './BuildCall';

const call = vi.hoisted(() => ({ opts: null, controller: null }));

vi.mock('../../lib/ariaLive', () => ({
  END_REASONS: { DROPPED: 'dropped', USER_ENDED: 'user_ended', HOLD_CLOSED: 'hold_closed' },
  createAriaCall: vi.fn((opts) => {
    call.opts = opts;
    call.controller = {
      start: vi.fn().mockResolvedValue({ reservedSec: 600, mode: 'paid' }),
      stop: vi.fn(() => opts.onEnded({ reason: 'user_ended' })),
      secondsLeft: () => 500,
      activeSeconds: () => 90,
      getRemoteStream: () => null,
      isHolding: vi.fn(() => true),
      speak: vi.fn(() => true),
      interrupt: vi.fn(),
      resume: vi.fn(() => true),
      prompt: vi.fn(() => true),
      setFocus: vi.fn(),
      markSaved: vi.fn(),
      pressTalk: vi.fn(() => true),
      releaseTalk: vi.fn(),
      setTalkMode: vi.fn(),
      toggleMute: vi.fn(() => true),
    };
    return call.controller;
  }),
}));

vi.mock('../../services/cv.service', () => ({
  default: {
    coachChat: vi.fn(),
    coachGenerateBullets: vi.fn(),
    saveDraft: vi.fn().mockResolvedValue({ _id: 'd1' }),
    getDraftById: vi.fn(),
    studioRecompute: vi.fn(),
  },
}));

vi.mock('sonner', () => {
  const toast = vi.fn();
  toast.error = vi.fn();
  toast.success = vi.fn();
  return { toast };
});

const t = (key, opts) => i18n.t(key, opts);

let props;
beforeEach(() => {
  call.opts = null;
  call.controller = null;
  localStorage.setItem('user', JSON.stringify({ token: 'tok', settings: {} }));
  props = {
    draftId: 'd1',
    careerStage: 'grad',
    onStartEntry: vi.fn().mockResolvedValue('e1'),
    onAddCertification: vi.fn().mockResolvedValue(),
    onApplyBullets: vi.fn().mockResolvedValue({ ok: true }),
    onPush: vi.fn(),
    onGetMinutes: vi.fn(),
    onClose: vi.fn(),
  };
  CVService.coachChat.mockResolvedValue({
    readyToDraft: true,
    description: 'Taught maths to three JSS2 classes.',
  });
  CVService.coachGenerateBullets.mockResolvedValue({
    bullets: ['Taught maths to three JSS2 classes.', 'Set weekly tests.', 'Ran the health club.'],
    bulletDetails: [],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const mount = async () => {
  render(
    <AriaStudioProvider>
      <BuildCall {...props} />
    </AriaStudioProvider>
  );
  await waitFor(() => expect(call.controller?.start).toHaveBeenCalled());
};

const openEntry = async () => {
  await act(async () => {
    await call.opts.onAction({
      type: 'start_entry',
      section: 'experience',
      fields: { title: 'Corps member', company: 'GSS Ikeja', startDate: '2023' },
    });
  });
};

describe('the whole-CV call', () => {
  it('opens as a CV-wide call at the door', async () => {
    await mount();
    expect(call.opts.section).toBe('cv');
    expect(screen.getByRole('dialog').textContent).toContain(
      t('ariaStudio.ariaLive.buildCall.label')
    );
  });

  it('creates a confirmed entry and moves the call onto it', async () => {
    await mount();
    await openEntry();
    expect(props.onStartEntry).toHaveBeenCalledWith('experience', {
      title: 'Corps member',
      company: 'GSS Ikeja',
      startDate: '2023',
    });
    expect(call.controller.setFocus).toHaveBeenCalledWith({
      section: 'experience',
      sortId: 'e1',
      title: 'Corps member',
    });
    expect(screen.getByRole('dialog').textContent).toContain('Corps member');
  });

  it('finishes education in one go and starts the next part fresh', async () => {
    await mount();
    await act(async () => {
      await call.opts.onAction({
        type: 'start_entry',
        section: 'education',
        fields: { degree: 'BSc Physics', school: 'UNILAG', graduationDate: '2022' },
      });
    });
    expect(props.onStartEntry).toHaveBeenCalledWith('education', expect.any(Object));
    expect(call.controller.setFocus).not.toHaveBeenCalled();
    expect(call.controller.markSaved).toHaveBeenCalled();
  });

  it("never shows the person's own words on the call screen", async () => {
    await mount();
    act(() => {
      call.opts.onAriaText('Hi Tolu, where shall we start?');
      call.opts.onTurn({ who: 'user', text: 'Let us do my NYSC.' });
    });
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Hi Tolu, where shall we start?');
    expect(dialog.textContent).not.toContain('Let us do my NYSC.');
    expect(props.onPush).toHaveBeenCalledWith({
      who: 'user',
      text: 'Let us do my NYSC.',
      spoken: true,
    });
  });

  it("writes bullets from the entry's part of the call only, then carries on", async () => {
    await mount();
    act(() => call.opts.onTurn({ who: 'user', text: 'Before the entry existed.' }));
    await openEntry();
    act(() => {
      call.opts.onTurn({ who: 'aria', text: 'What did you do there?' });
      call.opts.onTurn({ who: 'user', text: 'I taught maths to three classes.' });
      call.opts.onTurn({ who: 'aria', text: 'Writing them now.' });
    });
    await act(async () => {
      call.opts.onHold({ durationSec: 90 });
    });
    await waitFor(() => expect(CVService.coachChat).toHaveBeenCalled());
    const sent = CVService.coachChat.mock.calls[0][0];
    expect(sent.focus).toEqual({ section: 'experience', sortId: 'e1' });
    expect(sent.messages).toEqual([
      { who: 'aria', text: 'What did you do there?' },
      { who: 'user', text: 'I taught maths to three classes.' },
    ]);

    fireEvent.click(
      await screen.findByText(t('ariaStudio.ariaLive.hold.write', { n: 6, cr: 6 }), {
        exact: false,
      })
    );
    await screen.findByText('Set weekly tests.');
    fireEvent.click(screen.getByRole('button', { name: /Save 2 and continue/ }));

    await waitFor(() => expect(props.onApplyBullets).toHaveBeenCalled());
    expect(props.onApplyBullets).toHaveBeenCalledWith('experience', 'e1', [
      'Taught maths to three JSS2 classes.',
      'Set weekly tests.',
    ]);
    await waitFor(() => expect(call.controller.resume).toHaveBeenCalled());
    expect(call.controller.markSaved).toHaveBeenCalled();
    expect(call.controller.setFocus).toHaveBeenLastCalledWith(null);
    expect(call.controller.prompt.mock.calls[0][0]).toContain('saved 2 bullet points');
  });

  it('hands skills to the chat when ARIA says so', async () => {
    await mount();
    await act(async () => {
      await call.opts.onAction({ type: 'open_section', section: 'skills' });
    });
    act(() => call.opts.onEnded({ reason: 'aria_finished' }));
    expect(props.onClose).toHaveBeenCalledWith({ reason: 'aria_finished', opened: 'skills' });
  });

  it('saves a certification and starts the next part fresh', async () => {
    await mount();
    await act(async () => {
      await call.opts.onAction({
        type: 'add_certification',
        fields: { name: 'CCNA', issuer: 'Cisco', date: '' },
      });
    });
    expect(props.onAddCertification).toHaveBeenCalledWith({
      name: 'CCNA',
      issuer: 'Cisco',
      date: '',
    });
    expect(call.controller.markSaved).toHaveBeenCalled();
  });
});
