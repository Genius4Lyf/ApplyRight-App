// @vitest-environment jsdom
//
// The bullets drawer (GENIUS, Dec 2026): ChatGPT or Claude, priced per bullet, a count for
// jobs and for projects, and "Use this every time". The button says what it will spend.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../hooks/useAccountWallet', () => ({
  useAccountWallet: () => ({ displayCredits: 145 }),
}));

import i18n from '../../i18n';
import BulletDrawer from './BulletDrawer';
import { hydrateModels } from '../../lib/models';
import { readBulletPrefs, saveBulletPrefs } from '../../lib/bulletPrefs';

afterEach(cleanup);

const t = (key, opts) => i18n.t(key, opts);

beforeEach(() => {
  localStorage.clear();
  hydrateModels({
    defaultModel: 'gpt-6-luna',
    models: [
      { id: 'gpt-6-luna', tier: 'light', provider: 'openai' },
      { id: 'gpt-5-mini', tier: 'advanced', provider: 'openai' },
      { id: 'claude-sonnet-5-5', tier: 'flagship', provider: 'anthropic' },
      {
        id: 'gpt-6.1-terra',
        tier: 'flagship',
        provider: 'openai',
        creditCosts: { GENERATE_BULLET: 1 },
      },
    ],
    flagshipCreditCosts: { GENERATE_BULLET: 2 },
    advancedCreditCosts: { GENERATE_BULLET: 2 },
  });
});

const prefs = { job: 6, project: 4, always: false };

describe('BulletDrawer', () => {
  it('offers ChatGPT and Claude only, each with its price a bullet', () => {
    render(<BulletDrawer open modelId="claude-sonnet-5-5" prefs={prefs} onConfirm={vi.fn()} />);

    const writers = screen.getAllByRole('radio');
    expect(writers).toHaveLength(2);
    expect(writers[0].textContent).toContain('ChatGPT');
    expect(writers[0].textContent).toContain(t('bulletDrawer.perBulletOne', { n: 1 }));
    expect(writers[1].textContent).toContain('Claude');
    expect(writers[1].textContent).toContain(t('bulletDrawer.perBullet', { n: 2 }));
    expect(screen.getByText(t('bulletDrawer.balance', { n: 145 }))).toBeTruthy();
  });

  it('prices the button by the writer and the count, and writes with what was picked', () => {
    const onConfirm = vi.fn();
    render(<BulletDrawer open modelId="claude-sonnet-5-5" prefs={prefs} onConfirm={onConfirm} />);

    expect(screen.getByText(t('bulletDrawer.write', { n: 6, cr: 12 }))).toBeTruthy();

    fireEvent.click(screen.getAllByRole('radio')[0]); // ChatGPT
    fireEvent.click(
      screen.getByLabelText(t('bulletDrawer.fewer', { what: t('bulletDrawer.perJob') }))
    );
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText(t('bulletDrawer.write', { n: 5, cr: 5 })));

    expect(onConfirm).toHaveBeenCalledWith({
      modelId: 'gpt-6.1-terra',
      count: 5,
      prefs: { job: 5, project: 4, always: true },
    });
  });

  it('writes the project count for a project', () => {
    render(
      <BulletDrawer open kind="project" modelId="gpt-6.1-terra" prefs={prefs} onConfirm={vi.fn()} />
    );
    expect(screen.getByText(t('bulletDrawer.write', { n: 4, cr: 4 }))).toBeTruthy();
  });

  it('only saves when opened from Change', () => {
    const onConfirm = vi.fn();
    render(
      <BulletDrawer
        open
        mode="settings"
        modelId="gpt-6.1-terra"
        prefs={prefs}
        onConfirm={onConfirm}
      />
    );
    expect(screen.queryByText(t('bulletDrawer.write', { n: 6, cr: 6 }))).toBeNull();
    fireEvent.click(screen.getByText(t('bulletDrawer.save')));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('bullet preferences', () => {
  it('start at 6 for a job, 4 for a project, and asking each time', () => {
    expect(readBulletPrefs()).toEqual({ job: 6, project: 4, always: false });
  });

  it('keep counts between 1 and 8', () => {
    saveBulletPrefs({ job: 20, project: 0, always: true });
    expect(readBulletPrefs()).toEqual({ job: 6, project: 4, always: true });
    saveBulletPrefs({ job: 8, project: 1, always: false });
    expect(readBulletPrefs()).toEqual({ job: 8, project: 1, always: false });
  });

  // GENIUS, Dec 21 2026: in a typed chat it sits where the chat box is; only a call gets
  // the drawer.
  it('docked, it takes the chat box slot with no scrim, and still writes', () => {
    const dock = document.createElement('div');
    document.body.appendChild(dock);
    const onConfirm = vi.fn();
    render(
      <BulletDrawer
        open
        docked
        dockNode={dock}
        modelId="gpt-6.1-terra"
        prefs={prefs}
        onConfirm={onConfirm}
      />
    );
    const panel = dock.querySelector('[data-bullet-drawer]');
    expect(panel).toBeTruthy();
    expect(panel.getAttribute('data-docked')).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    fireEvent.click(screen.getByText(t('bulletDrawer.write', { n: 6, cr: 6 })));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ modelId: 'gpt-6.1-terra', count: 6 })
    );
    dock.remove();
  });

  it('as a drawer, it is a dialog over the page', () => {
    render(<BulletDrawer open modelId="gpt-6.1-terra" prefs={prefs} onConfirm={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
