// @vitest-environment jsdom
//
// The phone's bottom nav: Chat / Edit / Health as pages, Studio as a way out.
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StudioBottomNav from './StudioBottomNav';
import i18n from '../../i18n';

const t = (key) => i18n.t(key);

afterEach(cleanup);

describe('the Studio bottom nav', () => {
  it('marks the page that is showing and switches pages on tap', () => {
    const onSelect = vi.fn();
    render(<StudioBottomNav tab="chat" onSelect={onSelect} />);

    const chat = screen.getByRole('button', { name: t('ariaStudio.bottomNav.chat') });
    expect(chat.getAttribute('aria-current')).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: t('ariaStudio.bottomNav.edit') }));
    expect(onSelect).toHaveBeenCalledWith('preview');
    fireEvent.click(screen.getByRole('button', { name: t('ariaStudio.bottomNav.health') }));
    expect(onSelect).toHaveBeenCalledWith('insights');
  });

  it('offers the CV Studio only when there is somewhere to go', () => {
    const { rerender } = render(<StudioBottomNav tab="chat" onSelect={vi.fn()} />);
    expect(screen.queryByRole('button', { name: t('ariaStudio.bottomNav.studioAria') })).toBeNull();

    const onOpenStudio = vi.fn();
    rerender(<StudioBottomNav tab="chat" onSelect={vi.fn()} onOpenStudio={onOpenStudio} />);
    fireEvent.click(screen.getByRole('button', { name: t('ariaStudio.bottomNav.studioAria') }));
    expect(onOpenStudio).toHaveBeenCalled();
  });

  it('shows the editor-ready dot on Edit', () => {
    const { container } = render(<StudioBottomNav tab="chat" onSelect={vi.fn()} editorReady />);
    expect(container.querySelector('.bg-emerald-500')).toBeTruthy();
  });
});
