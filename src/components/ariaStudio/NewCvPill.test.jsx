// @vitest-environment jsdom
//
// The New CV pill: progress at a glance, a tap to CV health, and a round bubble while a
// role's pill sits beside it in the slot.
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

import i18n from '../../i18n';
import NewCvPill from './NewCvPill';

afterEach(cleanup);

const t = (key, opts) => i18n.t(key, opts);

// The page's arrangement: it holds the slot node and something else portals into it.
const Host = ({ building, onOpen }) => {
  const [slot, setSlot] = useState(null);
  return (
    <>
      <NewCvPill show done={2} total={6} onOpen={onOpen} slotRef={setSlot} />
      {building && slot && createPortal(<span>Maintenance Intern</span>, slot)}
    </>
  );
};

describe('NewCvPill', () => {
  it('reads CV health with the CV name on a CV that is not being built', () => {
    const onOpen = vi.fn();
    render(
      <NewCvPill show mode="health" name="Data Analyst CV" done={6} total={6} onOpen={onOpen} />
    );

    expect(screen.getByText(t('ariaStudio.newCvPill.healthTitle'))).toBeTruthy();
    expect(screen.getByText('Data Analyst CV')).toBeTruthy();
    expect(screen.queryByText(t('ariaStudio.newCvPill.title'))).toBeNull();
    fireEvent.click(
      screen.getByLabelText(t('ariaStudio.newCvPill.healthAria', { done: 6, total: 6 }))
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows progress and opens CV health', () => {
    const onOpen = vi.fn();
    render(<Host building={false} onOpen={onOpen} />);

    expect(screen.getByText(t('ariaStudio.newCvPill.title'))).toBeTruthy();
    expect(
      screen.getByText(t('ariaStudio.newCvPill.progress', { done: 2, total: 6 }))
    ).toBeTruthy();
    fireEvent.click(screen.getByLabelText(t('ariaStudio.newCvPill.aria', { done: 2, total: 6 })));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('stays in the centre while a role is out, keeping only its ring on a phone', async () => {
    const { rerender } = render(<Host building={false} onOpen={vi.fn()} />);
    rerender(<Host building onOpen={vi.fn()} />);
    await act(async () => {});

    expect(screen.getByText('Maintenance Intern')).toBeTruthy();
    // The words hide below `sm` only; from `sm` up the pill keeps them.
    const words = () => screen.getByText(t('ariaStudio.newCvPill.title')).parentElement;
    expect(words().className).toContain('hidden');
    expect(words().className).toContain('sm:flex');
    // Still the way to CV health.
    expect(
      screen.getByLabelText(t('ariaStudio.newCvPill.aria', { done: 2, total: 6 }))
    ).toBeTruthy();

    rerender(<Host building={false} onOpen={vi.fn()} />);
    await act(async () => {});
    expect(words().className).not.toContain('hidden');
  });

  it('puts the role being built after the centre pill, at the right end of the row', async () => {
    render(<Host building onOpen={vi.fn()} />);
    await act(async () => {});
    const pill = screen.getByLabelText(t('ariaStudio.newCvPill.aria', { done: 2, total: 6 }));
    const role = screen.getByText('Maintenance Intern');
    const row = pill.parentElement;
    const kids = Array.from(row.children);
    expect(kids.indexOf(role.parentElement)).toBeGreaterThan(kids.indexOf(pill));
    expect(kids.indexOf(role.parentElement)).toBe(
      kids.findLastIndex((el) => el.tagName === 'DIV' && !el.getAttribute('aria-hidden'))
    );
  });

  it('keeps the slot when the pill is hidden', async () => {
    const Hidden = () => {
      const [slot, setSlot] = useState(null);
      return (
        <>
          <NewCvPill show={false} slotRef={setSlot} />
          {slot && createPortal(<span>Role</span>, slot)}
        </>
      );
    };
    render(<Hidden />);
    await act(async () => {});
    expect(screen.getByText('Role')).toBeTruthy();
    expect(screen.queryByText(t('ariaStudio.newCvPill.title'))).toBeNull();
  });
});
