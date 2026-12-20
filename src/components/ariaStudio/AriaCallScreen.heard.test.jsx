// @vitest-environment jsdom
//
// The call screen says whether ARIA heard the caller's answer (GENIUS, Dec 20 2026: "I
// don't think my response is going through"). Only a cue, never their words.
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import '../../i18n';
import AriaCallScreen from './AriaCallScreen';

afterEach(cleanup);

const show = (props) =>
  render(<AriaCallScreen state="listening" talkMode="hold" ariaLine="Tell me more." {...props} />);

describe('the call screen: did ARIA hear you', () => {
  it('says the answer is on its way while ARIA works on it', () => {
    show({ state: 'thinking', heard: 'sending' });
    expect(screen.getByText('Sending your answer to ARIA…')).toBeTruthy();
  });

  it('says she heard them', () => {
    show({ state: 'speaking', heard: 'heard' });
    expect(screen.getByText('ARIA heard you')).toBeTruthy();
  });

  it('says she missed it, and asks them to try again', () => {
    show({ heard: 'missed' });
    expect(screen.getByText("ARIA didn't catch that. Try again.")).toBeTruthy();
  });

  it('says she could not hear when her hearing failed', () => {
    show({ heard: 'failed' });
    expect(screen.getByText("ARIA couldn't hear you just then. Try again.")).toBeTruthy();
  });

  it('asks them to keep holding after a quick tap', () => {
    show({ heard: 'short' });
    expect(screen.getByText('Keep holding the button while you talk.')).toBeTruthy();
  });

  it('shows Listening while they hold, whatever came before', () => {
    show({ heard: 'missed', pressing: true });
    expect(screen.getByText('Listening')).toBeTruthy();
    expect(screen.queryByText("ARIA didn't catch that. Try again.")).toBeNull();
  });

  it('falls back to the hold hint with no cue', () => {
    show({});
    expect(screen.getByText('Hold the button to answer')).toBeTruthy();
  });
});
