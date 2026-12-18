// @vitest-environment jsdom
//
// The destination rows follow ONE rule: a workspace's row is hidden when you are already
// standing in that workspace. It matters more than it sounds — every one of these rows
// leads to a list, and the list it would lead to is the one already open beside it. A row
// that reloads the page you are on is the clearest way to make a sidebar feel broken.
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import '../../i18n';
import StudioSidebarNav from './StudioSidebarNav';

vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));
// Settable rather than fixed: the wallet's EMPTY state is a different control from its
// full one, so the tests below need to put it at zero.
const FULL_WALLET = { displayCredits: 32, minutesLeft: 20, freeTasteMin: 5 };
const walletState = vi.hoisted(() => ({ value: null }));
vi.mock('../../hooks/useAccountWallet', () => ({
  useAccountWallet: () => walletState.value,
}));

const mountAt = (pathname, user = {}) => {
  localStorage.setItem('token', 't');
  localStorage.setItem('user', JSON.stringify(user));
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <StudioSidebarNav />
    </MemoryRouter>
  );
};

const row = (name) => screen.queryByRole('button', { name: new RegExp(name, 'i') });

beforeEach(() => {
  localStorage.clear();
  walletState.value = { ...FULL_WALLET };
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('StudioSidebarNav — which doors a surface offers', () => {
  it('offers no Aria Studio row inside Aria Studio', () => {
    mountAt('/aria-studio');
    expect(row('Aria Studio')).toBeNull();
  });

  it('offers Aria Studio from the CV workspace', () => {
    mountAt('/cv-builder/abc/history');
    expect(row('Aria Studio')).toBeTruthy();
  });

  it('offers no Interview Prep row on any surface', () => {
    // The interview prep area was removed on 2026-12-18, so its row went with it.
    ['/aria-studio', '/cv-builder/abc/history', '/cv-studio', '/credits'].forEach((path) => {
      mountAt(path);
      expect(row('Interview Prep')).toBeNull();
      cleanup();
    });
  });

  it('offers CV Studio everywhere except inside it', () => {
    // It was once held out on the grounds that the dashboard carried it. It doesn't —
    // there is no dashboard — and /cv-studio had exactly one inbound link in the whole
    // app, on the page that was deleted. This nav is the only index there is now.
    mountAt('/aria-studio');
    expect(row('CV Studio')).toBeTruthy();
    cleanup();

    // /cv-studio is the list frame and /resume/:id is the studio itself: ONE workspace at
    // two addresses, so the row hides at both.
    ['/cv-studio', '/resume/abc'].forEach((path) => {
      mountAt(path);
      expect(row('CV Studio')).toBeNull();
      cleanup();
    });
  });

  it('offers no My CVs row on any surface', () => {
    // It pointed at /cv-builder, the older of two CV homes, and was already hidden
    // wherever the panel beside it listed CVs. Its last two homes — the account pages and
    // interview prep — were retired in turn, so the row is gone rather than conditional.
    [
      '/aria-studio',
      '/cv-builder/abc/history',
      '/cv-studio',
      '/resume/abc',
      '/credits',
      '/profile',
      '/upgrade',
    ].forEach((path) => {
      mountAt(path);
      expect(row('My CVs')).toBeNull();
      cleanup();
    });
  });

  it('still offers the other doors from the account pages', () => {
    // Removing a row, not thinning the nav down to the wallet.
    ['/credits'].forEach((path) => {
      mountAt(path);
      expect(row('Aria Studio')).toBeTruthy();
      expect(row('CV Studio')).toBeTruthy();
      cleanup();
    });
  });

  it('keeps dark mode out of the destinations', () => {
    // It is a setting, not a place. It lives in the profile drop-up now, beside language.
    mountAt('/aria-studio');
    expect(row('Dark mode')).toBeNull();
  });

  it('keeps agents out of both studios', () => {
    // Agents have a CV-only workspace. Offering them a door they are bounced back out of
    // would be worse than offering no door.
    mountAt('/cv-builder/abc', { role: 'agent' });
    expect(row('Aria Studio')).toBeNull();
    expect(row('Interview Prep')).toBeNull();
  });

  it('gives an agent a Home row, and a seeker none', () => {
    // The same ONE RULE, applied to home itself. A seeker's home IS Aria Studio (see
    // lib/home.js), so a Home row beside the Aria Studio row would be two doors to one
    // address — and inside the Studio, a door to the room you are standing in.
    //
    // An agent's home is a different workspace, so theirs stays.
    mountAt('/cv-builder/abc', { role: 'agent' });
    expect(row('Home')).toBeTruthy();
    cleanup();

    mountAt('/profile');
    expect(row('Home')).toBeNull();
    expect(row('Aria Studio')).toBeTruthy();
  });
});

const mountStudio = () => {
  localStorage.setItem('token', 't');
  localStorage.setItem('user', JSON.stringify({}));
  return render(
    <MemoryRouter initialEntries={['/aria-studio']}>
      <StudioSidebarNav surface="studio" />
    </MemoryRouter>
  );
};

describe('StudioSidebarNav — the wallet at empty', () => {
  // "0 min" is a number with no next step, shown in the one place a user looks precisely
  // BECAUSE they have run out. The slot has to be the way out instead.
  const getMinutes = () => screen.queryByRole('button', { name: /get minutes/i });

  it('shows the balance while there is one', () => {
    walletState.value = { displayCredits: 32, ariaMinutesLeft: 20 };
    mountStudio();
    expect(screen.getByText(/20 min/i)).toBeTruthy();
    expect(getMinutes()).toBeNull();
  });

  it('offers a way to get more once it hits zero', () => {
    walletState.value = { displayCredits: 0, ariaMinutesLeft: 0 };
    mountStudio();
    expect(getMinutes()).toBeTruthy();
    expect(screen.queryByText(/0 min/i)).toBeNull();
  });
});

// Aria call minutes are spent in the Studio, so only the Studio rail shows them. Every
// other surface (and any mount that names no surface) shows no minutes at all — only credits.
describe('StudioSidebarNav — minutes only where they can be spent', () => {
  const mountSurface = (surface) => {
    localStorage.setItem('token', 't');
    localStorage.setItem('user', JSON.stringify({}));
    return render(
      <MemoryRouter initialEntries={['/aria-studio']}>
        <StudioSidebarNav surface={surface} />
      </MemoryRouter>
    );
  };

  beforeEach(() => {
    walletState.value = {
      displayCredits: 32,
      minutesLeft: 20,
      freeTasteMin: 5,
      ariaMinutesLeft: 7,
    };
  });

  it('shows Aria call minutes in the Studio', () => {
    mountSurface('studio');
    expect(screen.getByText(/aria call minutes/i)).toBeTruthy();
    expect(screen.getByText(/7 min/i)).toBeTruthy();
    expect(screen.queryByText(/20 min/i)).toBeNull();
  });

  it('shows no interview minutes outside the Studio', () => {
    mountSurface('builder');
    expect(screen.queryByText(/interview minutes/i)).toBeNull();
    expect(screen.queryByText(/20 min/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /get minutes/i })).toBeNull();
  });

  it('shows no minutes when no surface is given', () => {
    mountSurface(undefined);
    expect(screen.queryByText(/interview minutes/i)).toBeNull();
    expect(screen.queryByText(/20 min/i)).toBeNull();
  });

  it('offers a way to buy when the Aria balance is spent', () => {
    walletState.value = { displayCredits: 3, ariaMinutesLeft: 0 };
    mountSurface('studio');
    expect(screen.queryByRole('button', { name: /get minutes/i })).toBeTruthy();
  });
});

describe('StudioSidebarNav — Top up credits', () => {
  it('puts the + at the far end, inside a circle', () => {
    mountStudio();
    const btn = screen.getByRole('button', { name: /top up credits/i });
    const circle = btn.lastElementChild;
    expect(circle.className).toContain('rounded-full');
    expect(circle.querySelector('svg')).toBeTruthy();
    expect(btn.firstChild.nodeType).toBe(Node.TEXT_NODE);
  });
});
