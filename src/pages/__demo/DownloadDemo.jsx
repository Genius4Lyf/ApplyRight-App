import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, Download, FileText, FileType, PenLine } from 'lucide-react';
import DownloadPaywallModal from '../../components/DownloadPaywallModal';
import DownloadPassPill, { DownloadPassHeader } from '../../components/DownloadPassPill';
import { summarizePasses } from '../../hooks/useDownloadPasses';

// SCREENSHOT HARNESS ONLY — never merged. Renders the CV page's phone action bar with the
// real pass pill, sheet header and pay sheet, from query params, so the states can be shown
// without an account: ?view=pay | pill | sheet & used= & total=
const DownloadDemo = () => {
  const [params] = useSearchParams();
  const view = params.get('view') || 'pay';
  const total = Number(params.get('total') || 5);
  const used = Number(params.get('used') || 0);
  const passes =
    view === 'pay'
      ? summarizePasses({ downloads: { passRemaining: 0 } })
      : summarizePasses({ downloads: { passRemaining: total - used, passTotal: total } });

  return (
    <div className="min-h-screen bg-white">
      {/* Hide the Netlify preview toolbar so screenshots show only the app. */}
      <style>{`iframe { display: none !important; }`}</style>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <span className="text-[15px] font-semibold text-slate-900">Adaeze Okafor · CV</span>
      </div>
      <div className="mx-auto mt-5 w-[86%] rounded-md border border-slate-200 p-5 shadow-sm">
        <p className="font-heading text-xl font-bold text-slate-900">Adaeze Okafor</p>
        <p className="text-xs text-slate-500">Graduate Mechanical Engineer · Port Harcourt</p>
        {[...Array(5)].map((_, i) => (
          <div key={i} className="mt-4">
            <div className="h-2.5 w-1/3 rounded bg-slate-200" />
            <div className="mt-2 h-2 w-full rounded bg-slate-100" />
            <div className="mt-1.5 h-2 w-11/12 rounded bg-slate-100" />
            <div className="mt-1.5 h-2 w-4/5 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      {view === 'sheet' && (
        <>
          <div className="fixed inset-0 z-50 bg-black/40" aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-slate-200 bg-white pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_20px_rgba(0,0,0,0.15)]">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300" />
            <DownloadPassHeader passes={passes} sheet />
            <div className="flex w-full items-center gap-3 px-5 py-3.5 text-sm text-slate-700">
              <FileText className="h-5 w-5 shrink-0 text-rose-500" />
              <span>Download PDF</span>
            </div>
            <div className="flex w-full items-center gap-3 px-5 py-3.5 text-sm text-slate-700">
              <FileType className="h-5 w-5 shrink-0 text-blue-600" />
              <span>Download Word (.docx)</span>
            </div>
          </div>
        </>
      )}

      <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center gap-2 border-t border-slate-200 bg-white px-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-4px_20px_rgba(0,0,0,0.1)]">
        <button
          type="button"
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"
        >
          <Download className="h-4 w-4" />
          <span>Download CV</span>
          <DownloadPassPill passes={passes} />
          {view === 'sheet' ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
        >
          <PenLine className="h-4 w-4" /> Edit
        </button>
      </div>

      <DownloadPaywallModal open={view === 'pay'} onClose={() => {}} templateId="ats-clean" />
    </div>
  );
};

export default DownloadDemo;
