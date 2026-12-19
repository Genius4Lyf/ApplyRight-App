import React from 'react';
import { useTranslation } from 'react-i18next';
import { GraduationCap, Repeat, TrendingUp } from 'lucide-react';
import AriaCard from './AriaCard';
import { CardRow, CardRows } from './CardRows';
import CardEyebrow from './CardEyebrow';
import { SectionIntroArt, SectionIntroBrief } from './SectionIntroCard';
import { CAREER_STAGES } from '../../lib/careerStages';
import { introFor } from '../../lib/sectionIntro';

// Asked once at the beginning of a new Studio CV, then persisted on the draft as
// CV-wide coaching context before the target-job and work-history flows begin.
//
// It carries a brief for the same reason the sections do, only more so: this answer is the
// single most consequential tap in the build and the least legible one. It re-coaches every
// section after it — what counts as evidence, whether Aria pushes for a number, how high a
// bullet may claim to have reached — and until now the card said only "this helps ARIA
// coach you in the right way", which is true and tells you nothing. The brief spells out
// what each choice actually changes, so picking is an informed decision rather than a
// guess at a label.
//
// It also states the one thing that cannot be recovered by skipping: inference reads career
// stage off the shape of the CV and can only ever return student or experienced. "Changing
// careers" is unreachable that way — it exists only if the user says so here.
const STAGE_ICONS = { grad: GraduationCap, experienced: TrendingUp, changer: Repeat };

const CareerStageAskCard = ({ onPick, onSkip }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="careerstage">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <SectionIntroArt art={introFor('career_stage')?.art} />

        <div className="px-4 pb-4 pt-4">
          <CardEyebrow>{t('ariaStudio.chat.careerStage.heading')}</CardEyebrow>
          <p className="aria-keep-size mt-1.5 text-[16px] leading-snug text-slate-700 dark:text-slate-200 sm:text-[15px]">
            {t('ariaStudio.chat.careerStage.body')}
          </p>

          <SectionIntroBrief section="career_stage" />
        </div>

        {/* The stages as one list of rows, Duet-style, instead of three outlined buttons
            that wrapped into a ragged two-and-one on a narrow screen. */}
        <CardRows>
          {CAREER_STAGES.map((s) => {
            const Icon = STAGE_ICONS[s.k] || GraduationCap;
            return (
              <CardRow
                key={s.k}
                icon={<Icon className="h-[18px] w-[18px]" />}
                label={t(s.labelKey)}
                onClick={() => onPick(s.k)}
              />
            );
          })}
        </CardRows>

        <div className="border-t border-slate-100 px-4 py-2.5 text-center dark:border-slate-800">
          <button
            type="button"
            onClick={onSkip}
            className="aria-keep-size text-[14px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
          >
            {t('ariaStudio.chat.careerStage.skip')}
          </button>
        </div>
      </div>
    </AriaCard>
  );
};

export default CareerStageAskCard;
