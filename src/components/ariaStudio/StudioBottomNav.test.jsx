// @vitest-environment jsdom
//
// The phone's bottom nav: Chat / Edit / Studio, each a page of the same screen.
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
    fireEvent.click(screen.getByRole('button', { name: t('ariaStudio.bottomNav.studio') }));
    expect(onSelect).toHaveBeenCalledWith('studio');
  });

  it('shows before there is a CV, with Edit and Studio greyed out', () => {
    // GENIUS noticed the bar missing on first entry. It now shows straight away; the two
    // pages that need a CV wait until there is one.
    const onSelect = vi.fn();
    render(<StudioBottomNav tab="chat" onSelect={onSelect} canSwitch={false} />);
    const edit = screen.getByRole('button', { name: t('ariaStudio.bottomNav.edit') });
    const studio = screen.getByRole('button', { name: t('ariaStudio.bottomNav.studio') });
    expect(edit.disabled).toBe(true);
    expect(studio.disabled).toBe(true);
    expect(screen.getByRole('button', { name: t('ariaStudio.bottomNav.chat') }).disabled).toBe(
      false
    );
    fireEvent.click(edit);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('has no Health tab: CV health stays in the header', () => {
    render(<StudioBottomNav tab="studio" onSelect={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(
      screen
        .getByRole('button', { name: t('ariaStudio.bottomNav.studio') })
        .getAttribute('aria-current')
    ).toBe('page');
  });

  it('shows the editor-ready dot on Edit', () => {
    const { container } = render(<StudioBottomNav tab="chat" onSelect={vi.fn()} editorReady />);
    expect(container.querySelector('.bg-emerald-500')).toBeTruthy();
  });
});

describe('the Jobs tab in the bottom nav', () => {
  it('comes last, and opens even before there is a CV', () => {
    const onSelect = vi.fn();
    render(<StudioBottomNav tab="chat" onSelect={onSelect} canSwitch={false} />);
    const buttons = screen.getAllByRole('button');
    const jobs = screen.getByRole('button', { name: t('ariaStudio.bottomNav.jobs') });
    expect(buttons[buttons.length - 1]).toBe(jobs);
    expect(jobs.disabled).toBe(false);
    fireEvent.click(jobs);
    expect(onSelect).toHaveBeenCalledWith('jobs');
  });
});
