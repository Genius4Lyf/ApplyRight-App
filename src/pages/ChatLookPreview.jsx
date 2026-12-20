import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { applyPaletteClass } from '../utils/palette';
import { ARIA_BUBBLE, USER_BUBBLE } from '../lib/chatBubbles';
import AriaMessageText from '../components/cv/AriaMessageText';
import NewCvPill from '../components/ariaStudio/NewCvPill';
import StudioArtifactPanel from '../components/ariaStudio/StudioArtifactPanel';
import { AriaStudioContext } from '../context/AriaStudioContext';
import { userCvName } from '../lib/cvTitle';
import { useTranslation } from 'react-i18next';

// A PREVIEW PAGE for screenshots of the chat's look in each theme, reachable only on a
// Netlify deploy preview or in local dev (see App.jsx). Not linked from anywhere.
//   /__chat-look?theme=starfield&dark=1&role=1&sheet=1&name=Offshore%20CV
// theme: any palette id; dark: 1 for dark mode; role: 1 to show a role's pill split off;
// sheet: 1 to show the CV health sheet in place of the chat; name: the CV's name.
const FLOATING_PILL =
  'border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-900 dark:shadow-black/30';

export default function ChatLookPreview() {
  const params = new URLSearchParams(window.location.search);
  const theme = params.get('theme') || 'starfield';
  const dark = params.get('dark') === '1';
  const role = params.get('role') === '1';
  const sheet = params.get('sheet') === '1';
  const { t } = useTranslation();
  const [slot, setSlot] = useState(null);
  // A stand-in CV, renamed in place by the sheet the way the Studio's renameCv does.
  const [cv, setCv] = useState(() => ({
    _id: 'preview',
    studioKind: 'build',
    title: params.get('name') || 'Untitled CV',
    personalInfo: { fullName: 'Daniel Udofia' },
    coachChats: { studio: [] },
  }));
  const studio = {
    cvData: cv,
    renameCv: (title) => setCv((prev) => ({ ...prev, title })),
  };

  // The app shell sets the theme from the signed-in user on every route change, so the
  // preview puts its own back whenever the shell changes it.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      applyPaletteClass(theme, true);
      root.classList.toggle('dark', dark);
    };
    apply();
    const mo = new MutationObserver(() => {
      if (!root.classList.contains(`pal-${theme}`) || root.classList.contains('dark') !== dark) {
        apply();
      }
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, [theme, dark]);

  return (
    <div className="studio-col-chat min-h-screen bg-white dark:bg-slate-900">
      <div className="studio-top-fade pointer-events-none absolute inset-x-0 top-0 h-28" />
      <div className="relative z-10 flex items-center gap-2 px-3 pt-2">
        <span className={`h-11 w-11 shrink-0 rounded-full ${FLOATING_PILL}`} />
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:justify-center">
          <NewCvPill
            show
            mode="build"
            customName={userCvName(cv, t)}
            done={3}
            total={6}
            slotRef={setSlot}
            pillClass={FLOATING_PILL}
          />
        </div>
      </div>
      {/* Portalled the way StudioChat portals the role being built. */}
      {role &&
        slot &&
        createPortal(
          <span
            className={`flex h-11 w-full min-w-0 items-center truncate sm:w-auto rounded-full px-4 text-[14px] font-semibold text-slate-900 dark:text-white ${FLOATING_PILL}`}
          >
            Wireline Field Engineer · 4/5
          </span>,
          slot
        )}
      {sheet && (
        <div className="absolute inset-0 z-20 bg-white dark:bg-slate-900">
          <AriaStudioContext.Provider value={studio}>
            <StudioArtifactPanel bare onClose={() => {}} />
          </AriaStudioContext.Provider>
        </div>
      )}
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-24 pb-10">
        <div className="aria-row self-start flex max-w-[92%] flex-col items-start gap-1.5">
          <div className={ARIA_BUBBLE}>
            <AriaMessageText
              text="Let's start with your most recent experience. First, what kind of experience was it?"
              typed
            />
          </div>
        </div>
        <div className="msg-row self-end flex max-w-[92%] flex-col items-end">
          <div className={USER_BUBBLE}>Internship</div>
        </div>
        <div className="aria-row self-start flex max-w-[92%] flex-col items-start gap-1.5">
          <div className={ARIA_BUBBLE}>
            <AriaMessageText
              text="Now the part that matters: tell me what you **actually did** at Schlumberger. You can share one activity or several, and I'll take them one at a time."
              typed
            />
          </div>
        </div>
        <div className="msg-row self-end flex max-w-[92%] flex-col items-end">
          <div className={USER_BUBBLE}>
            I ran pressure checks on wireline tools before each job and logged the readings.
          </div>
        </div>
      </div>
    </div>
  );
}
