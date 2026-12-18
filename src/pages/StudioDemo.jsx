import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Briefcase, ChevronDown, Heart } from 'lucide-react';
import DrawerMenuIcon from '../components/workspace/DrawerMenuIcon';
import AriaOrbit from '../components/cv/AriaOrbit';
import AriaMessageText from '../components/cv/AriaMessageText';
import AriaComposer from '../components/cv/AriaComposer';
import StudioBottomNav from '../components/ariaStudio/StudioBottomNav';
import { AriaStudioContext } from '../context/AriaStudioContext';
import StudioArtifactPanel from '../components/ariaStudio/StudioArtifactPanel';
import StudioLivePreview from '../components/ariaStudio/StudioLivePreview';
import AriaCard from '../components/ariaStudio/AriaCard';
import ThemePickerCard from '../components/ariaStudio/ThemePickerCard';
import SessionRail from '../components/ariaStudio/SessionRail';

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

// ?palette=starfield|violet|ember paints the page in one colour direction (see
// paletteDemo.css). No palette = today's colours.
const PALETTE = new URLSearchParams(window.location.search).get('palette');
if (PALETTE) localStorage.setItem('applyright-palette', PALETTE);

const FLOATING_PILL = 'border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)]';

const PickCard = ({ picked, setPicked, t }) => (
  <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
    <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
      <p className="text-[15px] font-semibold text-slate-900">
        {t('ariaStudio.sectionCoach.pickWhatsTrue')}
      </p>
      <span className="shrink-0 text-[12.5px] text-slate-400">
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
              className={`w-full text-left flex items-start gap-3 px-5 py-3.5 ${on ? '' : 'opacity-55'}`}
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
              <span className="min-w-0 text-[14px] leading-relaxed text-slate-700">{b}</span>
            </button>
          </li>
        );
      })}
    </ul>
    <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3">
      <button type="button" className="text-xs font-semibold text-slate-500 px-2 py-1.5 rounded-lg">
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

// The ARIA chat on a phone, drawn from the real header pieces, message text, composer and
// bottom bar, with a made-up conversation.
const ChatView = ({ t, picked, setPicked }) => {
  const [draft, setDraft] = useState('I also trained two new interns');
  return (
    <div className="relative flex h-[100dvh] flex-col bg-white">
      {new URLSearchParams(window.location.search).get('picker') && (
        <ThemePickerCard onClose={() => {}} />
      )}
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button
          type="button"
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${FLOATING_PILL}`}
        >
          <DrawerMenuIcon className="h-5 w-5 text-slate-700" />
        </button>
        <div
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-full px-4 py-1.5 ${FLOATING_PILL}`}
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold text-slate-900">Graduate Trainee</p>
            <p className="truncate text-[11.5px] text-slate-500">Coastline Energy</p>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        </div>
        <div className={`flex shrink-0 items-center gap-0.5 rounded-full p-1 ${FLOATING_PILL}`}>
          <span className="inline-flex h-9 items-center rounded-full px-2.5 font-heading text-[15px] font-bold tabular-nums text-amber-600">
            74
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full">
            <Briefcase className="pal-brief h-4 w-4 text-emerald-600" />
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full">
            <Heart className="pal-heart h-5 w-5 text-rose-500" />
          </span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">
        <div className="flex flex-col gap-5">
          <div className="px-1 text-[17px] leading-6 text-[rgb(31,31,31)]">
            <AriaMessageText text="Let's do your internship at Delta Energy Services. What did a normal week look like for you there?" />
          </div>
          <div className="pal-user-bubble self-end max-w-[86%] rounded-[28px] bg-[rgb(242,240,240)] px-6 py-4 text-[16px] leading-6 text-[rgb(31,31,31)]">
            I checked the pumps every morning and wrote the handover notes for the night crew
          </div>
          <div className="px-1 text-[17px] leading-6 text-[rgb(31,31,31)]">
            <AriaMessageText text="Good. Here are lines built from what you said. Keep the ones that are true." />
          </div>
          <PickCard picked={picked} setPicked={setPicked} t={t} />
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

const StudioDemo = () => {
  const { t } = useTranslation();
  const view = new URLSearchParams(window.location.search).get('view') || 'edit';
  const [picked, setPicked] = useState(new Set([0, 1, 2]));

  if (view === 'chat') return <ChatView t={t} picked={picked} setPicked={setPicked} />;
  if (view === 'drawer')
    return (
      <div className="h-[100dvh] w-[85vw] max-w-[340px] border-r border-slate-200 bg-white">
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

  return (
    <div className="min-h-screen bg-[#f9f9f9] px-4 py-8">
      <div className="mx-auto flex max-w-[640px] flex-col gap-6">
        <AriaCard wide cardKey="results">
          <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
            <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
              <p className="text-[15px] font-semibold text-slate-900">
                {t('ariaStudio.sectionCoach.pickWhatsTrue')}
              </p>
              <span className="shrink-0 text-[12.5px] text-slate-400">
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
                      className={`w-full text-left flex items-start gap-3 px-5 py-3.5 transition-[background-color,opacity] hover:bg-slate-50/70 ${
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
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-3">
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
      </div>
    </div>
  );
};

export default StudioDemo;
