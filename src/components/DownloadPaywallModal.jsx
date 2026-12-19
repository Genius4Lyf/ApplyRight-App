import React, { useState } from 'react';
import AriaLoader from './ui/AriaLoader';
import { createPortal } from 'react-dom';
import { useTranslation, Trans } from 'react-i18next';
import { Check, ShieldCheck, X } from 'lucide-react';
import billingService from '../services/billing.service';
import { toast } from 'sonner';
import { formatNgn, formatUsd, DOWNLOAD_PASS, DOWNLOAD_PACK, percentOff } from '../lib/plans';
import { stashCheckoutFormat } from '../lib/cvDownload';
import useBillingRegion from '../hooks/useBillingRegion';

// Shown when a download is blocked because the user has no pass left. Two ways to pay
// (owner's decision, 2026-12-19):
//   - one CV download: ₦200, shown against ₦500 struck through
//   - five CV passes: ₦1,000, shown against ₦2,500 struck through
// Both go through the Flutterwave hosted checkout and land in the same pass balance, so
// once someone owns passes the download button spends them directly and this never opens.
//
// The bundle has no dollar price yet, so a USD payer sees the single download only.
//
// Duet-clean (GENIUS, Dec 2026): a bottom sheet on the phone, a plain white card on wider
// screens, the two choices as grouped rows, no grey panels.
//
// `returnPath`: where checkout comes back to, when that is not the page this modal is on.
// The CV Studio can be open inside Aria Studio on a phone, and the auto-download on return
// lives on the Studio's own page, /resume/:id.

const money = (n) => (Number.isInteger(n) ? formatUsd(n) : `$${Number(n).toFixed(2)}`);

const DownloadPaywallModal = ({ open, onClose, templateId, format = 'pdf', returnPath }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  // The bundle is the better deal, so it starts selected.
  const [choice, setChoice] = useState(DOWNLOAD_PACK.id);
  const { currency: regionCurrency, showToggle, resolved, overrideToNigeria } = useBillingRegion();
  // The user's explicit toggle pick, if any — takes priority over the resolved
  // region. Derived (not effect-synced): null before resolve means the price
  // renders as a skeleton instead of possibly snapping currency mid-load.
  const [manualCurrency, setManualCurrency] = useState(null);
  const currency = manualCurrency ?? (resolved ? regionCurrency : null);

  const handleNigeriaOverride = () => {
    overrideToNigeria();
    setManualCurrency('NGN');
  };

  if (!open) return null;

  const priceReady = currency != null;
  const isUsd = currency === 'USD';
  // No dollar price for the bundle yet: in USD the single download is the only option.
  const options = isUsd ? [DOWNLOAD_PASS] : [DOWNLOAD_PACK, DOWNLOAD_PASS];
  const selected = options.find((o) => o.id === choice) || options[0];

  const priceOf = (item) => (isUsd ? money(item.priceUsd) : formatNgn(item.priceNgn));
  // Struck-through "was" price: naira only, because only naira has a list price.
  const wasOf = (item) => (!isUsd && item.listPriceNgn ? formatNgn(item.listPriceNgn) : null);

  const buy = async () => {
    setLoading(true);
    try {
      // Stash where we are so BillingReturn sends the user back to this exact CV
      // page (with ?paid=1) after paying, instead of the dashboard. The download
      // page auto-fires the download on return, which spends the first pass, so the
      // file arrives without a second tap.
      //
      // The FORMAT rides along for the same reason the template id does: checkout is a
      // full page navigation, so nothing in memory survives it. Without this the return
      // always fired the PDF, and a pass bought to get a Word file was spent on a PDF —
      // the backend charges a download unit per request, in either format.
      try {
        localStorage.setItem('arPostCheckout', returnPath || window.location.pathname);
        localStorage.setItem('arCheckoutIntent', 'download');
        localStorage.setItem('arCheckoutOrigin', window.location.pathname);
        stashCheckoutFormat(format);
        if (templateId) localStorage.setItem('arCheckoutTemplateId', templateId);
      } catch {
        /* non-fatal — falls back to the dashboard */
      }
      const { link } = await billingService.checkout(selected.id, currency);
      if (!link) throw new Error('No link');
      window.location.href = link; // hosted checkout; returns to /billing/return
    } catch (e) {
      console.error(e);
      toast.error(t('billing.common.checkoutFailed'));
      setLoading(false);
    }
  };

  const currencyPill = (code, label) => (
    <button
      type="button"
      onClick={() => setManualCurrency(code)}
      className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
        currency === code
          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
          : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      {label}
    </button>
  );

  const was = priceReady ? wasOf(selected) : null;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="download-paywall-title"
        className="relative w-full rounded-t-3xl sm:max-w-sm bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-xl dark:bg-slate-900 sm:rounded-3xl sm:pb-5 sm:pt-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label={t('common.close')}
        >
          <X className="h-5 w-5" />
        </button>

        <h3
          id="download-paywall-title"
          className="pr-8 text-[19px] font-semibold tracking-tight text-slate-900 dark:text-white"
        >
          {t('billing.downloadPaywall.sheetTitle')}
        </h3>
        <p className="mt-1 text-[14px] leading-snug text-slate-500 dark:text-slate-400">
          {t('billing.downloadPaywall.sheetSubtitle')}
        </p>

        {/* Currency toggle — NG or unresolved geo only; foreign visitors get
            the quiet "Paying from Nigeria?" escape hatch instead. */}
        {resolved && showToggle && (
          <div className="mt-4 flex w-fit gap-1 rounded-full border border-slate-200 p-1 dark:border-slate-700">
            {currencyPill('NGN', t('billing.common.currencyNgn'))}
            {currencyPill('USD', t('billing.common.currencyUsd'))}
          </div>
        )}

        {/* The choices, as one grouped card of rows. */}
        <div
          role="radiogroup"
          aria-label={t('billing.downloadPaywall.sheetTitle')}
          className="mt-4 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700"
        >
          {options.map((item, i) => {
            const isSelected = item.id === selected.id;
            const isPack = item.id === DOWNLOAD_PACK.id;
            const off = percentOff(item);
            const hint = isUsd
              ? null
              : isPack
                ? t('billing.downloadPaywall.packHint', {
                    each: formatNgn(item.priceNgn / item.passes),
                    off,
                  })
                : t('billing.downloadPaywall.singleHint', { off });
            const itemWas = priceReady ? wasOf(item) : null;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setChoice(item.id)}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5 ${
                  i > 0 ? 'border-t border-slate-100 dark:border-slate-800' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[16px] font-medium text-slate-900 dark:text-white sm:text-[15px]">
                      {isPack
                        ? t('billing.downloadPaywall.packLabel')
                        : t('billing.downloadPaywall.singleLabel')}
                    </span>
                    {isPack && (
                      <span className="rounded-full border border-slate-200 px-2 py-px text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                        {t('billing.common.bestValue')}
                      </span>
                    )}
                  </span>
                  {hint && (
                    <span className="mt-0.5 block text-[13px] text-slate-500 dark:text-slate-400">
                      {hint}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  {priceReady ? (
                    <>
                      {itemWas && (
                        <span className="block text-[12px] tabular-nums text-slate-400 line-through dark:text-slate-500">
                          <span className="sr-only">
                            {t('billing.downloadPaywall.wasPrice', { price: itemWas })}
                          </span>
                          <span aria-hidden="true">{itemWas}</span>
                        </span>
                      )}
                      <span className="block text-[16px] font-semibold tabular-nums text-slate-900 dark:text-white">
                        {priceOf(item)}
                      </span>
                    </>
                  ) : (
                    <span className="inline-block h-4 w-12 animate-pulse rounded bg-slate-100 align-middle dark:bg-slate-800" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-[13px] leading-snug text-slate-500 dark:text-slate-400">
          {selected.passes > 1
            ? t('billing.downloadPaywall.passesNote')
            : t('billing.downloadPaywall.whyLine')}
        </p>

        {resolved && !showToggle && (
          <button
            type="button"
            onClick={handleNigeriaOverride}
            className="mt-2 text-[13px] text-slate-500 underline-offset-2 hover:underline"
          >
            {t('billing.common.payingFromNigeria')}
          </button>
        )}

        {/* Pay button: the real price, with the old one struck through beside it. */}
        <button
          onClick={buy}
          disabled={loading || !priceReady}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[15px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-70 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
        >
          {loading || !priceReady ? (
            <AriaLoader inline tone="mono" size={16} label={t('billing.common.starting')} />
          ) : (
            <>
              <span>{t('billing.downloadPaywall.payLead')}</span>
              {was && (
                <span className="font-normal text-white/50 line-through dark:text-slate-900/40">
                  <span className="sr-only">
                    {t('billing.downloadPaywall.wasPrice', { price: was })}
                  </span>
                  <span aria-hidden="true">{was}</span>
                </span>
              )}
              <span className="tabular-nums">{priceOf(selected)}</span>
            </>
          )}
        </button>

        <div className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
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
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DownloadPaywallModal;
