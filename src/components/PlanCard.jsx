import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, CalendarClock, ChevronRight, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { billingService } from '../services';
import AriaOrbit from './cv/AriaOrbit';

/**
 * "My Plan" entitlements card (Phase 1 of the Profile → Account Hub).
 *
 * Single place a user can see everything they've paid for: active plan + expiry,
 * live-interview minutes, CV download passes, and spendable AI credits. Reads the
 * existing GET /billing/entitlement (no new endpoint) which already returns the
 * effective tier with lazy expiry applied, so an expired subscription correctly
 * reads as Free here.
 */

const TIER_BADGE = {
  pro: { label: 'PREMIUM' },
  plus: { label: 'PRO' },
};

// "2026-06-29T..." -> "29 Jun 2026"
const formatDate = (iso) => {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return null;
  }
};

// Whole days from now until `iso` (>= 0). Used for the "expires in N days" hint.
const daysUntil = (iso) => {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  return ms <= 0 ? 0 : Math.ceil(ms / (24 * 60 * 60 * 1000));
};

const EntitlementRow = ({ icon, iconClasses, label, value, sub, cta, onCta }) => {
  const iconNode = React.isValidElement(icon)
    ? icon
    : React.createElement(icon, { className: 'w-4 h-4' });
  return (
    <div className="flex items-center gap-3 py-3">
      <div
        className={`w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 ${iconClasses}`}
      >
        {iconNode}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</div>
        {sub && <div className="text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
      </div>
      <div className="text-right shrink-0">
        <div className="font-heading text-lg font-bold leading-tight text-slate-900 dark:text-slate-100">
          {value}
        </div>
        {cta && (
          <button
            type="button"
            onClick={onCta}
            className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            {cta}
          </button>
        )}
      </div>
    </div>
  );
};

const PlanCard = () => {
  const navigate = useNavigate();
  const [ent, setEnt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [buyingPass, setBuyingPass] = useState(false);

  // One-off single-download pass via the Flutterwave hosted checkout — same
  // flow as DownloadPaywallModal. Redirects out; returns to /billing/return.
  const buyDownloadPass = async () => {
    setBuyingPass(true);
    try {
      localStorage.setItem('arCheckoutOrigin', window.location.pathname);
      const { link } = await billingService.checkout('download_single');
      if (!link) throw new Error('No checkout link');
      window.location.href = link;
    } catch (err) {
      console.error('Pass checkout failed', err);
      toast.error('Could not start checkout. Please try again.');
      setBuyingPass(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await billingService.getEntitlement();
        if (alive) setEnt(data);
      } catch (err) {
        console.error('Failed to load entitlement', err);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 animate-pulse">
        <div className="h-24 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4" />
        <div className="space-y-3">
          <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg" />
          <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg" />
          <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg" />
        </div>
      </div>
    );
  }

  // Defensive defaults so the card still renders if the request failed.
  const tier = ent?.tier || 'free';
  const isPaid = tier !== 'free';
  const badge = TIER_BADGE[tier];

  const planName = isPaid ? ent?.planLabel || 'Active plan' : 'Free plan';
  const expiresAt = formatDate(ent?.expiresAt);
  const daysLeft = daysUntil(ent?.expiresAt);
  const expiringSoon = isPaid && daysLeft !== null && daysLeft <= 5;

  // Only CV agents still have plans to buy. Job seekers pay as they go (credits +
  // pay per CV download); their weekly/monthly plans were retired on 2026-12-17.
  const isAgent = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}').role === 'agent';
    } catch {
      return false;
    }
  })();

  // Downloads: paid = unlimited; otherwise show purchased single-download passes.
  const downloadsUnlimited = ent?.downloads?.unlimited;
  const passes = ent?.downloads?.passRemaining || 0;
  const downloadsLabel = downloadsUnlimited
    ? 'Unlimited'
    : `${passes} pass${passes === 1 ? '' : 'es'}`;

  // Credits: total spendable = plan allowance + persistent wallet.
  const credits = ent?.availableCredits ?? ent?.walletCredits ?? 0;
  const planCredits = ent?.planCredits || 0;
  const walletCredits = ent?.walletCredits || 0;
  const creditsSub =
    isPaid && planCredits > 0 ? `${planCredits} plan + ${walletCredits} wallet` : 'Top up any time';

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Header: plan identity + expiry. White, like the rest of the app (GENIUS,
          Dec 2026: no navy hero, no "Free plan" tag). Job seekers on pay as you go
          see what they have; only paid plans and agents get a plan name. */}
      <div className="px-5 pt-5 pb-1">
        <div>
          <div className="flex items-center justify-between mb-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {isPaid || isAgent ? 'Your plan' : 'Pay as you go'}
            </span>
            {badge && (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200">
                <AriaOrbit size={12} tone="mono" /> {badge.label}
              </span>
            )}
          </div>

          {(isPaid || isAgent) && (
            <div className="flex items-baseline gap-2">
              <span className="font-heading text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {planName}
              </span>
            </div>
          )}

          {isPaid ? (
            expiresAt && (
              <div
                className={`flex items-center gap-1.5 mt-2 text-xs font-medium ${
                  expiringSoon ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                {daysLeft === 0
                  ? 'Expires today'
                  : `Expires ${expiresAt}${expiringSoon ? ` · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left` : ''}`}
              </div>
            )
          ) : (
            <p className="text-[15px] sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              {isAgent
                ? 'Pick an agent plan to create CVs for your clients.'
                : 'Buy credits when you need them and pay per CV download.'}
            </p>
          )}
        </div>
      </div>

      {/* Entitlement rows */}
      <div className="px-5 divide-y divide-slate-100 dark:divide-slate-800">
        <EntitlementRow
          icon={<AriaOrbit size={18} />}
          iconClasses="bg-white dark:bg-slate-900"
          label="AI credits"
          sub={creditsSub}
          value={credits}
          cta="Buy credits"
          onCta={() => navigate('/credits')}
        />
        <EntitlementRow
          icon={downloadsUnlimited ? ShieldCheck : Download}
          iconClasses="bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200"
          label="CV downloads"
          sub={downloadsUnlimited ? 'Included with your plan' : 'Clean, ready-to-send PDF'}
          value={downloadsLabel}
          cta={downloadsUnlimited ? null : buyingPass ? 'Starting…' : 'Buy a pass'}
          onCta={buyDownloadPass}
        />
      </div>

      {/* Primary CTA */}
      <div className="p-5 pt-3">
        <button
          type="button"
          onClick={() => navigate(isAgent ? '/upgrade' : '/credits')}
          className="w-full h-11 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all transform active:scale-[0.98] bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900"
        >
          {isAgent ? (isPaid ? 'Manage plan' : 'See agent plans') : 'Buy credits'}
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default PlanCard;
