import React from 'react';
import { billingService } from '../services';
import { primeEntitlement, readCachedEntitlement } from '../lib/entitlementCache';

// What the download button needs to know about CV download passes.
//
// The server's /billing/entitlement reports `downloads.passRemaining` plus, since the
// 5-pass bundle (2026-12-19), `passTotal` (the current run of passes) and `passUsed`.
// Older servers send only passRemaining; the total then falls back to what is left, so the
// label reads "0 of 3 used" rather than breaking.
export const summarizePasses = (entitlement) => {
  const dl = entitlement?.downloads || {};
  const unlimited = !!dl.unlimited;
  const remaining = Math.max(0, Number(dl.passRemaining) || 0);
  const total = Math.max(Number(dl.passTotal) || 0, remaining);
  const used = Math.max(0, total - remaining);
  return {
    loaded: !!entitlement,
    unlimited,
    remaining,
    total,
    used,
    // Show the count only when passes are what this download will spend.
    hasPasses: !unlimited && remaining > 0,
  };
};

// The entitlement, refreshed after every purchase and every download (both fire
// `entitlement_updated`). Starts from whatever the wallet already fetched this page load,
// so the count is usually on the button before this hook's own request returns.
export function useDownloadPasses() {
  const [entitlement, setEntitlement] = React.useState(() => readCachedEntitlement());

  React.useEffect(() => {
    if (!localStorage.getItem('token')) return undefined;
    let alive = true;
    const load = () =>
      billingService
        .getEntitlement()
        .then((data) => {
          if (!alive) return;
          setEntitlement(data);
          primeEntitlement(data);
        })
        .catch(() => {});
    load();
    window.addEventListener('entitlement_updated', load);
    return () => {
      alive = false;
      window.removeEventListener('entitlement_updated', load);
    };
  }, []);

  return summarizePasses(entitlement);
}

export default useDownloadPasses;
