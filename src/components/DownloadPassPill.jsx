import React from 'react';
import { useTranslation } from 'react-i18next';
import { Ticket } from 'lucide-react';

// The pass count, where the user downloads (GENIUS, 2026-12-19): once someone has bought
// passes, the Download button itself says how many they have used, and downloading spends
// one with no paywall in between. Nothing shows for unlimited plans or for users with no
// passes; for them the paywall still opens on the first tap, as before.
//
// `passes` is useDownloadPasses()'s summary.

// Sits inside the dark Download button, so it is a soft white chip on navy (and the
// reverse in dark mode, where the button turns white).
const DownloadPassPill = ({ passes }) => {
  const { t } = useTranslation();
  if (!passes?.hasPasses) return null;
  return (
    <span
      data-testid="download-pass-pill"
      className="ml-0.5 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white dark:bg-slate-900/10 dark:text-slate-900"
    >
      {t('billing.downloadPasses.usedOf', { used: passes.used, total: passes.total })}
    </span>
  );
};

// The first line of the Download menu (desktop) and sheet (phone): what the user has, and
// that this download will spend one of them.
export const DownloadPassHeader = ({ passes, sheet = false }) => {
  const { t } = useTranslation();
  if (!passes?.hasPasses) return null;
  return (
    <div
      data-testid="download-pass-header"
      className={`flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 ${
        sheet ? 'mb-1 px-5 pb-3 pt-1' : 'px-3 pb-2.5 pt-1.5'
      }`}
    >
      <Ticket aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-slate-900 dark:text-white">
          {t('billing.downloadPasses.sheetHeading')}
        </p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">
          {t('billing.downloadPasses.usesOne')}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
          {t('billing.downloadPasses.usedOf', { used: passes.used, total: passes.total })}
        </p>
        <p className="text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
          {t('billing.downloadPasses.passLeft', { count: passes.remaining })}
        </p>
      </div>
    </div>
  );
};

export default DownloadPassPill;
