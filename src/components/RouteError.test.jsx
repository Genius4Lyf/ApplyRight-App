// @vitest-environment jsdom
//
// The page React Router shows when a route throws. Before it existed, a phone that had the
// site open across a deploy got React Router's raw developer screen: "Unexpected
// Application Error! Importing a module script failed." (Safari, Dec 18).
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import '../i18n';
import RouteError from './RouteError';

const replace = vi.fn();

const renderThrowing = (error) => {
  const Boom = () => {
    throw error;
  };
  const router = createMemoryRouter([
    { path: '/', element: <Boom />, errorElement: <RouteError /> },
  ]);
  return render(<RouterProvider router={router} />);
};

beforeEach(() => {
  replace.mockClear();
  sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('location', { href: 'https://applyright.com.ng/', replace });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('RouteError', () => {
  it('reloads into the new build by itself when a code chunk has gone missing', async () => {
    renderThrowing(new TypeError('Importing a module script failed.'));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(new URL(replace.mock.calls[0][0]).searchParams.has('_fresh')).toBe(true);
    // No developer screen in the meantime.
    expect(screen.queryByText(/Unexpected Application Error/i)).toBeNull();
  });

  it('does not loop: a second chunk failure right after shows a page with a Reload button', async () => {
    sessionStorage.setItem('applyright:route-error-reload', String(Date.now()));
    renderThrowing(new TypeError('Importing a module script failed.'));
    expect(await screen.findByText('ApplyRight just got an update')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows a calm ApplyRight page for any other error, never the raw one', async () => {
    renderThrowing(new Error('boom'));
    expect(await screen.findByText('Something went wrong on this page')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to home page' }).getAttribute('href')).toBe('/');
    expect(replace).not.toHaveBeenCalled();
  });
});
