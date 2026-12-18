import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import PinnedEntryCard from '../components/ariaStudio/PinnedEntryCard';
import AriaMessageText from '../components/cv/AriaMessageText';
import AriaCard from '../components/ariaStudio/AriaCard';

// SCREENSHOT HARNESS — sample data only, never merged. Lets the build room, its edit
// state and the bullet rows be photographed on a deploy preview without signing in or
// spending ARIA credits.
const ROLE = {
  _sortId: 'demo-1',
  entryType: 'employment',
  title: 'Accounting Intern',
  company: 'SLB',
  startDate: 'March 2022',
  endDate: 'March 2026',
  isCurrent: false,
  description: '',
};
const DONE_ROLE = {
  ...ROLE,
  description:
    '• Reconciled 40 vendor accounts every month with zero carry-over errors\n• Cut month-end close from 6 days to 4 by building a shared checklist\n• Prepared weekly cash reports for the finance manager',
};
const PROJECT = {
  _sortId: 'demo-2',
  title: 'Campus budget tracker',
  link: 'github.com/sample/budget',
  description: '',
};
const STARTERS = `Here are a few ways to put it. Tap copy on the one that fits, then fill in the blank:

- "I reconciled ___ vendor accounts every month."
- "I cut month-end close from 6 days to 4 by building a shared checklist."
- "I prepared weekly cash reports for the finance manager."`;
const PICKS = [
  'Reconciled 40 vendor accounts every month with zero carry-over errors.',
  'Cut month-end close from 6 days to 4 by building a shared team checklist.',
  'Prepared weekly cash-flow reports used by the finance manager.',
  'Trained 3 new interns on the expense approval process.',
];

const BuildRoomDemo = () => {
  const { t } = useTranslation();
  const view = new URLSearchParams(window.location.search).get('view') || 'partial';
  const [picked, setPicked] = useState(new Set([0, 1, 2]));
  const noop = () => {};
  const save = async () => ({ ok: true });

  if (view === 'partial' || view === 'complete' || view === 'project') {
    const entry = view === 'partial' ? ROLE : view === 'complete' ? DONE_ROLE : PROJECT;
    return (
      <div className="min-h-screen bg-[#f9f9f9] p-4">
        <PinnedEntryCard
          variant="pill"
          entry={entry}
          section={view === 'project' ? 'project' : 'experience'}
          typePicked
          typeLabel="Personal project"
          onNextRole={noop}
          onDone={noop}
          onCancel={noop}
          onFieldSave={save}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f9f9f9] px-4 py-8">
      <div className="mx-auto flex max-w-[640px] flex-col gap-6">
        {view === 'starters' && (
          <div className="aria-row self-start max-w-[92%]">
            <div className="text-[rgb(31,31,31)] font-normal px-1 text-[17px] leading-6 break-words">
              <AriaMessageText text={STARTERS} bulletCopy />
            </div>
          </div>
        )}
        {view === 'pick' && (
          <AriaCard wide cardKey="results">
            <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 bg-white p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {t('ariaStudio.sectionCoach.pickWhatsTrue')}
              </p>
              <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {PICKS.map((b, i) => {
                  const on = picked.has(i);
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setPicked((s) => {
                            const n = new Set(s);
                            if (n.has(i)) n.delete(i);
                            else n.add(i);
                            return n;
                          })
                        }
                        className={`w-full text-left flex items-start gap-3 px-4 py-3.5 transition-[background-color,opacity] hover:bg-slate-50/70 ${
                          on ? '' : 'opacity-55'
                        }`}
                      >
                        <span
                          className={`shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                            on
                              ? 'bg-emerald-500 text-white'
                              : 'border-[1.5px] border-slate-300 text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                        <span className="min-w-0 text-[12.5px] leading-relaxed text-slate-700 sm:text-[14.5px]">
                          <span className="block">{b}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="text-xs font-semibold text-slate-500 px-2 py-1.5 rounded-lg"
                >
                  {t('ariaStudio.sectionCoach.tryAnotherAngle')}
                </button>
                <button
                  type="button"
                  disabled={picked.size === 0}
                  className="btn-primary rounded-full px-5 py-2 text-sm disabled:opacity-50"
                >
                  {t('cvBuilder.askAria.applyN', { n: picked.size })}
                </button>
              </div>
            </div>
          </AriaCard>
        )}
      </div>
    </div>
  );
};

export default BuildRoomDemo;
