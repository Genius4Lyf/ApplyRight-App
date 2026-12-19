// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

// THE TWO WAYS TO PAY (owner's decision, 2026-12-19): one CV download at ₦200, shown
// against ₦500 struck through, or five passes at ₦1,000, shown against ₦2,500. The bundle
// has no dollar price yet, so a USD payer must never be offered it.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
  Trans: ({ children }) => <>{children}</>,
}));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));
const checkout = vi.fn().mockResolvedValue({ link: 'https://checkout.example/x' });
vi.mock('../services/billing.service', () => ({ default: { checkout: (...a) => checkout(...a) } }));
let region = 'NGN';
vi.mock('../hooks/useBillingRegion', () => ({
  default: () => ({
    currency: region,
    showToggle: false,
    resolved: true,
    overrideToNigeria: vi.fn(),
  }),
}));

import DownloadPaywallModal from './DownloadPaywallModal';

let hrefSpy;
beforeEach(() => {
  localStorage.clear();
  checkout.mockClear();
  region = 'NGN';
  hrefSpy = '';
  delete window.location;
  window.location = {
    pathname: '/resume/d1',
    get href() {
      return hrefSpy;
    },
    set href(v) {
      hrefSpy = v;
    },
  };
});
afterEach(() => cleanup());

const open = () => render(<DownloadPaywallModal open onClose={() => {}} templateId="ats-clean" />);
const pay = () => fireEvent.click(screen.getByText('billing.downloadPaywall.payLead'));

describe('download paywall prices', () => {
  it('offers the 5-pass bundle first and charges it by default', async () => {
    open();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios[0].textContent).toContain('billing.downloadPaywall.packLabel');
    pay();
    await waitFor(() => expect(checkout).toHaveBeenCalledWith('download_pack_5', 'NGN'));
  });

  it('charges the single download when that row is picked', async () => {
    open();
    fireEvent.click(screen.getAllByRole('radio')[1]);
    pay();
    await waitFor(() => expect(checkout).toHaveBeenCalledWith('download_single', 'NGN'));
  });

  it('strikes through ₦2,500 and ₦500 beside ₦1,000 and ₦200', () => {
    open();
    const [pack, single] = screen.getAllByRole('radio');
    expect(pack.querySelector('.line-through').textContent).toContain('₦2,500');
    expect(pack.textContent).toContain('₦1,000');
    expect(single.querySelector('.line-through').textContent).toContain('₦500');
    expect(single.textContent).toContain('₦200');
  });

  it('shows the struck "was" price on the pay button too', () => {
    open();
    const button = screen.getByText('billing.downloadPaywall.payLead').closest('button');
    expect(button.querySelector('.line-through').textContent).toContain('₦2,500');
    expect(button.textContent).toContain('₦1,000');
    fireEvent.click(screen.getAllByRole('radio')[1]);
    expect(button.querySelector('.line-through').textContent).toContain('₦500');
    expect(button.textContent).toContain('₦200');
  });

  it('offers only the single download, unstruck, in USD', async () => {
    region = 'USD';
    open();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(1);
    expect(radios[0].textContent).toContain('$1.50');
    expect(document.querySelector('.line-through')).toBeNull();
    pay();
    await waitFor(() => expect(checkout).toHaveBeenCalledWith('download_single', 'USD'));
  });
});
