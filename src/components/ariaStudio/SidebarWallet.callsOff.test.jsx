// @vitest-environment jsdom
//
// Call minutes show in the drawer only while ARIA calls are on (GENIUS, Dec 21 2026: "Lets
// turn off call mode on the applyright app"). The switch is Admin > Settings > ARIA call
// engine; the app reads it from /aria-live/engine.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import '../../i18n';

const engine = vi.fn();
vi.mock('../../lib/ariaLive', () => ({ isBuildCallAvailable: () => engine() }));
vi.mock('../../hooks/useAccountWallet', () => ({
  useAccountWallet: () => ({ displayCredits: 12, ariaMinutesLeft: 15 }),
}));

import { SidebarWallet } from './StudioSidebarNav';

const show = () =>
  render(
    <MemoryRouter>
      <SidebarWallet surface="studio" />
    </MemoryRouter>
  );

beforeEach(() => localStorage.setItem('token', 't'));
afterEach(() => {
  cleanup();
  localStorage.clear();
  engine.mockReset();
});

describe('the drawer wallet and ARIA calls', () => {
  it('shows call minutes while calls are on', async () => {
    engine.mockResolvedValue(true);
    show();
    await waitFor(() => expect(screen.getByText('Aria call minutes')).toBeTruthy());
  });

  it('hides call minutes when calls are off, and keeps credits', async () => {
    engine.mockResolvedValue(false);
    show();
    await waitFor(() => expect(engine).toHaveBeenCalled());
    expect(screen.queryByText('Aria call minutes')).toBeNull();
    expect(screen.getByText('Credits')).toBeTruthy();
  });
});
