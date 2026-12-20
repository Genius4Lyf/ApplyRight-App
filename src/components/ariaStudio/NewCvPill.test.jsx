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

  it('says the CV name in place of New CV once the user has named it', () => {
    const { rerender } = render(<NewCvPill show done={1} total={6} />);
    expect(screen.getByText(t('ariaStudio.newCvPill.title'))).toBeTruthy();

    rerender(<NewCvPill show customName="Wireline CV" done={1} total={6} />);
    expect(screen.getByText('Wireline CV')).toBeTruthy();
    expect(screen.queryByText(t('ariaStudio.newCvPill.title'))).toBeNull();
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

  it('gives the centre to the role being built, and shrinks to its ring at the right', async () => {
    const { rerender } = render(<Host building={false} onOpen={vi.fn()} />);
    const pill = () => screen.getByLabelText(t('ariaStudio.newCvPill.aria', { done: 2, total: 6 }));
    expect(pill().className).toContain('order-1');
    // On a phone it fills the row; only from sm up does it keep a fixed width.
    expect(pill().className).toContain('flex-1');

    rerender(<Host building onOpen={vi.fn()} />);
    await act(async () => {});
    const role = screen.getByText('Maintenance Intern');
    // The role's pill sits between the two spacers; the New CV pill goes last, as a ring.
    expect(role.parentElement.className).toContain('order-2');
    expect(role.parentElement.className).toContain('flex-1');
    expect(pill().className).toContain('order-4');
    expect(screen.getByText(t('ariaStudio.newCvPill.title')).parentElement.className).toContain(
      'hidden'
    );

    rerender(<Host building={false} onOpen={vi.fn()} />);
    await act(async () => {});
    expect(pill().className).toContain('order-1');
    expect(screen.getByText(t('ariaStudio.newCvPill.title')).parentElement.className).not.toContain(
      'hidden'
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
