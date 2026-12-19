import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Check,
  Coins,
  FileDown,
  Infinity as InfinityIcon,
  Sparkles,
} from 'lucide-react';
import PublicNavbar from '../components/PublicNavbar';
import Footer from '../components/Footer';
import { CREDIT_PACKS, DOWNLOAD_PACK, DOWNLOAD_PASS, formatNgn, formatUsd } from '../lib/plans';
import useBillingRegion from '../hooks/useBillingRegion';
import '../styles/public.css';

// Public, logged-out AI credits page. It replaced /pricing on Dec 18: job seekers have
// no plans any more (retired 2026-12-17), so there is nothing to "price" beyond what
// they can buy — credit packs and a per-CV download. /pricing redirects here.
//
// Every figure comes from lib/plans.js (the display mirror of the backend catalog), so
// this page cannot drift from what checkout charges.
// Renders an icon component passed as data.
const CardIcon = ({ icon, className }) => {
  const Icon = icon;
  return <Icon className={className} />;
};

const pack = (id) => CREDIT_PACKS.find((p) => p.id === id);

const AiCredits = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { currency: regionCurrency, showToggle, resolved, overrideToNigeria } = useBillingRegion();
  const [manualCurrency, setManualCurrency] = useState(null);
  // null until the region resolves, so a price never snaps from ₦ to $ after load.
  const currency = manualCurrency ?? (resolved ? regionCurrency : null);
  const price = (item) =>
    currency == null
      ? null
      : currency === 'NGN'
        ? formatNgn(item.priceNgn)
        : // $1.50, not $1.5: money reads with both cents digits.
          Number.isInteger(item.priceUsd)
          ? formatUsd(item.priceUsd)
          : `$${item.priceUsd.toFixed(2)}`;

  const isAuthed = !!localStorage.getItem('token');
  // Signed-in visitors go straight to the store; everyone else signs up first.
  const buy = () => navigate(isAuthed ? '/credits' : '/register');

  const cards = [
    {
      id: 'credits_500',
      icon: Coins,
      tone: 'bg-white',
      title: t('aiCredits.packs.small.title', { n: pack('credits_500').credits }),
      blurb: t('aiCredits.packs.small.blurb'),
      price: price(pack('credits_500')),
      unit: t('aiCredits.oneTime'),
    },
    {
      id: 'credits_1000',
      icon: Sparkles,
      tone: 'bg-[#FCEFC6]',
      title: t('aiCredits.packs.large.title', { n: pack('credits_1000').credits }),
      blurb: t('aiCredits.packs.large.blurb'),
      price: price(pack('credits_1000')),
      unit: t('aiCredits.oneTime'),
    },
    {
      id: 'download_single',
      icon: FileDown,
      tone: 'bg-[#FDE2D2]',
      title: t('aiCredits.download.title'),
      blurb: t('aiCredits.download.blurb'),
      price: price(DOWNLOAD_PASS),
      // The ₦500 "was" price and the 5-pass bundle are naira only (2026-12-19).
      was: currency === 'NGN' ? formatNgn(DOWNLOAD_PASS.listPriceNgn) : null,
      unit: t('aiCredits.perCv'),
      bundle:
        currency === 'NGN'
          ? {
              lead: t('aiCredits.download.bundleLead'),
              was: formatNgn(DOWNLOAD_PACK.listPriceNgn),
              price: formatNgn(DOWNLOAD_PACK.priceNgn),
            }
          : null,
    },
  ];

  const facts = [
    {
      icon: Sparkles,
      title: t('aiCredits.facts.what.title'),
      body: t('aiCredits.facts.what.body'),
    },
    {
      icon: InfinityIcon,
      title: t('aiCredits.facts.expire.title'),
      body: t('aiCredits.facts.expire.body'),
    },
    { icon: Check, title: t('aiCredits.facts.free.title'), body: t('aiCredits.facts.free.body') },
  ];

  const currencyBtn = (code, label, region) => (
    <button
      type="button"
      onClick={() => setManualCurrency(code)}
      className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
        currency === code ? 'bg-[#1c2a5e] text-white' : 'text-[#0c4b38]/70 hover:text-[#0c4b38]'
      }`}
    >
      <span>{label}</span>
      <span className="font-normal opacity-60">{region}</span>
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <PublicNavbar />

      <main className="flex-grow">
        {/* Hero */}
        <section className="pub-hero pub-hero--mint pub-curve-bottom pb-24 pt-32 lg:pb-28 lg:pt-44">
          <div className="relative z-10 mx-auto max-w-3xl px-5 text-center">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em]">
              {t('aiCredits.kicker')}
            </p>
            <h1 className="mt-4 font-heading text-4xl font-bold leading-tight tracking-tight text-[#0d1728] sm:text-5xl">
              {t('aiCredits.titleLead')} <em>{t('aiCredits.titleAccent')}</em>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-700 sm:text-lg">
              {t('aiCredits.subtitle')}
            </p>

            {resolved && showToggle && (
              <div className="mt-8 inline-flex gap-1 rounded-full border border-[#0c4b38]/15 bg-white/70 p-1">
                {currencyBtn(
                  'NGN',
                  t('billing.common.currencyNgn'),
                  t('billing.common.currencyNgnRegion')
                )}
                {currencyBtn(
                  'USD',
                  t('billing.common.currencyUsd'),
                  t('billing.common.currencyUsdRegion')
                )}
              </div>
            )}
            {resolved && !showToggle && (
              <button
                type="button"
                onClick={() => {
                  overrideToNigeria();
                  setManualCurrency('NGN');
                }}
                className="mt-6 text-sm text-[#0c4b38]/80 underline-offset-2 hover:underline"
              >
                {t('billing.common.payingFromNigeria')}
              </button>
            )}
          </div>
        </section>

        {/* What you can buy */}
        <section className="relative z-10 -mt-10 px-5 pb-16">
          <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-3">
            {cards.map(({ id, icon, tone, title, blurb, price: p, was, unit, bundle }) => (
              <article
                key={id}
                className={`relative flex flex-col rounded-[1.75rem] border border-[#0d1728]/10 p-7 shadow-[0_18px_40px_-26px_rgba(13,23,40,0.45)] ${tone}`}
              >
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/80 text-[#1c2a5e] shadow-sm">
                  <CardIcon icon={icon} className="h-5 w-5" />
                </span>
                <h2 className="mt-5 font-heading text-2xl font-bold text-[#0d1728]">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{blurb}</p>
                <p className="mt-6 flex items-baseline gap-2">
                  {was && p && (
                    <s className="font-heading text-xl font-semibold text-slate-400">{was}</s>
                  )}
                  {p ? (
                    <span className="font-heading text-4xl font-bold text-[#0d1728]">{p}</span>
                  ) : (
                    <span className="inline-block h-9 w-24 animate-pulse rounded-lg bg-[#0d1728]/10" />
                  )}
                  <span className="text-sm text-slate-500">{unit}</span>
                </p>
                {bundle && (
                  <p className="mt-2 text-sm text-slate-600">
                    {bundle.lead} <s className="text-slate-400">{bundle.was}</s>{' '}
                    <span className="font-semibold text-[#0d1728]">{bundle.price}</span>
                  </p>
                )}
                <button type="button" onClick={buy} className="pub-btn pub-btn-navy mt-6 w-full">
                  {isAuthed ? t('aiCredits.ctaMember') : t('aiCredits.ctaGuest')}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </article>
            ))}
          </div>
          <p className="mx-auto mt-6 max-w-xl text-center text-sm text-slate-500">
            {t('billing.pricing.footerNoteSeeker')}
          </p>
        </section>

        {/* What credits are */}
        <section className="pub-bg-cream px-5 py-20">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center font-heading text-3xl font-bold text-[#0d1728] sm:text-4xl">
              {t('aiCredits.factsTitle')}
            </h2>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {facts.map(({ icon, title, body }) => (
                <div key={title} className="pub-paper rounded-[1.5rem] p-6">
                  <CardIcon icon={icon} className="h-5 w-5 text-[#b45309]" />
                  <h3 className="mt-4 font-heading text-xl font-bold text-[#0d1728]">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CV agents keep their own plans; point them there without pricing them here */}
        <section className="pub-starfield px-5 py-16 text-white">
          <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center gap-5 text-center md:flex-row md:justify-between md:text-left">
            <div>
              <h2 className="font-heading text-2xl font-bold text-white">
                {t('aiCredits.agents.title')}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/75">
                {t('aiCredits.agents.body')}
              </p>
            </div>
            <Link
              to={isAuthed ? '/upgrade' : '/register?as=agent'}
              className="pub-btn pub-btn-gold shrink-0"
            >
              {isAuthed ? t('aiCredits.agents.ctaMember') : t('aiCredits.agents.ctaGuest')}
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default AiCredits;
