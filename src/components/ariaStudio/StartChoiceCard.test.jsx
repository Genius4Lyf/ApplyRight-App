// @vitest-environment jsdom
//
// The New CV's first card: call or chat. What matters is that each state offers the right
// way forward, and that nobody without call time is sent straight into a call.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import i18n from '../../i18n';
import StartChoiceCard from './StartChoiceCard';

afterEach(cleanup);

const t = (key, opts) => i18n.t(key, opts);

describe('StartChoiceCard', () => {
  it('starts a call or a chat from the two halves', () => {
    const onCall = vi.fn();
    const onChat = vi.fn();
    render(<StartChoiceCard state="ready" callMinutes={34} onCall={onCall} onChat={onChat} />);

    expect(screen.getByText(t('ariaStudio.startChoice.recommended'))).toBeTruthy();
    expect(screen.getByText(t('ariaStudio.startChoice.callMinutes', { n: 34 }))).toBeTruthy();

    fireEvent.click(screen.getByLabelText(t('ariaStudio.startChoice.callAria')));
    fireEvent.click(screen.getByLabelText(t('ariaStudio.startChoice.chatAria')));
    expect(onCall).toHaveBeenCalledTimes(1);
    expect(onChat).toHaveBeenCalledTimes(1);
  });

  it('with no call time, Call goes to buying call time, not into a call', () => {
    const onCall = vi.fn();
    const onGetCallTime = vi.fn();
    const onChat = vi.fn();
    render(
      <StartChoiceCard
        state="noTime"
        credits={45}
        onCall={onCall}
        onChat={onChat}
        onGetCallTime={onGetCallTime}
      />
    );

    expect(screen.getByText(t('ariaStudio.startChoice.noCallTime'))).toBeTruthy();
    fireEvent.click(screen.getByLabelText(t('ariaStudio.startChoice.callAria')));
    expect(onGetCallTime).toHaveBeenCalledTimes(1);
    expect(onCall).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText(t('ariaStudio.startChoice.continueOnChatWith', { n: 45 })));
    expect(onChat).toHaveBeenCalledTimes(1);
  });

  it('after buying call time, offers Start call', () => {
    const onCall = vi.fn();
    render(<StartChoiceCard state="paid" onCall={onCall} onChat={vi.fn()} />);

    expect(screen.getByText(t('ariaStudio.startChoice.youreSet'))).toBeTruthy();
    fireEvent.click(screen.getByText(t('ariaStudio.startChoice.startCall')));
    expect(onCall).toHaveBeenCalledTimes(1);
  });
});
