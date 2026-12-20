import React from 'react';
import { useTranslation } from 'react-i18next';
import { Compass } from 'lucide-react';
import AriaCard from './AriaCard';
import { CardRow, CardRows } from './CardRows';
import { CardQuietLink, CardTop } from './CardTop';
import { SectionIntroBrief } from './SectionIntroCard';
import { CAREER_STAGES } from '../../lib/careerStages';

// WHERE ARE YOU IN YOUR CAREER? Asked once, at the start of a build, because it changes how
// ARIA coaches every section after it. Duet's card: one icon, the question, and the three
// stages as rows with a short note on each, then a quiet way to skip it.
const CareerStageAskCard = ({ onPick, onSkip }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="careerstage">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardTop
          icon={Compass}
          title={t('ariaStudio.chat.careerStage.heading')}
          body={t('ariaStudio.chat.careerStage.body')}
        />
        <CardRows>
          {CAREER_STAGES.map((s) => (
            <CardRow
              key={s.k}
              label={t(s.labelKey)}
              hint={t(`ariaStudio.chat.careerStage.hints.${s.k}`)}
              onClick={() => onPick(s.k)}
            />
          ))}
        </CardRows>
        {/* What each stage changes, and why skipping can never reach "changing careers":
            behind Learn more, under the choices rather than between the question and them. */}
        <div className="px-4 pb-3">
          <SectionIntroBrief section="career_stage" />
        </div>
        <CardQuietLink onClick={onSkip}>{t('ariaStudio.chat.careerStage.skip')}</CardQuietLink>
      </div>
    </AriaCard>
  );
};

export default CareerStageAskCard;
