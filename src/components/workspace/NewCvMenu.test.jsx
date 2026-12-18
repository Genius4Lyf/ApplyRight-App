// @vitest-environment jsdom
//
// "New CV" is one action now: build it with Aria. The step-by-step CV builder was taken
// out of this control on 2026-12-18, so what these tests hold is that it stays retired —
// no menu, no second path — and that "Check a job" appears only where a surface asks.
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';

import '../../i18n';
import NewCvMenu from './NewCvMenu';

afterEach(() => cleanup());

describe('NewCvMenu', () => {
  it('builds with Aria in one tap, with no menu in between', () => {
    const onBuildWithAria = vi.fn();
    render(<NewCvMenu onBuildWithAria={onBuildWithAria} />);

    fireEvent.click(screen.getByRole('button', { name: /start a new cv/i }));
    expect(onBuildWithAria).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
  });

  it('offers no way into the old CV builder, and no upload path', () => {
    render(<NewCvMenu onBuildWithAria={vi.fn()} onInterview={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /start a new cv/i }));

    expect(screen.queryByText(/cv builder/i)).toBeNull();
    expect(screen.queryByText(/step-by-step/i)).toBeNull();
    expect(screen.queryByText(/upload/i)).toBeNull();
  });

  it('shows Check a job only where the surface passes a handler for it', () => {
    const onInterview = vi.fn();
    const { rerender } = render(<NewCvMenu onBuildWithAria={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /check my cv against a job/i })).toBeNull();

    rerender(<NewCvMenu onBuildWithAria={vi.fn()} onInterview={onInterview} />);
    fireEvent.click(screen.getByRole('button', { name: /check my cv against a job/i }));
    expect(onInterview).toHaveBeenCalled();
  });
});
