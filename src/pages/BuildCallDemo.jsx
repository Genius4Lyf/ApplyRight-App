import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import AriaCallScreen from '../components/ariaStudio/AriaCallScreen';
import AriaCard from '../components/ariaStudio/AriaCard';
import SectionIntroCard from '../components/ariaStudio/SectionIntroCard';
import { applyPaletteClass, isPalette, DEFAULT_PALETTE } from '../utils/palette';

// SCREENSHOT HARNESS — sample data only, never merged. Stage 3 of the voice plan: the call
// offered on the section menu, the call at the door, and the call once it moves onto an entry.
//   /__build-call-demo?view=menu|door|entry&palette=starfield
export default function BuildCallDemo() {
  const { t } = useTranslation();
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view') || 'menu';
  const palette = isPalette(params.get('palette')) ? params.get('palette') : DEFAULT_PALETTE;

  useEffect(() => {
    const id = setInterval(() => applyPaletteClass(palette, true), 300);
    return () => {
      clearInterval(id);
      applyPaletteClass(palette, false);
    };
  }, [palette]);

  if (view === 'menu') {
    return (
      <div className="min-h-screen bg-white px-4 py-10 dark:bg-slate-950">
        <div className="mx-auto max-w-[520px]">
          <AriaCard cardKey="sections-experience">
            <SectionIntroCard
              section="experience"
              eyebrow={t('ariaStudio.chat.nextUp')}
              blurb={t('ariaStudio.chat.sectionMenu.experienceBlurbFirst')}
              cta={t('ariaStudio.chat.sectionMenu.experienceCtaFirst')}
              onStart={() => {}}
              onCall={() => {}}
            />
          </AriaCard>
        </div>
      </div>
    );
  }

  const door = view === 'door';
  return (
    <AriaCallScreen
      state="speaking"
      ariaLine={
        door
          ? "Hi Tolu, I'm ARIA. Ready to build your CV? Where would you like to start, or should I list the sections?"
          : 'Got it, your NYSC at Government Secondary School, Ikeja is on your CV. Tell me what you actually did there.'
      }
      entryLabel={door ? t('ariaStudio.ariaLive.buildCall.label') : 'Corps member, Maths teacher'}
      elapsedSec={door ? 6 : 94}
      secondsLeft={door ? 594 : 506}
      talkMode="hold"
      onTalkModeChange={() => {}}
      onPressTalk={() => {}}
      onReleaseTalk={() => {}}
      onToggleMute={() => {}}
      onEnd={() => {}}
      onCloseHold={() => {}}
    />
  );
}
