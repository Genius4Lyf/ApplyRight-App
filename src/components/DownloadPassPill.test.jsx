// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k, o = {}) =>
      k === 'billing.downloadPasses.usedOf'
        ? `${o.used} of ${o.total} used`
        : `${k}:${o.count ?? ''}`,
  }),
}));

import DownloadPassPill, { DownloadPassHeader } from './DownloadPassPill';
import { summarizePasses } from '../hooks/useDownloadPasses';

afterEach(() => cleanup());

describe('summarizePasses', () => {
  it('reads "0 of 5 used" straight after buying the bundle', () => {
    expect(
      summarizePasses({ downloads: { passRemaining: 5, passTotal: 5, passUsed: 0 } })
    ).toMatchObject({ remaining: 5, total: 5, used: 0, hasPasses: true });
  });

  it('counts used passes from the run total', () => {
    expect(summarizePasses({ downloads: { passRemaining: 2, passTotal: 5 } })).toMatchObject({
      used: 3,
      total: 5,
    });
  });

  it('falls back to what is left when an older server sends no total', () => {
    expect(summarizePasses({ downloads: { passRemaining: 3 } })).toMatchObject({
      total: 3,
      used: 0,
    });
  });

  it('shows nothing for unlimited plans or empty balances', () => {
    expect(summarizePasses({ downloads: { unlimited: true, passRemaining: 4 } }).hasPasses).toBe(
      false
    );
    expect(summarizePasses({ downloads: { passRemaining: 0, passTotal: 5 } }).hasPasses).toBe(
      false
    );
    expect(summarizePasses(null).hasPasses).toBe(false);
  });
});

describe('the pass count on the download button', () => {
  it('says how many passes are used', () => {
    render(
      <DownloadPassPill
        passes={summarizePasses({ downloads: { passRemaining: 3, passTotal: 5 } })}
      />
    );
    expect(screen.getByTestId('download-pass-pill').textContent).toBe('2 of 5 used');
  });

  it('renders nothing without passes', () => {
    const { container } = render(
      <DownloadPassPill passes={summarizePasses({ downloads: { passRemaining: 0 } })} />
    );
    expect(container.innerHTML).toBe('');
  });

  it('heads the download menu with the count and what is left', () => {
    render(
      <DownloadPassHeader
        passes={summarizePasses({ downloads: { passRemaining: 4, passTotal: 5 } })}
      />
    );
    const header = screen.getByTestId('download-pass-header');
    expect(header.textContent).toContain('1 of 5 used');
    expect(header.textContent).toContain('billing.downloadPasses.passLeft:4');
  });
});
