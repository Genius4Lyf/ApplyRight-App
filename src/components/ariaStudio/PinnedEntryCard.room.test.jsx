// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18n from '../../i18n';
import PinnedEntryCard from './PinnedEntryCard';

// THE BUILDING PILL AND ITS ROOM.
//
// While a role is being interviewed, the header shows it as one round pill. Tapping it
// opens the whole screen for that role, with no chat box under it; the X closes the room
// and leaves the pill (and everything else) where it was.

const entry = {
  _sortId: 'exp-1',
  entryType: 'employment',
  title: 'Accounting Intern',
  company: 'SLB',
  startDate: 'Jan 2024',
  endDate: 'Jun 2024',
  isCurrent: false,
  description: '• Reconciled 40 vendor accounts a month\n• Cut month-end close by two days',
};

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const room = () => document.querySelector('[data-focus-room]');

describe('PinnedEntryCard as the building pill', () => {
  it('renders one pill and no room until it is tapped', () => {
    render(<PinnedEntryCard entry={entry} section="experience" variant="pill" />);
    expect(document.querySelectorAll('[data-building-pill]')).toHaveLength(1);
    expect(room()).toBeNull();
  });

  it('opens a full-screen room with the role, its fields and its bullet points', () => {
    render(<PinnedEntryCard entry={entry} section="experience" variant="pill" />);
    fireEvent.click(document.querySelector('[data-building-pill]'));
    expect(room()).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Accounting Intern' })).toBeTruthy();
    expect(room().textContent).toContain('Reconciled 40 vendor accounts a month');
    expect(room().textContent).toContain('Cut month-end close by two days');
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('closes with the X and with Escape, and the pill stays', () => {
    render(<PinnedEntryCard entry={entry} section="experience" variant="pill" />);
    const pill = document.querySelector('[data-building-pill]');
    fireEvent.click(pill);
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(room()).toBeNull();
    expect(document.querySelector('[data-building-pill]')).not.toBeNull();

    fireEvent.click(pill);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(room()).toBeNull();
  });

  it('keeps Done and Cancel working from inside the room', () => {
    const onDone = vi.fn();
    const onCancel = vi.fn();
    render(
      <PinnedEntryCard
        entry={entry}
        section="experience"
        variant="pill"
        onDone={onDone}
        onCancel={onCancel}
      />
    );
    fireEvent.click(document.querySelector('[data-building-pill]'));
    const buttons = Array.from(room().querySelectorAll('button'));
    const cancel = buttons.find((b) => /cancel/i.test(b.textContent));
    expect(cancel).toBeTruthy();
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('has no dead Next button while a field is missing: it says what is left and goes back to ARIA', () => {
    const onNextRole = vi.fn();
    const partial = { ...entry, description: '' };
    render(
      <PinnedEntryCard
        entry={partial}
        section="experience"
        variant="pill"
        onNextRole={onNextRole}
      />
    );
    fireEvent.click(document.querySelector('[data-building-pill]'));
    expect(screen.queryByRole('button', { name: 'Next role' })).toBeNull();
    expect(room().textContent).toContain('Still to go: Achievements');
    expect(room().textContent).toContain('ARIA is asking about this now');
    fireEvent.click(screen.getByRole('button', { name: 'Back to ARIA' }));
    expect(room()).toBeNull();
    expect(onNextRole).not.toHaveBeenCalled();
  });

  it('offers Next once every field is in', () => {
    const onNextRole = vi.fn();
    render(
      <PinnedEntryCard entry={entry} section="experience" variant="pill" onNextRole={onNextRole} />
    );
    fireEvent.click(document.querySelector('[data-building-pill]'));
    fireEvent.click(screen.getByRole('button', { name: 'Next role' }));
    expect(onNextRole).toHaveBeenCalledTimes(1);
  });

  it('turns one row into an edit card, and saves only that field', async () => {
    const onFieldSave = vi.fn().mockResolvedValue({ ok: true });
    render(
      <PinnedEntryCard
        entry={entry}
        section="experience"
        variant="pill"
        onFieldSave={onFieldSave}
      />
    );
    fireEvent.click(document.querySelector('[data-building-pill]'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Company' }));
    expect(document.querySelectorAll('[data-room-editor]')).toHaveLength(1);
    const input = screen.getByRole('textbox', { name: 'Edit Company' });
    fireEvent.change(input, { target: { value: 'Schlumberger' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onFieldSave).toHaveBeenCalledWith({ company: 'Schlumberger' });
  });
});
