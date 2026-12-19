import React, { useMemo, useState } from 'react';
import ThemePickerCard from '../components/ariaStudio/ThemePickerCard';
import { Briefcase, ChevronDown, Heart } from 'lucide-react';
import DrawerMenuIcon from '../components/workspace/DrawerMenuIcon';
import AriaOrbit from '../components/cv/AriaOrbit';
import AriaMessageText from '../components/cv/AriaMessageText';
import StudioBottomNav from '../components/ariaStudio/StudioBottomNav';
import PinnedEntryCard from '../components/ariaStudio/PinnedEntryCard';
import SignOutConfirm from '../components/SignOutConfirm';
import ResumeSessionModal from '../components/ariaStudio/ResumeSessionModal';
import { toast } from 'sonner';
import JobsPanel from '../components/jobFeed/JobsPanel';
import jobFeedService from '../services/jobFeedService';
import SessionRail from '../components/ariaStudio/SessionRail';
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

// ?palette=<id> and ?dark=1 set the theme for the screenshot (stored like the real picker).
const QS = new URLSearchParams(window.location.search);
if (QS.get('palette')) localStorage.setItem('applyright-palette', QS.get('palette'));
localStorage.setItem('applyright-theme', QS.get('dark') ? 'dark' : 'light');

const FLOATING_PILL =
  'border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-black/30';

const PickCard = ({ picked, setPicked, t }) => (
  <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
    <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
      <p className="text-[15px] font-semibold text-slate-900 dark:text-white">
        {t('ariaStudio.sectionCoach.pickWhatsTrue')}
      </p>
      <span className="shrink-0 text-[12.5px] text-slate-400 dark:text-slate-500">
        {t('ariaStudio.sectionCoach.pickedCount', { n: picked.size, total: PICKS.length })}
      </span>
    </div>
    <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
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
              className={`w-full text-left flex items-start gap-3 px-5 py-3.5 ${on ? '' : 'opacity-55'}`}
            >
              <span
                className={`shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                  on
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'border-[1.5px] border-slate-300 text-transparent dark:border-slate-600'
                }`}
              >
                ✓
              </span>
              <span className="min-w-0 text-[14px] leading-relaxed text-slate-700 dark:text-slate-200">
                {b}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
    <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 dark:border-white/[0.06]">
      <button
        type="button"
        className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 py-1.5 rounded-lg"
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
);

const DEMO_ROLE = {
  _sortId: 'demo-role',
  title: 'Maintenance Intern',
  company: 'Delta Energy Services',
  startDate: '2023-02',
  endDate: '2023-08',
  description:
    'Logged daily checks on 12 pumps and flagged 3 faults before they caused downtime.\nWrote shift handover notes the night crew used to pick up open jobs.',
};

const ChatView = ({ t, picked, setPicked }) => {
  React.useEffect(() => {
    if (QS.get('toast'))
      setTimeout(() => toast.success('Saved to your CV', { duration: 600000 }), 1200);
  }, []);
  const [draft, setDraft] = useState('I also trained two new interns');
  return (
    <div className="studio-col-chat relative flex h-[100dvh] flex-col bg-white dark:bg-slate-900">
      {QS.get('picker') && <ThemePickerCard onClose={() => {}} />}
      <SignOutConfirm open={!!QS.get('signout')} onCancel={() => {}} onConfirm={() => {}} />
      <ResumeSessionModal
        session={QS.get('resume') ? { title: 'Graduate Trainee CV' } : null}
        onResume={() => {}}
        onDismiss={() => {}}
      />
      <div
        aria-hidden="true"
        className="studio-top-fade pointer-events-none absolute inset-x-0 top-0 z-0 h-28"
      />
      <div className="relative z-10 flex items-center gap-2 px-3 pt-3 pb-2">
        <button
          type="button"
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${FLOATING_PILL}`}
        >
          <DrawerMenuIcon className="h-5 w-5 text-slate-700 dark:text-slate-200" />
        </button>
        {QS.get('building') ? (
          <div className="min-w-0 flex-1">
            <PinnedEntryCard
              variant="pill"
              entry={DEMO_ROLE}
              section="experience"
              typePicked
              typeLabel="Internship"
              defaultExpanded={QS.get('building') === 'room'}
              onNextRole={() => {}}
              onDone={() => {}}
              onCancel={() => {}}
            />
          </div>
        ) : (
          <div
            className={`flex min-w-0 flex-1 items-center gap-2 rounded-full px-4 py-1.5 ${FLOATING_PILL}`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white">
                Graduate Trainee
              </p>
              <p className="truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                Coastline Energy
              </p>
            </div>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          </div>
        )}
        <div className={`flex shrink-0 items-center gap-0.5 rounded-full p-1 ${FLOATING_PILL}`}>
          <span className="inline-flex h-9 items-center rounded-full px-2.5 font-heading text-[15px] font-bold tabular-nums text-amber-600 dark:text-amber-400">
            74
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full">
            <Briefcase className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full">
            <Heart className="h-5 w-5 text-rose-500 dark:text-rose-400" />
          </span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-10 max-w-[760px] w-full mx-auto bg-white dark:bg-slate-900">
        <div className="flex flex-col gap-5">
          <div className="px-1 text-[17px] leading-6 text-[rgb(31,31,31)] dark:text-slate-100">
            <AriaMessageText text="Let's do your internship at Delta Energy Services. What did a normal week look like for you there?" />
          </div>
          <div className="pal-user-bubble self-end max-w-[86%] rounded-[28px] bg-[rgb(242,240,240)] px-6 py-4 text-[16px] leading-6 text-[rgb(31,31,31)] dark:bg-slate-800 dark:text-slate-50">
            I checked the pumps every morning and wrote the handover notes for the night crew
          </div>
          <div className="px-1 text-[17px] leading-6 text-[rgb(31,31,31)] dark:text-slate-100">
            <AriaMessageText text="Good. Here are lines built from what you said. Keep the ones that are true." />
          </div>
          <div className="aria-row self-stretch">
            <PickCard picked={picked} setPicked={setPicked} t={t} />
          </div>
          <AriaOrbit size={16} className="aria-mark self-start ml-1" />
        </div>
      </div>

      <div className="px-3 pb-1">
        <AriaComposer
          value={draft}
          onChange={setDraft}
          onSend={() => {}}
          showModelPicker={false}
          hideDisclaimer
        />
      </div>
      <StudioBottomNav tab="chat" onSelect={() => {}} canSwitch editorReady />
    </div>
  );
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

// Jobs tab sample data (copied from the Jobs harness).
// Screenshot harness (do not merge): sample data only.
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const JOBS = [
  {
    id: 'a',
    title: 'Graduate Trainee, Customer Experience',
    company: 'Coastline Energy',
    location: 'Port Harcourt',
    postedAt: day(0),
    source: 'Company site',
    url: 'https://example.com/1',
    active: true,
    fit: {
      level: 'strong',
      met: 7,
      total: 8,
      checks: [
        { name: 'Degree in any discipline', met: true },
        { name: 'Customer service experience', met: true },
        { name: 'Good written English', met: true },
        { name: 'Willing to work in Port Harcourt', met: true },
      ],
    },
  },
  {
    id: 'b',
    title: 'Admin Officer',
    company: 'Brightpath Logistics',
    location: 'Lagos',
    postedAt: day(2),
    source: 'Posted on ApplyRight',
    url: '',
    applyEmail: 'jobs@brightpath.example',
    active: true,
    fit: {
      level: 'good',
      met: 6,
      total: 8,
      checks: [
        { name: 'Degree in any discipline', met: true },
        { name: 'Customer service experience', met: true },
        { name: 'Excel for stock records', met: false },
        { name: 'Handling supplier invoices', met: false },
      ],
    },
  },
  {
    id: 'c',
    title: 'Customer Service Associate',
    company: 'Halcyon Bank',
    location: 'Lagos',
    postedAt: day(2),
    source: 'Company site',
    url: 'https://example.com/3',
    active: true,
    fit: { level: 'strong', met: 6, total: 6 },
  },
  {
    id: 'd',
    title: 'Junior Data Analyst',
    company: 'Kora Health',
    location: '',
    remote: true,
    postedAt: day(3),
    source: 'Company site',
    url: 'https://example.com/4',
    active: true,
    fit: {
      level: 'stretch',
      met: 1,
      total: 6,
      checks: [
        { name: 'SQL', met: false },
        { name: 'Python or R', met: false },
        { name: 'Degree in a numbers subject', met: true },
        { name: 'Dashboards in Power BI', met: false },
        { name: 'A year of data work', met: false },
        { name: 'Clear written English', met: false },
      ],
    },
  },
  {
    id: 'e',
    title: 'Sales Executive',
    company: 'Nwafor Motors',
    location: 'Port Harcourt',
    postedAt: day(4),
    source: 'Company site',
    url: 'https://example.com/5',
    active: true,
    fit: { level: 'good', met: 5, total: 6 },
  },
];
const params = new URLSearchParams(window.location.search);
const jview = params.get('view') || '';
if (jview.startsWith('jobs'))
  try {
    localStorage.setItem('arJobsView', params.get('as') || 'cards');
    localStorage.removeItem('arJobsSkipped:2026-12-14');
    if (params.get('hint') === '1') localStorage.removeItem('arJobsSwipeHintSeen');
    else localStorage.setItem('arJobsSwipeHintSeen', '1');
  } catch {
    /* demo */
  }
if (jview.startsWith('jobs'))
  jobFeedService.getWeek = async () =>
    jview === 'nocv'
      ? { cv: null, jobs: [] }
      : { cv: { id: 'd' }, weekOf: '2026-12-14', jobs: JOBS };
if (jview.startsWith('jobs')) jobFeedService.getSaved = async () => ({ jobs: [JOBS[1]] });
if (jview.startsWith('jobs')) jobFeedService.save = async () => ({ saved: true });
if (jview.startsWith('jobs'))
  jobFeedService.getJob = async (id) => ({
    job: {
      ...JOBS.find((j) => j.id === id),
      employmentType: 'Full time',
      url: 'https://example.com/2',
      source: 'Company site',
      description:
        'About the role\nBrightpath moves goods for shops across Lagos, and our operations team keeps it all running. We\u2019re looking for an admin officer who likes order.\n\nWhat you\u2019ll do\n\u2022 Keep stock records up to date in Excel\n\u2022 Match supplier invoices to deliveries\n\u2022 Look after the front desk and visitors\n\nWhat you\u2019ll need\n\u2022 A degree in any discipline\n\u2022 Some customer service experience\n\u2022 Comfort with spreadsheets\n\nWhat we offer\nHealth cover, a transport allowance and a team that will teach you the trade.',
    },
    cv: { id: 'd' },
    requirements: [
      { name: 'Degree in any discipline', met: true },
      { name: 'Customer service experience', met: true },
      { name: 'Excel for stock records', met: false },
      { name: 'Handling supplier invoices', met: false },
      { name: 'Good written English', met: true },
      { name: 'Front desk or reception work', met: true },
      { name: 'NYSC completed', met: true },
      { name: 'Lives in or near Lagos', met: true },
    ],
  });
if (jview.startsWith('jobs'))
  jobFeedService.myPosts = async () => ({
    posts: [
      {
        id: 'p1',
        title: 'Admin Officer',
        company: 'Brightpath Logistics',
        status: 'approved',
        live: true,
        expiresAt: day(-28),
      },
      {
        id: 'p2',
        title: 'Dispatch Rider',
        company: 'Brightpath Logistics',
        status: 'pending',
        live: false,
      },
    ],
  });

const StudioDemo = () => {
  const { t } = useTranslation();

  const view = new URLSearchParams(window.location.search).get('view') || 'edit';
  const [picked, setPicked] = useState(new Set([0, 1, 2]));

  if (view === 'jobs')
    return (
      <div className="ar-page flex h-[100dvh] flex-col bg-white dark:bg-slate-900">
        <div className="min-h-0 flex-1">
          <JobsPanel onBuildCv={() => {}} onOpenMenu={() => {}} />
        </div>
        <StudioBottomNav tab="jobs" onSelect={() => {}} />
      </div>
    );
  if (view === 'chat') return <ChatView t={t} picked={picked} setPicked={setPicked} />;
  if (view === 'scroll') {
    // A desktop sidebar with a long Recents list, to show the themed scrollbar.
    const many = Array.from({ length: 16 }, (_, i) => ({
      _id: `s${i}`,
      kind: 'cv',
      title: [
        'Graduate Trainee CV',
        'Maintenance Intern CV',
        'Customer Service CV',
        'Data Analyst CV',
      ][i % 4],
      updatedAt: '2026-12-19T10:00:00.000Z',
    }));
    return (
      <div className="ar-page flex h-[100dvh] bg-white dark:bg-slate-900">
        <div className="h-full w-[300px] shrink-0 border-r border-slate-200 dark:border-slate-800">
          <SessionRail
            sessions={many}
            activeId="s0"
            onNewCv={() => {}}
            onOpenThemes={() => {}}
            onOpenJobs={() => {}}
          />
        </div>
        <div className="custom-scrollbar min-w-0 flex-1 overflow-y-auto p-6">
          {Array.from({ length: 30 }, (_, i) => (
            <p key={i} className="mb-3 text-[15px] text-slate-700 dark:text-slate-200">
              Line {i + 1} of a long page that scrolls.
            </p>
          ))}
        </div>
      </div>
    );
  }
  if (view === 'drawer-push') {
    // The phone drawer as it really opens: the page slides aside as a rounded, dimmed
    // card over a backdrop. `before=1` shows main before the fix (white backdrop, Jobs row).
    const before = new URLSearchParams(window.location.search).get('before') === '1';
    const surface = `${before ? '' : 'ar-drawer '}bg-[#f9f9f9] dark:bg-slate-900`;
    return (
      <div className="fixed inset-0 overflow-hidden">
        <div aria-hidden="true" className={`absolute inset-0 ${surface}`} />
        <div
          className="ar-page absolute inset-0 overflow-hidden bg-white dark:bg-slate-950 origin-left"
          style={{
            transform: 'translateX(min(calc(100% - 72px), 380px)) scale(0.96)',
            borderRadius: 32,
          }}
        >
          <ChatView t={t} picked={picked} setPicked={setPicked} />
          <div className="pointer-events-none absolute inset-0 z-[100] bg-black/40" />
        </div>
        <div className={`absolute inset-y-0 left-0 w-[min(calc(100%-72px),380px)] ${surface}`}>
          <SessionRail
            sessions={[
              {
                _id: 'a',
                kind: 'cv',
                title: 'Graduate Trainee CV',
                updatedAt: new Date().toISOString(),
              },
              {
                _id: 'b',
                kind: 'cv',
                title: 'Maintenance Intern CV',
                updatedAt: new Date(Date.now() - 864e5).toISOString(),
              },
            ]}
            activeId="a"
            onNewCv={() => {}}
            onOpenThemes={() => {}}
            onOpenJobs={before ? () => {} : undefined}
          />
        </div>
      </div>
    );
  }
  if (view === 'drawer')
    return (
      <div className="h-[100dvh] w-[85vw] max-w-[340px] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <SessionRail
          sessions={[
            {
              _id: 'a',
              kind: 'cv',
              title: 'Graduate Trainee CV',
              updatedAt: new Date().toISOString(),
            },
            {
              _id: 'b',
              kind: 'cv',
              title: 'Maintenance Intern CV',
              updatedAt: new Date(Date.now() - 864e5).toISOString(),
            },
          ]}
          activeId="a"
          onNewCv={() => {}}
          onOpenThemes={() => {}}
        />
      </div>
    );

  if (view === 'edit' || view === 'health' || view === 'health-partial' || view === 'health-scan') {
    const seed = view === 'health-partial' ? PARTIAL : view === 'health-scan' ? SCANNED : SAMPLE;
    return (
      <div className="ar-page h-[100dvh] bg-white dark:bg-slate-900">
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
      <div className="ar-page fixed inset-0 flex flex-col bg-white dark:bg-slate-900">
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
      <div className="min-h-screen bg-white px-4 py-8 dark:bg-slate-900">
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
      <div className="ar-page min-h-screen bg-white">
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
      <div className="ar-page min-h-screen bg-white px-4 py-6 dark:bg-slate-900">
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
    <div className="ar-page min-h-screen bg-white px-4 py-6 dark:bg-slate-900">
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
