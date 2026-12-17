import React, { useState, useEffect } from 'react';
import { Crown, ArrowLeft } from 'lucide-react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import AccountShell from '../components/workspace/AccountShell';
import TierCard from '../components/pricing/TierCard';
import PaymentTrustModal from '../components/PaymentTrustModal';
import { hasSeenPaymentNotice, markPaymentNoticeSeen } from '../lib/paymentTrust';
import billingService from '../services/billing.service';
import { AGENT_TIERS } from '../lib/plans';
import { toast } from 'sonner';
import useBillingRegion from '../hooks/useBillingRegion';

const Upgrade = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [entitlement, setEntitlement] = useState(null);
  const [loadingId, setLoadingId] = useState(null);
  const { currency: regionCurrency, showToggle, resolved, overrideToNigeria } = useBillingRegion();
  // The user's explicit toggle pick, if any — takes priority over the resolved
  // region. Derived (not effect-synced): null before resolve means prices
  // render as a skeleton instead of possibly snapping currency mid-load.
  const [manualCurrency, setManualCurrency] = useState(null);
  const currency = manualCurrency ?? (resolved ? regionCurrency : null);
  const [showTrustModal, setShowTrustModal] = useState(false);
  const [pendingPlanId, setPendingPlanId] = useState(null);
  // Only CV agents have plans now. Job seekers no longer have a weekly/monthly
  // plan to buy (retired 2026-12-17) — they pay as they go in the credit store,
  // so this page sends them there (see the redirect just before render).
  const role = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}').role;
    } catch {
      return undefined;
    }
  })();
  const audience = role === 'agent' ? 'agent' : 'seeker';
  const activeTiers = AGENT_TIERS;

  const cardProps = (tier) => ({
    tier,
    currency,
    current: currentPlanId === tier.id,
    disabled: false,
    loading: loadingId === tier.id,
    ctaLabel: t('billing.common.choosePlan', { plan: t(tier.labelKey) }),
    onCta: () => startCheckout(tier.id),
  });

  useEffect(() => {
    billingService
      .getEntitlement()
      .then(setEntitlement)
      .catch(() => setEntitlement(null));
  }, []);

  const handleNigeriaOverride = () => {
    overrideToNigeria();
    setManualCurrency('NGN');
  };

  const proceedToCheckout = async (planId) => {
    setLoadingId(planId);
    try {
      localStorage.setItem('arCheckoutOrigin', window.location.pathname);
      const { link } = await billingService.checkout(planId, currency);
      if (!link) throw new Error('No payment link');
      // Hand off to Flutterwave's hosted checkout.
      window.location.href = link;
    } catch (error) {
      console.error(error);
      const code = error?.response?.data?.code;
      toast.error(
        code === 'FLW_UNAVAILABLE'
          ? t('billing.upgrade.paymentsUnavailable')
          : t('billing.common.checkoutFailed')
      );
      setLoadingId(null);
    }
  };

  const startCheckout = (planId) => {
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

  const currentPlanId = entitlement?.tier !== 'free' ? entitlement?.planId : null;

  // Job seekers buy credits and pay per CV in the credit store — no plans here.
  if (audience !== 'agent') return <Navigate to="/credits" replace />;

  return (
    // The account app shell (no navbar) — see AccountShell. The trust modal goes in
    // `overlays` so it sits OUTSIDE the scrolling pane, the way WorkspaceShell intends:
    // it is viewport-fixed, and a fixed element inside a scroller is one transform away
    // from being clipped by it.
    <AccountShell
      overlays={
        <PaymentTrustModal
          open={showTrustModal}
          onConfirm={confirmTrustModal}
          onClose={() => setShowTrustModal(false)}
        />
      }
    >
      <div className="py-12 px-4">
        <div className="max-w-6xl mx-auto">
          <button
            onClick={() => navigate(-1)}
            className="mb-6 p-2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 rounded-full transition-colors flex items-center gap-2"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-sm font-medium">{t('common.back')}</span>
          </button>

          <div className="text-center mb-6">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              {t('billing.common.agentHeading')}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              <Trans i18nKey="billing.common.agentSubcopy" components={{ strong: <strong /> }} />
            </p>
          </div>

          {entitlement && (
            <div className="text-center mb-8 text-xs sm:text-sm text-slate-400 dark:text-slate-500 tracking-wide">
              {entitlement.tier === 'free' ? (
                <span>{t('billing.upgrade.statusAgentNone')}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                  <Crown className="w-4 h-4" />{' '}
                  {t('billing.upgrade.statusActive', {
                    plan: entitlement.planId,
                    n: entitlement.availableCredits ?? 0,
                  })}
                  {entitlement.expiresAt
                    ? ` ${t('billing.upgrade.statusExpires', {
                        date: new Date(entitlement.expiresAt).toLocaleDateString(),
                      })}`
                    : ''}
                </span>
              )}
            </div>
          )}

          {/* Currency Switcher Tab — NG or unresolved geo only; foreign
              visitors get the quiet "Paying from Nigeria?" escape hatch instead. */}
          {resolved && showToggle && (
            <div className="flex justify-center mb-10">
              <div className="bg-slate-100 dark:bg-slate-900/80 p-1 rounded-full flex gap-1 border border-slate-200/50 dark:border-slate-700/50 shadow-inner">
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
            <div className="flex justify-center mb-10">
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
            <p className="text-center text-xs text-slate-400 dark:text-slate-500 -mt-8 mb-10 font-medium tracking-wide">
              {currency === 'NGN'
                ? t('billing.upgrade.currencyNoteNgn')
                : t('billing.upgrade.currencyNoteUsd')}
            </p>
          )}

          {/* Agent plans — a 3-up grid. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch pt-3">
            {activeTiers.map((tier) => (
              <TierCard key={tier.id} {...cardProps(tier)} />
            ))}
          </div>

          <p className="text-center text-xs text-slate-400 dark:text-slate-500 max-w-lg mx-auto leading-relaxed mt-4">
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

          <p className="text-center text-xs text-slate-400 mt-10">
            {t('billing.upgrade.footerNote')}
          </p>
        </div>
      </div>
    </AccountShell>
  );
};

export default Upgrade;
