import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AriaStudioContext } from '../context/AriaStudioContext';
import StudioArtifactPanel from '../components/ariaStudio/StudioArtifactPanel';
import StudioLivePreview from '../components/ariaStudio/StudioLivePreview';
import AriaCard from '../components/ariaStudio/AriaCard';
import FinishCard from '../components/ariaStudio/FinishCard';
import ModeChooser from '../components/ariaStudio/ModeChooser';
import BuildRoadmapCard from '../components/ariaStudio/BuildRoadmapCard';
import ExperienceTypeCard from '../components/ariaStudio/ExperienceTypeCard';
import ProjectTypeCard from '../components/ariaStudio/ProjectTypeCard';
import CareerStageAskCard from '../components/ariaStudio/CareerStageAskCard';
import AriaComposer from '../components/cv/AriaComposer';
import EntryPickerCard from '../components/ariaStudio/EntryPickerCard';
import TargetJobAskCard from '../components/ariaStudio/TargetJobAskCard';
import HuntOfferCard from '../components/ariaStudio/HuntOfferCard';
import WorkspaceSidebar from '../components/workspace/WorkspaceSidebar';
import SidebarToggle from '../components/workspace/SidebarToggle';
import { Routes, Route, UNSAFE_RouteContext } from 'react-router-dom';
import api from '../services/api';
import CreditStore from './CreditStore';
import Profile from './Profile';
import CvStudioIndex from './CvStudioIndex';
import ResumeReview from './ResumeReview';
import BillingReturn from './BillingReturn';

// SCREENSHOT HARNESS — sample data only, never merged. Renders the Edit page, the CV
// health panel and the bullet picker with a made-up CV, so they can be photographed on a
// deploy preview without signing in or spending ARIA credits. Nothing here saves anywhere.
const SAMPLE = {
  _id: 'demo-cv',
  title: 'Graduate Trainee CV',
  studioKind: 'build',
  outputLang: 'en',
  templateId: 'classic',
  personalInfo: {
    fullName: 'Ada Okafor',
    email: 'ada.okafor@example.com',
    phone: '+234 801 234 5678',
    address: 'Port Harcourt, Rivers',
    linkedin: 'linkedin.com/in/ada-okafor',
  },
  professionalSummary:
    'Mechanical engineering graduate with hands-on maintenance experience from an oil and gas internship. Comfortable with site safety routines, shift reports and working with field crews.',
  experience: [
    {
      _sortId: 'x1',
      entryType: 'job',
      title: 'Maintenance Intern',
      company: 'Delta Energy Services',
      startDate: 'June 2024',
      endDate: 'December 2024',
      description:
        '• Logged daily checks on 12 pumps and flagged 3 faults before they caused downtime\n• Wrote shift handover notes used by the night crew\n• Helped plan a 2-day shutdown with the site engineer',
    },
    {
      _sortId: 'x2',
      entryType: 'job',
      title: 'Lab Assistant',
      company: 'University of Port Harcourt',
      startDate: 'January 2023',
      endDate: 'May 2024',
      description: '• Set up fluid mechanics experiments for 60 students a week',
    },
  ],
  projects: [
    {
      _sortId: 'p1',
      title: 'Solar water pump prototype',
      description: '• Built a small solar pump that moved 400 litres a day for a school garden',
    },
  ],
  education: [
    {
      _sortId: 'e1',
      degree: 'B.Eng Mechanical Engineering',
      school: 'University of Port Harcourt',
      graduationDate: '2024',
    },
  ],
  certifications: [{ name: 'HSE Level 1', issuer: 'NEBOSH', date: '2024' }],
  languages: [{ name: 'English', level: 'Fluent' }],
  skills: ['AutoCAD', 'Preventive maintenance', 'Root cause analysis', 'Report writing', 'Excel'],
  coachChats: { studio: [{ who: 'buildstart' }, { who: 'contactdone' }] },
};

const PARTIAL = {
  ...SAMPLE,
  title: 'Graduate Trainee CV',
  projects: [],
  skills: [],
  professionalSummary: '',
  experience: [SAMPLE.experience[0]],
};

const SCANNED = {
  ...SAMPLE,
  studioKind: 'tailor',
  targetJob: {
    title: 'Graduate Trainee, Operations',
    brief: { role: 'Graduate Trainee', company: 'Coastline Energy' },
  },
  studioScan: {
    fitScore: 74,
    sections: [
      { key: 'summary', label: 'Summary', score: 82, band: 'ok', missingKeywords: [] },
      {
        key: 'experience',
        label: 'Experience',
        score: 71,
        band: 'warn',
        missingKeywords: ['HSE', 'permit to work'],
      },
      {
        key: 'skills',
        label: 'Skills',
        score: 58,
        band: 'warn',
        missingKeywords: ['SAP', 'P&ID reading'],
      },
      { key: 'education', label: 'Education', score: 90, band: 'ok', missingKeywords: [] },
      { key: 'projects', label: 'Projects', score: 41, band: 'bad', missingKeywords: ['teamwork'] },
    ],
  },
};

const PICKS = [
  'Logged daily checks on 12 pumps and flagged 3 faults before they caused downtime.',
  'Wrote shift handover notes the night crew used to pick up open jobs.',
  'Helped the site engineer plan a 2-day shutdown for 4 crews.',
  'Trained 2 new interns on the permit-to-work routine.',
];

const useFakeStudio = (seed) => {
  const [cvData, setCvData] = useState(seed);
  return useMemo(() => {
    const listKey = (s) => (s === 'project' ? 'projects' : s);
    const patch = (p) => setCvData((c) => ({ ...c, ...p }));
    return {
      cvData,
      updateCvData: patch,
      requestStudioCommand: () => {},
      activeEntry: null,
      reorderEntries: (s, ids) =>
        setCvData((c) => {
          const k = listKey(s);
          const byId = Object.fromEntries((c[k] || []).map((e) => [e._sortId, e]));
          return { ...c, [k]: ids.map((id) => byId[id]).filter(Boolean) };
        }),
      applyEntryEdit: async (s, sortId, fields) => {
        setCvData((c) => {
          const k = listKey(s);
          return {
            ...c,
            [k]: (c[k] || []).map((e) => (e._sortId === sortId ? { ...e, ...fields } : e)),
          };
        });
        return { ok: true };
      },
      addRole: async () => null,
      addProject: async () => null,
      addEducation: async () => null,
      removeEntry: () => {},
      updatePersonalInfo: async (p) => {
        setCvData((c) => ({ ...c, personalInfo: { ...c.personalInfo, ...p } }));
        return { ok: true };
      },
      replaceCertifications: async (certifications) => patch({ certifications }),
      replaceLanguages: async (languages) => patch({ languages }),
      replaceSkills: async (skills) => patch({ skills }),
      applySkills: async (skills) => patch({ skills }),
      applySummary: async (professionalSummary) => patch({ professionalSummary }),
      selectTemplate: (templateId) => patch({ templateId }),
    };
  }, [cvData]);
};

const Panel = ({ seed, children }) => {
  const value = useFakeStudio(seed);
  return <AriaStudioContext.Provider value={value}>{children}</AriaStudioContext.Provider>;
};

// Real pages on sample data: every API call is answered here, nothing reaches a server.
const PAGE_ROUTES = {
  credits: '/credits',
  profile: '/profile',
  studio: '/cv-studio',
  editor: '/resume/demo-cv',
  paid: '/billing/return?status=successful&tx_ref=demo&transaction_id=1',
};
const SAMPLE_USER = {
  _id: 'demo-user',
  name: 'Ada Okafor',
  firstName: 'Ada',
  lastName: 'Okafor',
  email: 'ada.okafor@example.com',
  credits: 4,
  role: 'user',
  referralCode: 'ADA4CV',
};
const stubFor = (url = '', method = 'get') => {
  if (url.includes('/billing/entitlement'))
    return {
      tier: 'free',
      availableCredits: 4,
      walletCredits: 4,
      downloads: { passRemaining: 2 },
      ariaCall: { minutesRemaining: 0 },
    };
  if (url.includes('/billing/balance')) return { credits: 4 };
  if (url.includes('/billing/ad-stats')) return { streak: 0, cooldownRemainingMs: 0 };
  if (url.includes('/billing/transactions')) return [];
  if (url.includes('/billing/verify'))
    return { status: 'successful', entitlement: { tier: 'free', availableCredits: 104 } };
  if (url.includes('/auth/config'))
    return { credits: { adReward: 5, referralBonus: 10, signupBonus: 20 } };
  if (url.includes('/users/me/referrals')) return { code: 'ADA4CV', referrals: [], count: 0 };
  if (url.includes('/users/me/stats')) return { cvs: 2, downloads: 1 };
  if (url.includes('/users/profile')) return method === 'get' ? SAMPLE_USER : SAMPLE_USER;
  if (url.includes('/cv/list'))
    return {
      cvs: [
        { ...SAMPLE, updatedAt: new Date().toISOString() },
        {
          ...SAMPLE,
          _id: 'demo-cv-2',
          title: 'Site Engineer CV',
          updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        },
      ],
    };
  if (/\/cv\/[^/]+$/.test(url)) return SAMPLE;
  if (url.includes('/studio/sessions')) return { sessions: [] };
  if (/\/applications$/.test(url)) return [];
  if (url.includes('/auth/me')) return SAMPLE_USER;
  return {};
};
const installStub = () => {
  if (api.defaults.__demoStub) return;
  api.defaults.__demoStub = true;
  api.defaults.adapter = async (config) => ({
    data: stubFor(config.url, (config.method || 'get').toLowerCase()),
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    request: {},
  });
};

const StudioDemo = () => {
  const { t } = useTranslation();
  const view = new URLSearchParams(window.location.search).get('view') || 'edit';
  const [picked, setPicked] = useState(new Set([0, 1, 2]));

  if (view === 'edit' || view === 'health' || view === 'health-partial' || view === 'health-scan') {
    const seed = view === 'health-partial' ? PARTIAL : view === 'health-scan' ? SCANNED : SAMPLE;
    return (
      <div className="h-[100dvh] bg-white">
        <Panel seed={seed}>
          {view === 'edit' ? (
            <StudioLivePreview isSheet onClose={() => {}} />
          ) : (
            <StudioArtifactPanel bare onClose={() => {}} onViewCv={() => {}} />
          )}
        </Panel>
      </div>
    );
  }

  if (view === 'build' || view === 'build2' || view === 'typing') {
    return (
      <div className="fixed inset-0 flex flex-col bg-white">
        <div className="flex-1 min-h-0 w-full max-w-[760px] mx-auto flex flex-col px-4 pb-4">
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-5 pt-6 pb-6">
            {view === 'build2' ? (
              <>
                <div className="aria-row flex flex-col">
                  <ExperienceTypeCard onPick={() => {}} />
                </div>
                <div className="aria-row flex flex-col">
                  <ProjectTypeCard onPick={() => {}} />
                </div>
              </>
            ) : view === 'typing' ? (
              <div className="aria-row flex flex-col">
                <CareerStageAskCard onPick={() => {}} onSkip={() => {}} />
              </div>
            ) : (
              <div className="aria-row flex flex-col">
                <BuildRoadmapCard onStart={() => {}} onUploadInstead={() => {}} />
              </div>
            )}
          </div>
          <AriaComposer
            value={
              view === 'typing' ? 'I just finished NYSC and I studied Mechanical Engineering' : ''
            }
            onChange={() => {}}
            onSend={() => {}}
            placeholder={t('cvBuilder.ariaComposer.placeholder')}
            modelId="aria-flash"
            onSelectModel={() => {}}
            showModelPicker
            hideDisclaimer
            compact
          />
        </div>
      </div>
    );
  }

  if (view === 'cards') {
    return (
      <div className="min-h-screen bg-white px-4 py-8">
        <div className="mx-auto flex max-w-[640px] flex-col gap-8">
          <div className="aria-row flex flex-col">
            <ModeChooser onPick={() => {}} />
          </div>
          <div className="aria-row flex flex-col">
            <FinishCard
              mode="build"
              scan={{ title: 'Ada Okafor - Graduate Trainee CV' }}
              progress={{ percent: 86, done: 6, total: 7 }}
              contents={{ roles: 2, projects: 1, skills: 12 }}
              draftId="demo"
              onOpenEditor={() => {}}
              onOpenPanel={() => {}}
              onScan={() => {}}
              scanCost={10}
            />
          </div>
          <div className="aria-row flex flex-col">
            <FinishCard
              mode="build"
              scan={{ title: 'Ada Okafor - Graduate Trainee CV' }}
              progress={{ percent: 100, done: 7, total: 7 }}
              contents={{ roles: 2, projects: 1, skills: 12 }}
              draftId="demo"
              onOpenEditor={() => {}}
              onOpenPanel={() => {}}
            />
          </div>
        </div>
      </div>
    );
  }

  if (view && view.startsWith('page-')) {
    const key = view.slice(5);
    installStub();
    localStorage.setItem('token', 'demo-token');
    localStorage.setItem('user', JSON.stringify(SAMPLE_USER));
    // Reset the parent route so <Routes location> may point anywhere.
    return (
      <UNSAFE_RouteContext.Provider value={{ outlet: null, matches: [], isDataRoute: false }}>
        <Routes location={PAGE_ROUTES[key] || '/credits'}>
          <Route path="/credits" element={<CreditStore />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/cv-studio" element={<CvStudioIndex />} />
          <Route path="/resume/:id" element={<ResumeReview />} />
          <Route path="/billing/return" element={<BillingReturn />} />
        </Routes>
      </UNSAFE_RouteContext.Provider>
    );
  }

  if (view === 'account') {
    return (
      <div className="min-h-screen bg-white">
        <div className="px-3 pt-3 pb-1">
          <SidebarToggle onClick={() => {}} />
        </div>
        <div className="px-4 pt-4 space-y-6">
          <h1 className="text-center font-heading text-4xl font-bold text-slate-900">
            {t('billing.creditStore.title', 'Credits')}
          </h1>
          <div className="grid grid-cols-2 divide-x divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {t('billing.creditStore.yourCredits')}
              </p>
              <p className="mt-2 font-heading text-4xl font-bold leading-none tabular-nums text-slate-900">
                4
              </p>
            </div>
            <div className="p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {t('billing.creditStore.downloadsEyebrow')}
              </p>
              <p className="mt-2 font-heading text-4xl font-bold leading-none text-slate-900">2</p>
              <p className="mt-2 text-sm text-slate-500">
                {t('billing.creditStore.downloadsPerCv', { price: '₦200' })}
              </p>
            </div>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Drawer (sample)
          </p>
          <div className="h-[300px] overflow-hidden rounded-2xl border border-slate-200 bg-[#f9f9f9]">
            <WorkspaceSidebar
              showList={false}
              title={t('workspace.account.title')}
              onBuildWithAria={() => {}}
              onClose={() => {}}
            />
          </div>
        </div>
      </div>
    );
  }

  if (view === 'more') {
    return (
      <div className="min-h-screen bg-white px-4 py-6">
        <div className="mx-auto flex max-w-[640px] flex-col gap-6">
          <div className="aria-row flex flex-col">
            <EntryPickerCard
              section="experience"
              missingKeywords={['HSE', 'AutoCAD']}
              entries={[
                {
                  sortId: 'a',
                  title: 'Graduate Intern',
                  company: 'Shell Petroleum (SPDC)',
                  description: 'Supported HSE audits',
                },
                {
                  sortId: 'b',
                  title: 'Site Assistant',
                  company: 'Julius Berger',
                  description: 'AutoCAD drawings',
                },
                {
                  sortId: 'c',
                  title: 'NYSC Corps Member',
                  company: 'NNPC, Port Harcourt',
                  description: '',
                },
              ]}
              onPick={() => {}}
              onCancel={() => {}}
            />
          </div>
          <div className="aria-row flex flex-col">
            <HuntOfferCard name="Ada" onAccept={() => {}} onDecline={() => {}} />
          </div>
          <div className="aria-row flex flex-col">
            <TargetJobAskCard onYes={() => {}} onNo={() => {}} />
          </div>
        </div>
      </div>
    );
  }

  const [count, setCount] = [4, () => {}];
  return (
    <div className="min-h-screen bg-white px-4 py-6">
      <div className="mx-auto flex max-w-[640px] flex-col gap-6">
        {/* Replica of SectionCoach's count picker (sample data). */}
        <AriaCard cardKey="picking">
          <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white">
            <div className="px-4 pb-4 pt-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {t('cvBuilder.askAria.howManyBullets')}
              </p>
              <p className="aria-keep-size mt-1.5 text-[15px] leading-snug text-slate-600 sm:text-[14px]">
                {t('cvBuilder.askAria.pickerNoteRole')}
              </p>
              <div className="mt-5 grid grid-cols-5 gap-2">
                {[3, 4, 5, 6, 8].map((n) => {
                  const active = count === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2.5 ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 text-slate-900'
                      }`}
                    >
                      <span className="aria-keep-size text-[18px] font-bold leading-none tabular-nums">
                        {n}
                      </span>
                      <span
                        className={`font-mono text-[10px] ${active ? 'text-white/70' : 'text-slate-400'}`}
                      >
                        {n * 2} cr
                      </span>
                      {n === 4 && (
                        <span className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-slate-600">
                          {t('cvBuilder.askAria.bestFit')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3">
              <button
                type="button"
                className="aria-keep-size rounded-lg px-2 py-1.5 text-[14px] font-semibold text-slate-500"
              >
                {t('common.back')}
              </button>
              <button
                type="button"
                className="btn-primary aria-keep-size h-10 rounded-full px-5 py-0 text-[15px] sm:text-[14px]"
              >
                {t('ariaStudio.sectionCoach.draftCount', { n: 4, cr: 8 })}
              </button>
            </div>
          </div>
        </AriaCard>

        {/* Replica of SectionCoach's pick-and-apply card (sample data). */}
        <AriaCard wide cardKey="results">
          <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white">
            <div className="flex items-baseline justify-between gap-3 px-4 pb-3 pt-4">
              <p className="aria-keep-size text-[16px] font-semibold text-slate-900 sm:text-[15px]">
                {t('ariaStudio.sectionCoach.pickWhatsTrue')}
              </p>
              <span className="aria-keep-size shrink-0 text-[13px] tabular-nums text-slate-400">
                {t('ariaStudio.sectionCoach.pickedCount', { n: picked.size, total: PICKS.length })}
              </span>
            </div>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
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
                      className={`w-full text-left flex items-start gap-3 px-4 py-3.5 ${on ? '' : 'opacity-55'}`}
                    >
                      <span
                        className={`shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                          on
                            ? 'bg-slate-900 text-white'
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
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3">
              <button
                type="button"
                className="aria-keep-size text-[14px] font-semibold text-slate-500 px-2 py-1.5 rounded-lg"
              >
                {t('ariaStudio.sectionCoach.tryAnotherAngle')}
              </button>
              <button
                type="button"
                disabled={picked.size === 0}
                className="btn-primary aria-keep-size h-10 rounded-full px-5 py-0 text-[15px] disabled:opacity-50 sm:text-[14px]"
              >
                {t('cvBuilder.askAria.applyN', { n: picked.size })}
              </button>
            </div>
          </div>
        </AriaCard>
      </div>
    </div>
  );
};

export default StudioDemo;
