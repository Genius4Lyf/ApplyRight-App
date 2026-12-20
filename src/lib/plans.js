// Display mirror of the backend catalog (applyright-backend/src/config/catalog.js).
// The server is always the source of truth for price/grant; this is only for
// rendering the pricing page. Keep prices/minutes in sync with the backend.
//
// i18n note: these are MODULE-LEVEL CONSTANTS, evaluated once at import time, so
// they must NOT hold translated (or literal English) copy — that would freeze at
// import-time language and never update on toggle. Every user-facing string is an
// i18n KEY (`*Key` fields); the components that render a tier (TierCard, and the
// inline reads in CreditStore/Upgrade/Pricing) call `t(key)` at render time.
// See src/i18n/locales/en.json → `billing.*`.

// The Free card (job seekers only). ₦0; shown on the public pricing page beside the
// pay-as-you-go cards below. `id: 'free'` has no checkout — the pricing page renders
// its CTA as sign-up.
//
// Job seekers have no weekly/monthly plan any more: those plans, and the live voice
// interview they paid for, were retired on 2026-12-17. Seekers pay as they go —
// credit packs and a per-CV download — and CV agents keep their own plans below.
export const FREE_TIER = {
  id: 'free',
  labelKey: 'billing.plans.free.label',
  taglineKey: 'billing.plans.free.tagline',
  priceNgn: 0,
  priceUsd: 0,
  period: 'forever',
  periodKey: 'billing.common.periods.forever',
  featureKeys: [
    'billing.plans.free.features.1',
    'billing.plans.free.features.2',
    'billing.plans.free.features.3',
    'billing.plans.free.features.4',
    'billing.plans.free.features.5',
    'billing.plans.free.features.6',
    'billing.plans.free.features.7',
    'billing.plans.free.features.8',
  ],
};

// Paid CV feature set shared by the CV agent plans. Every line
// here must correspond to something the backend ACTUALLY gates on isPaidActive —
// premium templates (config/templates.js), downloads (consumeDownload), the
// scorecard gate, the three requireTier("plus") grading routes, and the free
// light-model chat in modelSelection.service. Model access itself is NOT a tier
// perk any more: every model is pickable by everyone and priced in credits.
const PAID_CV_FEATURE_KEYS = [
  'billing.plans.paidCvFeatures.0',
  'billing.plans.paidCvFeatures.1',
  'billing.plans.paidCvFeatures.2',
  'billing.plans.paidCvFeatures.3',
  'billing.plans.paidCvFeatures.4',
];

// CV Agent plans — shown when the pricing page is toggled to "CV agents". No
// interview minutes; built around a big CV-credit pool + unlimited downloads.
// (Dedicated agent signup/dashboard is a future build; see CV-AGENT-PLAN.md.)
export const AGENT_TIERS = [
  {
    id: 'agent_weekly',
    labelKey: 'billing.plans.agentWeekly.label',
    taglineKey: 'billing.plans.agentWeekly.tagline',
    priceNgn: 3500,
    priceUsd: 5,
    period: 'week',
    periodKey: 'billing.common.periods.week',
    noMinutes: true,
    credits: 250,
    subtitleKey: 'billing.plans.agentWeekly.subtitle',
    featureKeys: [
      'billing.plans.agentWeekly.features.0',
      ...PAID_CV_FEATURE_KEYS,
      'billing.plans.agentWeekly.features.1',
    ],
  },
  {
    id: 'agent_monthly',
    labelKey: 'billing.plans.agentMonthly.label',
    taglineKey: 'billing.plans.agentMonthly.tagline',
    priceNgn: 15000,
    priceUsd: 20,
    period: 'month',
    periodKey: 'billing.common.periods.month',
    noMinutes: true,
    highlight: true,
    badgeKey: 'billing.plans.agentMonthly.badge',
    credits: 1500,
    subtitleKey: 'billing.plans.agentMonthly.subtitle',
    featureKeys: [
      'billing.plans.agentMonthly.features.0',
      ...PAID_CV_FEATURE_KEYS,
      'billing.plans.agentMonthly.features.1',
    ],
  },
];

// Aria CALL minute packs — the spoken CV build on the ElevenLabs engine (~₦30/min cost
// basis). Repriced 2026-12-20: ₦60 → ₦50/min, strictly descending so `best` on the last
// row is literally true. Must match the backend catalog (aria_10 is retired there).
export const ARIA_CALL_PACKS = [
  { id: 'aria_15', priceNgn: 900, priceUsd: 1.5, minutes: 15 },
  { id: 'aria_30', priceNgn: 1650, priceUsd: 3.5, minutes: 30 },
  { id: 'aria_60', priceNgn: 3000, priceUsd: 6, minutes: 60, best: true },
];

// Credit packs — buyable any time; added to the persistent wallet (never reset).
// Must match the backend catalog (credits_500 / credits_1000).
export const CREDIT_PACKS = [
  { id: 'credits_500', priceNgn: 500, priceUsd: 0.75, credits: 75 },
  { id: 'credits_1000', priceNgn: 1000, priceUsd: 1.5, credits: 150 },
];

// One-off clean CV download (after the free first one). Must match the backend
// catalog (download_single). The ₦ and $ prices are NOT a conversion of each other:
// ₦200 is the Nigerian price (cut from ₦500 on 2026-12-18), $1.50 is the price everywhere
// else, and the server
// decides which one a given buyer is allowed to pay.
//
// listPriceNgn is the "was" price shown struck through beside the real one (owner's
// decision, 2026-12-19). Display only — the server charges priceNgn from its own catalog.
export const DOWNLOAD_PASS = {
  id: 'download_single',
  priceNgn: 200,
  listPriceNgn: 500,
  priceUsd: 1.5,
  passes: 1,
};

// Five download passes in one payment. Must match the backend catalog (download_pack_5).
// Naira only for now: there is no dollar price yet, so priceUsd is null, the paywall hides
// the bundle when paying in USD, and the server refuses a USD checkout (NGN_ONLY).
export const DOWNLOAD_PACK = {
  id: 'download_pack_5',
  priceNgn: 1000,
  listPriceNgn: 2500,
  priceUsd: null,
  passes: 5,
};

// Whole-number percentage off the list price, e.g. ₦200 against ₦500 → 60.
export const percentOff = (item) =>
  item?.listPriceNgn > item?.priceNgn
    ? Math.round((1 - item.priceNgn / item.listPriceNgn) * 100)
    : 0;

// Pay-as-you-go cards for job seekers on the public pricing page, shown after the
// Free card. Prices come from CREDIT_PACKS / DOWNLOAD_PASS above so they can't drift.
// `kindKey` replaces TierCard's "Plan" label; no `periodKey` means a one-off price.
const creditPack = (id) => CREDIT_PACKS.find((p) => p.id === id);
export const SEEKER_PAYG_CARDS = [
  {
    ...creditPack('credits_500'),
    labelKey: 'billing.plans.creditsSmall.label',
    taglineKey: 'billing.plans.creditsSmall.tagline',
    kindKey: 'billing.tierCard.pack',
    featureKeys: [
      'billing.plans.creditsSmall.features.0',
      'billing.plans.payg.features.0',
      'billing.plans.payg.features.1',
    ],
  },
  {
    ...creditPack('credits_1000'),
    labelKey: 'billing.plans.creditsLarge.label',
    taglineKey: 'billing.plans.creditsLarge.tagline',
    kindKey: 'billing.tierCard.pack',
    featureKeys: [
      'billing.plans.creditsLarge.features.0',
      'billing.plans.payg.features.0',
      'billing.plans.payg.features.1',
    ],
  },
  {
    ...DOWNLOAD_PASS,
    labelKey: 'billing.plans.cvDownload.label',
    taglineKey: 'billing.plans.cvDownload.tagline',
    kindKey: 'billing.tierCard.perCv',
    featureKeys: [
      'billing.plans.cvDownload.features.0',
      'billing.plans.cvDownload.features.1',
      'billing.plans.cvDownload.features.2',
    ],
  },
];

export const formatNgn = (n) => `₦${Number(n || 0).toLocaleString('en-NG')}`;
export const formatUsd = (n) =>
  `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

// Best-effort default currency for a first-time visitor: NGN only when the
// browser's timezone/locale looks Nigerian, USD for everyone else (worldwide
// pricing). This only seeds the toggle's initial state — the toggle itself is
// unchanged, so a wrong guess (e.g. Nigerian diaspora on a US timezone) is one
// tap to fix, never a dead end. Falls back to NGN on any detection failure,
// matching today's behavior.
//
// Superseded as the PRIMARY signal by useBillingRegion (src/hooks/useBillingRegion.js),
// which prefers the backend's IP-derived geo. This stays in use as ITS fallback
// for the UNKNOWN case (geo lookup failed/blocked/local dev) — never delete it.
export const detectDefaultCurrency = () => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Africa/Lagos') return 'NGN';
    const langs =
      navigator.languages && navigator.languages.length
        ? navigator.languages
        : [navigator.language].filter(Boolean);
    if (langs.some((l) => /-NG$/i.test(l))) return 'NGN';
    return 'USD';
  } catch {
    return 'NGN';
  }
};

// Friendly duration label for a minute-pack card — plain minutes under an hour,
// "hr"/"hrs" at and above it. Takes `t` so it's a translated string like every
// other user-facing label in this file (see the i18n note at the top of the file).
export const formatMinutesLabel = (minutes, t) => {
  if (minutes < 60) return { value: minutes, unit: t('billing.upgrade.minUnit') };
  const hrs = minutes / 60;
  return {
    value: hrs,
    unit: t(hrs === 1 ? 'billing.upgrade.hourUnit' : 'billing.upgrade.hoursUnit'),
  };
};
