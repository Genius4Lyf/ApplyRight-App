import React, { useCallback, useEffect, useState } from 'react';
import AriaLoader from '../components/ui/AriaLoader';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, XCircle, Loader2 } from 'lucide-react';
import AriaStarMark from '../components/AriaStarMark';
import billingService from '../services/billing.service';
import { toast } from 'sonner';
import { SEEKER_HOME } from '../lib/home';

// Flutterwave redirects here after hosted checkout with query params:
//   ?status=successful|cancelled&tx_ref=AR-...&transaction_id=123456
// We verify server-side (the webhook may not have landed yet) and reflect the
// new entitlement, then send the user back to the dashboard.
const BillingReturn = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const [state, setState] = useState('verifying'); // verifying | success | failed

  // Where to send the user after a successful payment. A flow that stashed a path
  // (e.g. the live-interview Practice Pass) returns there with ?paid=1 so the page
  // can pick up + auto-start; everything else lands on the dashboard. Read once.
  const [returnTo] = useState(() => {
    try {
      return localStorage.getItem('arPostCheckout') || null;
    } catch {
      return null;
    }
  });
  // What kind of purchase this was, so we can tailor the copy (a CV-download pass
  // reads very differently from a subscription or interview minutes). Read once.
  const [intent] = useState(() => {
    try {
      return localStorage.getItem('arCheckoutIntent') || null;
    } catch {
      return null;
    }
  });
  const isDownloadReturn = intent === 'download';
  // Where to send the user after a FAILED/cancelled payment — the exact page the
  // checkout was started from, stashed at every checkout call site. Separate from
  // `returnTo` above (which is deliberately unset for some success flows). Read once.
  const [failedReturnTo] = useState(() => {
    try {
      return localStorage.getItem('arCheckoutOrigin') || null;
    } catch {
      return null;
    }
  });

  const successPath = (() => {
    if (!returnTo) return SEEKER_HOME;
    const hashIndex = returnTo.indexOf('#');
    const pathAndQuery = hashIndex === -1 ? returnTo : returnTo.slice(0, hashIndex);
    const hash = hashIndex === -1 ? '' : returnTo.slice(hashIndex);
    const separator = pathAndQuery.includes('?') ? '&' : '?';
    return `${pathAndQuery}${separator}paid=1${hash}`;
  })();
  const isWorkspaceReturn =
    !!returnTo && (returnTo.startsWith('/cv-builder/') || returnTo.startsWith('/aria-studio'));
  const goToSuccess = useCallback(() => {
    try {
      localStorage.removeItem('arPostCheckout');
      localStorage.removeItem('arCheckoutIntent');
      localStorage.removeItem('arCheckoutOrigin');
    } catch {
      /* non-fatal */
    }
    navigate(successPath);
  }, [navigate, successPath]);

  useEffect(() => {
    const status = params.get('status');
    const txRef = params.get('tx_ref');
    const transactionId = params.get('transaction_id');

    if (status === 'cancelled' || !txRef) {
      setState('failed');
      return;
    }

    let cancelled = false;
    (async () => {
      const result = await billingService.pollVerifyUntilSettled({ txRef, transactionId });
      if (cancelled) return;

      if (result?.status === 'successful') {
        // Reflect new tier/plan in the stored user so gated UI updates immediately.
        try {
          const stored = JSON.parse(localStorage.getItem('user') || '{}');
          if (result.entitlement) {
            stored.tier = result.entitlement.tier;
            stored.plan = result.entitlement.plan || stored.plan;
            localStorage.setItem('user', JSON.stringify(stored));
            window.dispatchEvent(new Event('credit_updated'));
            window.dispatchEvent(new Event('entitlement_updated'));
          }
        } catch {
          /* non-fatal */
        }

        // A paid CV download returns straight to CV Studio. Studio owns the file
        // handoff and waits for its rendered preview before starting the download.
        if (isDownloadReturn) {
          goToSuccess();
          return;
        }

        setState('success');
        toast.success(t('billing.return.toastPlan'));
        setTimeout(goToSuccess, 2200);
      } else {
        setState('failed');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [params, goToSuccess, isDownloadReturn, t]);

  return (
    // Same quiet look as the rest of the app (GENIUS, Dec 2026): a white page and one
    // bordered card, no grey backdrop and no heavy shadow.
    <div className="ar-page min-h-screen bg-white dark:bg-slate-950 flex items-center justify-center px-4">
      <div className="ar-pay-card w-full max-w-[400px] overflow-hidden rounded-[28px] border border-slate-200 bg-white text-center shadow-[0_18px_50px_-24px_rgba(15,23,42,0.35)] dark:border-slate-700 dark:bg-slate-800">
        {state === 'verifying' && (
          <div className="p-7">
            <AriaLoader
              inline
              size={48}
              label={t('billing.return.verifyingTitle')}
              className="mb-4"
            />
            <h1 className="font-heading text-2xl font-bold text-slate-900 dark:text-slate-100">
              {t('billing.return.verifyingTitle')}
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('billing.return.verifyingBody')}
            </p>
          </div>
        )}

        {state === 'success' && (
          <>
            {/* A small celebration: the landing page's night sky with its shapes and
                ARIA's mark, then the news in one line and one button. */}
            <div className="ar-celebrate relative flex h-36 items-center justify-center">
              <span className="relative">
                <AriaStarMark size={64} fixed />
                <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#0d1728] shadow-md">
                  <Check className="h-4 w-4" strokeWidth={3} />
                </span>
              </span>
            </div>
            <div className="px-7 pb-7 pt-6">
              <h1 className="font-heading text-[28px] font-bold leading-tight text-slate-900 dark:text-white">
                {t('billing.return.successTitle')}
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
                {isDownloadReturn
                  ? t('billing.return.successDownload')
                  : t('billing.return.successPlan')}
              </p>
              <button
                onClick={goToSuccess}
                className="mt-6 h-12 w-full rounded-full bg-slate-900 text-[16px] font-semibold text-white transition-transform active:scale-[0.98] dark:bg-white dark:text-slate-900"
              >
                {isDownloadReturn
                  ? t('billing.return.ctaDownload')
                  : isWorkspaceReturn
                    ? t('billing.return.backToOrigin')
                    : t('billing.return.ctaDashboard')}
              </button>
            </div>
          </>
        )}

        {state === 'failed' && (
          <div className="p-7">
            <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full text-rose-600 dark:text-rose-400">
              <XCircle className="h-7 w-7" />
            </span>
            <h1 className="font-heading text-2xl font-bold text-slate-900 dark:text-slate-100">
              {t('billing.return.failedTitle')}
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('billing.return.failedBody')}
            </p>
            <button
              onClick={() => {
                try {
                  localStorage.removeItem('arCheckoutOrigin');
                  localStorage.removeItem('arCheckoutTemplateId');
                  localStorage.removeItem('arCheckoutFormat');
                } catch {
                  /* non-fatal */
                }
                navigate(failedReturnTo || '/upgrade');
              }}
              className="mt-6 h-12 w-full rounded-full bg-slate-900 text-[16px] font-semibold text-white transition-transform active:scale-[0.98] dark:bg-white dark:text-slate-900"
            >
              {failedReturnTo ? t('billing.return.backToOrigin') : t('billing.return.backToPlans')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default BillingReturn;
