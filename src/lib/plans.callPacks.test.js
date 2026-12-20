import { describe, it, expect } from 'vitest';
import { ARIA_CALL_PACKS } from './plans';
import { CALL_CREDITS_PER_MINUTE } from './ariaLive';

// Repriced 2026-12-20 (owner's decision). Must match the server's config/catalog.js.
describe('Aria call minute packs', () => {
  it('sells 15, 30 and 60 minutes at ₦900, ₦1,650 and ₦3,000', () => {
    expect(ARIA_CALL_PACKS.map((p) => [p.id, p.minutes, p.priceNgn])).toEqual([
      ['aria_15', 15, 900],
      ['aria_30', 30, 1650],
      ['aria_60', 60, 3000],
    ]);
  });

  it('marks the cheapest per minute as best value', () => {
    const perMin = ARIA_CALL_PACKS.map((p) => p.priceNgn / p.minutes);
    expect(Math.min(...perMin)).toBe(perMin[perMin.length - 1]);
    expect(ARIA_CALL_PACKS[ARIA_CALL_PACKS.length - 1].best).toBe(true);
  });

  it('charges 10 credits a minute once bought minutes run out', () => {
    expect(CALL_CREDITS_PER_MINUTE).toBe(10);
  });
});
