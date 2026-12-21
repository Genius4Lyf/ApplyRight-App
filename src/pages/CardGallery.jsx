import React, { useEffect } from 'react';
import { applyPaletteClass } from '../utils/palette';
import { ARIA_BUBBLE } from '../lib/chatBubbles';
import AriaMessageText from '../components/cv/AriaMessageText';
import AriaCard from '../components/ariaStudio/AriaCard';
import CardEyebrow from '../components/ariaStudio/CardEyebrow';
import RoleBriefCard from '../components/ariaStudio/RoleBriefCard';
import BulletDrawer from '../components/ariaStudio/BulletDrawer';
import PinnedEntryCard from '../components/ariaStudio/PinnedEntryCard';
import ProjectIdeasCard from '../components/ariaStudio/ProjectIdeasCard';
import EntryPickerCard from '../components/ariaStudio/EntryPickerCard';
import HuntOfferCard from '../components/ariaStudio/HuntOfferCard';
import ScoreCard from '../components/ariaStudio/ScoreCard';
import SectionBreakdownCard from '../components/ariaStudio/SectionBreakdownCard';
import PrepAnalyzingCard from '../components/ariaStudio/PrepAnalyzingCard';
import { hydrateModels } from '../lib/models';

hydrateModels({
  defaultModel: 'gpt-6-luna',
  models: [
    { id: 'gpt-6-luna', tier: 'light', provider: 'openai' },
    { id: 'claude-sonnet-5-5', tier: 'flagship', provider: 'anthropic' },
    {
      id: 'gpt-6.1-terra',
      tier: 'flagship',
      provider: 'openai',
      creditCosts: { GENERATE_BULLET: 1 },
    },
  ],
  flagshipCreditCosts: { GENERATE_BULLET: 2 },
  advancedCreditCosts: { GENERATE_BULLET: 2 },
});

// A PREVIEW PAGE that draws ARIA's chat cards with made-up data, for screenshots of how
// they look today. Preview hosts only (see App.jsx); never linked, never merged.
//   /__cards?card=brief&theme=starfield&dark=1
const noop = () => {};

const BRIEF = {
  role: 'Graduate Engineer Trainee',
  company: 'Seplat Energy',
  seniority: 'Entry',
  companyType: 'enterprise',
  yearsRequired: 0,
  mustHaves: [
    'B.Eng in Mechanical or Petroleum Engineering',
    'NYSC discharge',
    'HSE awareness',
    'AutoCAD',
    'Teamwork',
  ],
  niceToHaves: ['SIWES in oil and gas', 'Python'],
  responsibilities: [
    'Support field operations and equipment checks',
    'Prepare daily production reports',
    'Follow HSE procedures on site',
  ],
};

const BULLETS = [
  'Ran pressure checks on wireline tools before each job and logged readings for 40+ operations.',
  'Prepared daily equipment reports that cut handover time between shifts.',
  'Followed HSE procedures on site with zero recorded incidents over 6 months.',
];

const ResultsCopy = () => (
  <AriaCard wide cardKey="results">
    <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-3">
        <p className="aria-keep-size min-w-0 text-[13px] text-slate-500 dark:text-slate-400">
          ChatGPT wrote 3 · 3 credits
        </p>
        <button
          type="button"
          className="aria-keep-size shrink-0 text-[13px] font-semibold text-slate-900 dark:text-white"
        >
          Change
        </button>
      </div>
      <div className="flex items-baseline justify-between gap-3 px-4 pb-3 pt-4">
        <p className="aria-keep-size text-[16px] font-semibold text-slate-900 dark:text-white sm:text-[15px]">
          Keep the ones that are true
        </p>
        <span className="aria-keep-size shrink-0 text-[13px] tabular-nums text-slate-400">
          2 of 3
        </span>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
        {BULLETS.map((b, i) => (
          <li key={i}>
            <div className={`flex items-start gap-3 px-4 py-3.5 ${i === 2 ? 'opacity-55' : ''}`}>
              <span
                className={`shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                  i < 2
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'border-[1.5px] border-slate-300 dark:border-slate-600 text-transparent'
                }`}
              >
                ✓
              </span>
              <span className="min-w-0 text-[12.5px] leading-relaxed text-slate-700 sm:text-[14.5px] dark:text-slate-200">
                {b}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 dark:border-white/[0.06]">
        <span className="aria-keep-size px-2 py-1.5 text-[14px] font-semibold text-slate-500">
          Try another angle
        </span>
        <span className="rounded-full bg-slate-900 px-4 py-2 text-[14px] font-semibold text-white dark:bg-white dark:text-slate-900">
          Add 2 to my CV
        </span>
      </div>
    </div>
  </AriaCard>
);

const PreflightCopy = () => (
  <AriaCard cardKey="preflight">
    <div className="w-full min-w-0 rounded-2xl rounded-tl-md border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <CardEyebrow>What I'll listen for</CardEyebrow>
      <p className="mt-2 text-[13px] text-slate-600 dark:text-slate-300">
        This job asks for 3 things. Tap one to talk about it first.
      </p>
      <div className="mt-3 flex flex-col gap-1.5">
        {['HSE awareness', 'AutoCAD', 'Teamwork'].map((name) => (
          <span
            key={name}
            className="flex w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200"
          >
            <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300 dark:border-slate-700" />
            <span className="min-w-0 flex-1 truncate">{name}</span>
          </span>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-slate-400 dark:text-slate-500">Or just start talking.</p>
    </div>
  </AriaCard>
);

const CARDS = {
  brief: {
    lead: "Here's how I read it. Check I've got this right before I touch your CV.",
    el: () => (
      <RoleBriefCard
        brief={BRIEF}
        jobTitle="Graduate Engineer Trainee"
        onConfirm={noop}
        onEdit={noop}
      />
    ),
  },
  drawer: {
    lead: 'I have enough to write your bullet points.',
    el: () => (
      <BulletDrawer
        open
        mode="write"
        kind="job"
        modelId="gpt-6.1-terra"
        prefs={{ job: 6, project: 4, always: false }}
        onClose={noop}
        onConfirm={noop}
      />
    ),
  },
  results: { lead: 'Here they are.', el: () => <ResultsCopy /> },
  preflight: { lead: 'Tell me about your time at Schlumberger.', el: () => <PreflightCopy /> },
  pinned: {
    lead: 'Working on this role now.',
    el: () => (
      <PinnedEntryCard
        entry={{
          title: 'Wireline Field Engineer',
          company: 'Schlumberger',
          startDate: '2023-01',
          endDate: '',
          isCurrent: true,
          description: '',
        }}
        section="experience"
        typePicked
        typeLabel="Full-time"
        onNextRole={noop}
        onDone={noop}
      />
    ),
  },
  ideas: {
    lead: 'Here are a few projects that would fit this job.',
    el: () => (
      <ProjectIdeasCard
        ideas={[
          {
            id: '1',
            title: 'Well log data dashboard',
            oneLiner: 'A Python dashboard for pressure readings.',
            whyItFits: 'Shows Python and reporting.',
            type: 'personal',
          },
          {
            id: '2',
            title: 'Final year project: pump efficiency',
            oneLiner: 'Tested pump efficiency at different loads.',
            whyItFits: 'Shows engineering method.',
            type: 'academic',
          },
        ]}
        onUse={noop}
        onStartBlank={noop}
        onSkip={noop}
      />
    ),
  },
  picker: {
    lead: 'Which role should we work on?',
    el: () => (
      <EntryPickerCard
        entries={[
          { sortId: 'a', title: 'Wireline Field Engineer', company: 'Schlumberger' },
          { sortId: 'b', title: 'SIWES Intern', company: 'NNPC' },
        ]}
        missingKeywords={['HSE', 'AutoCAD']}
        section="experience"
        onPick={noop}
        onCancel={noop}
      />
    ),
  },
  hunt: {
    lead: 'Your CV is ready.',
    el: () => <HuntOfferCard name="Daniel" onAccept={noop} onDecline={noop} />,
  },
  score: {
    lead: "Here's where you stand.",
    el: () => (
      <ScoreCard
        scan={{
          fitScore: 68,
          recommendation: 'tailor',
          matchedSkills: ['HSE', 'Teamwork'],
          missingSkills: ['AutoCAD'],
          scoreBreakdown: {},
          evidence: [],
        }}
        cost={10}
      />
    ),
  },
  sections: {
    lead: 'Section by section.',
    el: () => (
      <SectionBreakdownCard
        sections={[
          { key: 'summary', band: 'amber', score: 55 },
          { key: 'experience', band: 'green', score: 80 },
          { key: 'skills', band: 'red', score: 35 },
        ]}
        onFix={noop}
        onRecompute={noop}
        onRescan={noop}
      />
    ),
  },
  dock: {
    lead: 'I have enough to write your bullet points.',
    docked: true,
    el: () => null,
  },
  analyzing: {
    lead: 'Checking your CV against the job.',
    el: () => <PrepAnalyzingCard jobTitle="Graduate Engineer Trainee" />,
  },
};

export default function CardGallery() {
  const params = new URLSearchParams(window.location.search);
  const theme = params.get('theme') || 'starfield';
  const dark = params.get('dark') === '1';
  const card = CARDS[params.get('card')] || CARDS.brief;

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      applyPaletteClass(theme, true);
      root.classList.toggle('dark', dark);
    };
    apply();
    const mo = new MutationObserver(() => {
      if (!root.classList.contains(`pal-${theme}`) || root.classList.contains('dark') !== dark)
        apply();
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, [theme, dark]);

  return (
    <div className="studio-col-chat min-h-screen bg-white dark:bg-slate-900">
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-10 pb-24">
        <div className="aria-row self-start flex max-w-[92%] flex-col items-start gap-1.5">
          <div className={ARIA_BUBBLE}>
            <AriaMessageText text={card.lead} typed />
          </div>
        </div>
        <div className="aria-response-card flex flex-col">{card.el()}</div>
      </div>
      {card.docked && (
        <div className="fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
          <BulletDrawer
            open
            docked
            mode="write"
            kind="job"
            modelId="gpt-6.1-terra"
            prefs={{ job: 6, project: 4, always: false }}
            onClose={noop}
            onConfirm={noop}
          />
        </div>
      )}
    </div>
  );
}
