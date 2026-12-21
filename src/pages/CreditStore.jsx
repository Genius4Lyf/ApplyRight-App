import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Share2, X, Check, Play, ArrowRight } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { billingService } from '../services';
import api from '../services/api'; // Import API for config
import {
  ARIA_CALL_PACKS,
  CREDIT_PACKS,
  DOWNLOAD_PASS,
  formatNgn,
  formatUsd,
  formatMinutesLabel,
} from '../lib/plans';
import AdPlayer from '../components/AdPlayer';
import AriaOrbit from '../components/cv/AriaOrbit';
import PaymentTrustModal from '../components/PaymentTrustModal';
import AccountShell from '../components/workspace/AccountShell';
import { hasSeenPaymentNotice, markPaymentNoticeSeen } from '../lib/paymentTrust';
import useBillingRegion from '../hooks/useBillingRegion';
import useCallsOn from '../hooks/useCallsOn';
import { summarizePasses } from '../hooks/useDownloadPasses';

const isAndroidNative = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

// Small, reusable section heading so the three store zones (earn / top up /
// go unlimited) read with consistent hierarchy.
const SectionHeading = ({ eyebrow, title, subtitle }) => (
  <div className="mb-5">
    {eyebrow && (
      <p className="text-xs uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">
        {eyebrow}
      </p>
    )}
    <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">{title}</h2>
    {subtitle && <p className="text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
  </div>
);

const CreditStore = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  // Ad State
  const [showAdPlayer, setShowAdPlayer] = useState(false);
  const [adStats, setAdStats] = useState({
    watchCount: 0,
    maxDaily: 999,
    lastWatch: null,
    streak: 0,
  });

  // Referral State
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [copySuccess, setCopySuccess] = useState('');
  const [loadingCode, setLoadingCode] = useState(true);
  const [config, setConfig] = useState(null); // Store system config
  const [entitlement, setEntitlement] = useState(null); // subscription tier + live minutes
  const [buyingPack, setBuyingPack] = useState(null); // catalog id mid-checkout
  const [showTrustModal, setShowTrustModal] = useState(false);
  const [pendingPlanId, setPendingPlanId] = useState(null);
  const { currency: regionCurrency, showToggle, resolved, overrideToNigeria } = useBillingRegion();
  // Call packs are sold only while ARIA calls are on (Admin > Settings > ARIA call engine).
  const callsOn = useCallsOn();
  // The user's explicit toggle pick, if any — takes priority over the resolved
  // region. Derived (not effect-synced): null before resolve means prices
  // render as a skeleton instead of possibly snapping currency mid-load.
  const [manualCurrency, setManualCurrency] = useState(null);
  const currency = manualCurrency ?? (resolved ? regionCurrency : null);

  const handleNigeriaOverride = () => {
    overrideToNigeria();
    setManualCurrency('NGN');
  };

  // Start a Flutterwave checkout for a credit pack and redirect to the hosted link.
  const proceedToCheckout = async (planId) => {
    try {
      setBuyingPack(planId);
      localStorage.setItem('arCheckoutOrigin', window.location.pathname);
      const returnTo = location.state?.returnTo || localStorage.getItem('arPostCheckout');
      if (returnTo) {
        localStorage.setItem('arPostCheckout', returnTo);
        localStorage.setItem('arCheckoutIntent', 'credits');
      } else {
        localStorage.removeItem('arPostCheckout');
        localStorage.removeItem('arCheckoutIntent');
      }
      const { link } = await billingService.checkout(planId, currency);
      if (link) window.location.href = link;
      else setBuyingPack(null);
    } catch (error) {
      setBuyingPack(null);
      alert(error.response?.data?.message || t('billing.common.checkoutFailed'));
    }
  };

  const buyCredits = (planId) => {
    if (!hasSeenPaymentNotice()) {
      setPendingPlanId(planId);
      setShowTrustModal(true);
      return;
    }
    proceedToCheckout(planId);
  };

  const confirmTrustModal = () => {
    markPaymentNoticeSeen();
    setShowTrustModal(false);
    const planId = pendingPlanId;
    setPendingPlanId(null);
    if (planId) proceedToCheckout(planId);
  };

  React.useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/auth/config');
        setConfig(res.data);
      } catch (error) {
        console.error('Failed to fetch config', error);
      }
    };
    fetchConfig();

    billingService
      .getEntitlement()
      .then(setEntitlement)
      .catch(() => setEntitlement(null));

    window.addEventListener('settings_updated', fetchConfig);

    const fetchAdStats = async () => {
      try {
        const stats = await billingService.getAdStats();
        setAdStats(stats);
      } catch (error) {
        console.error('Failed to fetch ad stats', error);
      }
    };
    fetchAdStats();

    // Fetch user profile to get referral code from backend
    const fetchReferralCode = async () => {
      try {
        setLoadingCode(true);
        // Get fresh user data from localStorage (updated on login)
        const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
        if (storedUser.referralCode) {
          setReferralCode(storedUser.referralCode);
        }
        setLoadingCode(false);
      } catch (e) {
        console.error(e);
        setLoadingCode(false);
      }
    };
    fetchReferralCode();

    // Cleanup
    return () => {
      window.removeEventListener('settings_updated', fetchConfig);
    };
  }, []);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(referralCode);
    setCopySuccess('Copied!');
    setTimeout(() => setCopySuccess(''), 2000);
  };

  const handleCopyLink = () => {
    const link = `${window.location.origin}/register?ref=${referralCode}`;
    navigator.clipboard.writeText(link);
    setCopySuccess('Link Copied!');
    setTimeout(() => setCopySuccess(''), 2000);
  };

  // NATIVE ANDROID ONLY. The credit grant lands via AdMob SSV — no client-side
  // /watch-ad call. Pull the fresh balance and ad stats from the server. Web has
  // no ads (the AdPlayer never mounts there), so this only runs on native.
  const handleAdSuccess = async () => {
    try {
      const [bal, stats] = await Promise.all([
        billingService.getBalance().catch(() => null),
        billingService.getAdStats().catch(() => null),
      ]);
      if (bal?.credits != null) {
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: bal.credits }));
      }
      if (stats) setAdStats(stats);
      // The AdPlayer's own completion modal already shows the thank-you +
      // credits-awarded message, so we don't fire any extra celebration overlay.
      setShowAdPlayer(false);
    } catch (error) {
      console.error('Ad reward failed:', error);
      setShowAdPlayer(false);
    }
  };

  const getStoredUserId = () => {
    try {
      const stored = JSON.parse(localStorage.getItem('user') || '{}');
      const resolved = stored?._id || stored?.id || null;
      return resolved;
    } catch (e) {
      console.warn('[AdFlow] getStoredUserId failed to parse localStorage user', e);
      return null;
    }
  };

  const platformReward = isAndroidNative()
    ? config?.credits?.adRewardAndroid || 10
    : config?.credits?.adReward || 5;

  const referralBonus = config?.credits?.referralBonus || 10;

  // Pre-check the per-user AdMob cooldown before opening the ad, so the user
  // never watches one the server would reject (native Android only — web has no
  // ads and never reaches this card).
  const handleWatchClick = async () => {
    try {
      const stats = await billingService.getAdStats();
      if (stats?.cooldownRemainingMs > 0) {
        alert(
          t('billing.creditStore.adCooldown', { n: Math.ceil(stats.cooldownRemainingMs / 1000) })
        );
        return;
      }
    } catch {
      /* stats hiccup — don't block, let them try */
    }
    setShowAdPlayer(true);
  };

  const isPaid = entitlement && entitlement.tier !== 'free';
  const availableCredits = entitlement?.availableCredits ?? entitlement?.walletCredits ?? 0;
  // Only CV agents still have plans to buy. Job seekers pay as they go here: credits,
  // Aria call minutes and a per-CV download (weekly/monthly plans retired 2026-12-17).
  const isAgent = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}').role === 'agent';
    } catch {
      return false;
    }
  })();
  const downloadsUnlimited = !!entitlement?.downloads?.unlimited;
  const downloadPrice = !currency
    ? ''
    : currency === 'USD'
      ? formatUsd(DOWNLOAD_PASS.priceUsd)
      : formatNgn(DOWNLOAD_PASS.priceNgn);

  return (
    <AccountShell
      overlays={
        <PaymentTrustModal
          open={showTrustModal}
          onConfirm={confirmTrustModal}
          onClose={() => setShowTrustModal(false)}
        />
      }
    >
      <div className="min-h-full py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="max-w-5xl mx-auto space-y-12 relative z-10">
          {/* Header */}
          {/* No close button above this any more: the page sits inside the account shell,
              whose sidebar is the way out, so an X here closed nothing — it only stepped
              back one history entry. The pt-14 that cleared it on a phone went with it. */}
          <div className="text-center space-y-3 pt-2">
            <div className="flex justify-center">
              <AriaOrbit size={28} />
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              {t('billing.creditStore.title')}
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
              {t('billing.creditStore.subtitle')}
            </p>
          </div>

          {/* Currency Switcher Tab — NG or unresolved geo only; foreign
            visitors get the quiet "Paying from Nigeria?" escape hatch instead. */}
          {resolved && showToggle && (
            <div className="flex justify-center">
              <div className="bg-white dark:bg-slate-900 p-1 rounded-full flex gap-1 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setManualCurrency('NGN')}
                  className={`px-5 py-2 text-xs font-semibold rounded-full transition-all duration-300 flex items-center gap-1.5 ${
                    currency === 'NGN'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-md'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{t('billing.common.currencyNgn')}</span>
                  <span className="opacity-60 font-normal">
                    {t('billing.common.currencyNgnRegion')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setManualCurrency('USD')}
                  className={`px-5 py-2 text-xs font-semibold rounded-full transition-all duration-300 flex items-center gap-1.5 ${
                    currency === 'USD'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-md'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{t('billing.common.currencyUsd')}</span>
                  <span className="opacity-60 font-normal">
                    {t('billing.common.currencyUsdRegion')}
                  </span>
                </button>
              </div>
            </div>
          )}
          {resolved && !showToggle && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleNigeriaOverride}
                className="text-sm text-slate-500 hover:underline underline-offset-2"
              >
                {t('billing.common.payingFromNigeria')}
              </button>
            </div>
          )}
          {currency && (
            <p className="text-center text-xs text-slate-400 dark:text-slate-500 font-medium tracking-wide -mt-8">
              {currency === 'NGN'
                ? t('billing.upgrade.currencyNoteNgn')
                : t('billing.upgrade.currencyNoteUsd')}
            </p>
          )}

          {/* ── Balance hero ──────────────────────────────────────────────
            Anchors the page: how many credits you have + your current plan
            and CV downloads, all in one glance. */}
          {/* Duet-style (GENIUS, Dec 2026: this page still had the old look): one white
            card split down the middle, credits on one side and CV downloads on the other.
            No plan badge — monthly plans were removed on 2026-12-17, so "Free plan"
            described a choice nobody has any more. */}
          {entitlement && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 divide-x divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                <div className="p-5 sm:p-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                    {t('billing.creditStore.yourCredits')}
                  </p>
                  <p className="mt-2 font-heading text-4xl sm:text-5xl font-bold leading-none tabular-nums text-slate-900 dark:text-white">
                    {availableCredits}
                  </p>
                  {isPaid && (entitlement.planCredits ?? 0) >= 0 && (
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      {t('billing.creditStore.fromPlanWallet', {
                        plan: entitlement.planCredits ?? 0,
                        wallet: entitlement.walletCredits ?? 0,
                      })}
                    </p>
                  )}
                </div>

                <div className="p-5 sm:p-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                    {t('billing.creditStore.downloadsEyebrow')}
                  </p>
                  <p className="mt-2 font-heading text-4xl sm:text-5xl font-bold leading-none text-slate-900 dark:text-white">
                    {downloadsUnlimited
                      ? t('billing.creditStore.downloadsUnlimited')
                      : entitlement.downloads?.passRemaining || 0}
                  </p>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    {isPaid && entitlement.expiresAt
                      ? t('billing.creditStore.untilDate', {
                          date: new Date(entitlement.expiresAt).toLocaleDateString(),
                        })
                      : (entitlement.downloads?.passRemaining || 0) > 0
                        ? t('billing.downloadPasses.usedOf', {
                            used: summarizePasses(entitlement).used,
                            total: summarizePasses(entitlement).total,
                          })
                        : downloadPrice
                          ? t('billing.creditStore.downloadsPerCv', { price: downloadPrice })
                          : ''}
                  </p>
                </div>
              </div>
              {isAgent && (
                <button
                  onClick={() => navigate('/upgrade')}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 transition-colors dark:bg-white dark:text-slate-900"
                >
                  {isPaid
                    ? t('billing.creditStore.managePlan')
                    : t('billing.creditStore.seeAllPlans')}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* ══ ZONE 2 — Top up instantly ═══════════════════════════════ */}
          <section>
            <SectionHeading
              eyebrow={t('billing.common.oneTimePurchase')}
              title={t('billing.creditStore.topUpTitle')}
              subtitle={t('billing.creditStore.topUpSubtitle')}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              {CREDIT_PACKS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => buyCredits(p.id)}
                  disabled={!!buyingPack || !currency}
                  className={`relative flex items-center justify-between rounded-2xl border p-5 text-left transition-colors disabled:opacity-60 ${
                    p.best
                      ? 'border-slate-900 ring-1 ring-slate-900 dark:border-white dark:ring-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  {p.best && (
                    <span className="absolute -top-2.5 left-5 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                      {t('billing.common.bestValue')}
                    </span>
                  )}
                  <div>
                    <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                      {p.credits}{' '}
                      <span className="text-base font-semibold">
                        {t('billing.common.creditsUnit')}
                      </span>
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      {!currency ? (
                        <span className="inline-block h-3.5 w-20 rounded bg-slate-100 dark:bg-slate-800 animate-pulse align-middle" />
                      ) : currency === 'USD' ? (
                        t('billing.creditStore.perCreditUsd', {
                          n: (p.priceUsd / p.credits).toFixed(2),
                        })
                      ) : (
                        t('billing.creditStore.perCreditNgn', {
                          n: (p.priceNgn / p.credits).toFixed(1),
                        })
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">
                    {!currency ? (
                      <span className="inline-block h-4 w-14 rounded bg-white/20 animate-pulse" />
                    ) : buyingPack === p.id ? (
                      t('billing.common.starting')
                    ) : currency === 'USD' ? (
                      formatUsd(p.priceUsd)
                    ) : (
                      formatNgn(p.priceNgn)
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* ══ ZONE 2b — Aria call minutes ══════════════════════════════
              The spoken CV build. Talking to Aria has NO free taste, so everyone sent
              here from the Studio — every out-of-minutes card, every "get credits" — is
              coming for this row.

              Deliberately NOT behind any plan gate. The
              buyer is precisely the free student trying to get their first role out of
              their head — telling them to subscribe first would close the door at the
              moment it opened.
              Shown only while calls are on: with calls switched off there is nothing to
              spend minutes on. */}
          {callsOn && (
            <section>
              <SectionHeading
                eyebrow={t('billing.creditStore.ariaCallEyebrow')}
                title={t('billing.creditStore.ariaCallTitle')}
                subtitle={t('billing.creditStore.ariaCallSubtitle')}
              />
              <div className="grid sm:grid-cols-2 gap-4">
                {ARIA_CALL_PACKS.map((p) => {
                  const best = !!p.best;
                  const perMin = !currency
                    ? null
                    : currency === 'USD'
                      ? t('billing.upgrade.perMinUsd', { n: (p.priceUsd / p.minutes).toFixed(2) })
                      : t('billing.upgrade.perMinNgn', {
                          n: Math.round(p.priceNgn / p.minutes).toLocaleString(),
                        });
                  const { value, unit } = formatMinutesLabel(p.minutes, t);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => buyCredits(p.id)}
                      disabled={!!buyingPack || !currency}
                      className={`relative flex items-center justify-between rounded-2xl border p-5 text-left transition-colors disabled:opacity-60 ${
                        best
                          ? 'border-slate-900 ring-1 ring-slate-900 dark:border-white dark:ring-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      {best && (
                        <span className="absolute -top-2.5 left-5 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                          {t('billing.common.bestValue')}
                        </span>
                      )}
                      <div>
                        <p className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                          {value} <span className="text-base font-semibold">{unit}</span>
                        </p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                          {perMin ?? (
                            <span className="inline-block h-3.5 w-20 rounded bg-slate-100 dark:bg-slate-800 animate-pulse align-middle" />
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">
                        {!currency ? (
                          <span className="inline-block h-4 w-14 rounded bg-white/20 animate-pulse" />
                        ) : buyingPack === p.id ? (
                          t('billing.common.starting')
                        ) : currency === 'USD' ? (
                          formatUsd(p.priceUsd)
                        ) : (
                          formatNgn(p.priceNgn)
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <p className="text-center text-xs text-slate-400 dark:text-slate-500 max-w-lg mx-auto leading-relaxed">
            <Trans
              i18nKey="billing.common.paymentTrustNote"
              components={{
                mail: (
                  <a
                    href="mailto:careers@applyright.com.ng"
                    className="underline hover:no-underline"
                  />
                ),
              }}
            />
          </p>

          {/* ══ ZONE 1 — Earn free credits ══════════════════════════════ */}
          <section>
            <SectionHeading
              eyebrow={t('billing.creditStore.earnEyebrow')}
              title={t('billing.creditStore.earnTitle')}
              subtitle={t('billing.creditStore.earnSubtitle')}
            />
            <div className="grid md:grid-cols-2 gap-6">
              {/* Watch ad — NATIVE ANDROID ONLY. Web has no ads; the earn-credits
                surface on web is "Invite friends" + the paid top-up zones below. */}
              {isAndroidNative() && (
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 transition-shadow flex flex-col">
                  <div className="relative z-10 p-5 sm:p-7 flex flex-col flex-1">
                    <div className="flex items-start justify-between">
                      <div className="w-11 h-11 rounded-full bg-slate-900 flex items-center justify-center text-white">
                        <Play className="w-6 h-6 ml-0.5 fill-white" />
                      </div>
                      {adStats.streak > 0 && (
                        <div className="bg-orange-500 text-white text-xs font-bold px-2.5 py-1 rounded-lg shadow-sm flex items-center gap-1">
                          🔥 {t('billing.creditStore.streakDays', { n: adStats.streak })}
                        </div>
                      )}
                    </div>

                    <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-5">
                      {t('billing.creditStore.watchTitle')}
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-1">
                      <Trans
                        i18nKey="billing.creditStore.watchBody"
                        values={{ n: platformReward }}
                        components={{
                          b: <span className="font-bold text-slate-900 dark:text-slate-100" />,
                        }}
                      />
                    </p>

                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-4 text-sm text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-4 h-4 text-green-500" />{' '}
                        {t('billing.creditStore.instantReward')}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-4 h-4 text-green-500" />{' '}
                        {t('billing.creditStore.unlimitedDaily')}
                      </span>
                    </div>

                    <button onClick={handleWatchClick} className="mt-auto pt-6 w-full">
                      <span className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition-colors shadow-md">
                        <Zap className="w-5 h-5 fill-white" />
                        {t('billing.creditStore.watchCta', { n: platformReward })}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Invite friends */}
              <div
                className={`relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 transition-shadow flex flex-col ${!isAndroidNative() ? 'md:col-span-2' : ''}`}
              >
                <div className="relative z-10 p-5 sm:p-7 flex flex-col flex-1">
                  <div className="w-11 h-11 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-slate-100">
                    <Share2 className="w-6 h-6" />
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-5">
                    {t('billing.creditStore.inviteTitle')}
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                    <Trans
                      i18nKey="billing.creditStore.inviteBody"
                      values={{ n: referralBonus }}
                      components={{
                        b: <span className="font-bold text-slate-900 dark:text-slate-100" />,
                      }}
                    />
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-4 text-sm text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-green-500" />{' '}
                      {t('billing.creditStore.noLimitInvites')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-green-500" />{' '}
                      {t('billing.creditStore.creditsNeverExpire')}
                    </span>
                  </div>

                  <button onClick={() => setShowInviteModal(true)} className="mt-auto pt-6 w-full">
                    <span className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition-colors">
                      <Share2 className="w-5 h-5" />
                      {t('billing.creditStore.getInviteLink')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Info Footer */}
          <div className="text-center pt-4 border-t border-slate-200/60 dark:border-slate-700/60">
            <p className="text-sm text-slate-400 dark:text-slate-500">
              <Trans
                i18nKey="billing.creditStore.support"
                components={{
                  mail: (
                    <a
                      href="mailto:careers@applyright.com.ng"
                      className="underline hover:no-underline"
                    />
                  ),
                }}
              />
            </p>
          </div>
        </div>

        {/* Ad Player Modal — NATIVE ANDROID ONLY (web has no ads). */}
        {showAdPlayer && isAndroidNative() && (
          <AdPlayer
            userId={getStoredUserId()}
            onComplete={handleAdSuccess}
            onClose={() => setShowAdPlayer(false)}
          />
        )}

        {/* Invite Friend Modal */}
        <AnimatePresence>
          {showInviteModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowInviteModal(false)}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white dark:bg-slate-900 rounded-2xl p-8 max-w-md w-full relative overflow-hidden shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => setShowInviteModal(false)}
                  className="absolute top-4 right-4 p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                </button>

                <div className="text-center space-y-6">
                  <div className="w-16 h-16 bg-green-100 dark:bg-green-500/15 rounded-full flex items-center justify-center mx-auto">
                    <Share2 className="w-8 h-8 text-green-600 dark:text-green-300" />
                  </div>

                  <div>
                    <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {t('billing.creditStore.inviteModalTitle')}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-300 mt-2">
                      <Trans
                        i18nKey="billing.creditStore.inviteModalBody"
                        values={{ n: referralBonus }}
                        components={{ b: <b />, em: <span className="text-green-600 font-bold" /> }}
                      />
                    </p>
                  </div>

                  <div className="space-y-3">
                    {/* Referral Code */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        {t('billing.creditStore.yourReferralCode')}
                      </label>
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-center justify-between gap-4">
                        <div className="font-mono text-xl font-bold text-slate-800 dark:text-slate-200 tracking-wider">
                          {loadingCode
                            ? t('billing.creditStore.codeLoadingUpper')
                            : referralCode || t('billing.creditStore.codeError')}
                        </div>
                        <button
                          onClick={handleCopyCode}
                          disabled={loadingCode || !referralCode}
                          className={`${copySuccess === 'Copied!' ? 'bg-green-500 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'} px-4 py-2 rounded-lg text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                          {copySuccess === 'Copied!'
                            ? t('billing.creditStore.copied')
                            : t('billing.creditStore.copy')}
                        </button>
                      </div>
                    </div>

                    {/* Share Link */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        {t('billing.creditStore.orShareLink')}
                      </label>
                      <button
                        onClick={handleCopyLink}
                        disabled={loadingCode || !referralCode}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-center justify-between gap-4 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <div className="text-sm text-slate-700 dark:text-slate-300 font-medium truncate">
                          {loadingCode
                            ? t('billing.creditStore.linkLoading')
                            : `${window.location.origin}/register?ref=${referralCode}`}
                        </div>
                        <div
                          className={`${copySuccess === 'Link Copied!' ? 'bg-green-500 text-white' : 'bg-slate-900 text-white'} px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap`}
                        >
                          {copySuccess === 'Link Copied!'
                            ? t('billing.creditStore.linkCopied')
                            : t('billing.creditStore.copyLink')}
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400 dark:text-slate-500">
                    {t('billing.creditStore.creditsValidNote')}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AccountShell>
  );
};

export default CreditStore;
