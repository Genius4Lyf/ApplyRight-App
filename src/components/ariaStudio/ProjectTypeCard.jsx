import React from 'react';
import { useTranslation } from 'react-i18next';
import { PROJECT_TYPES } from '../../lib/studioFlow';
import { Briefcase, GraduationCap, Lightbulb } from 'lucide-react';
import AriaCard from './AriaCard';
import CardEyebrow from './CardEyebrow';
import { CardRow, CardRows } from './CardRows';

// Ask the type FIRST, because it changes what makes a project worth reading: a course
// project is judged on skills demonstrated, a personal one on initiative, a work one on
// impact. Asking after the fact would mean re-framing answers already given.
const ICONS = { course: GraduationCap, personal: Lightbulb, work: Briefcase };

// One list of rows, Duet-style, each with its hint under the label. It used to be a
// bordered box per type, three small cards stacked inside the card.
const ProjectTypeCard = ({ onPick, busy }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="projecttype">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 pb-3 pt-4">
          <CardEyebrow>{t('ariaStudio.projectType.whatKind')}</CardEyebrow>
        </div>
        <CardRows>
          {PROJECT_TYPES.map((pt) => {
            const Icon = ICONS[pt.key] || Lightbulb;
            return (
              <CardRow
                key={pt.key}
                icon={<Icon className="h-[18px] w-[18px]" />}
                label={t(pt.labelKey)}
                hint={t(pt.hintKey)}
                onClick={() => onPick?.(pt)}
                disabled={busy}
              />
            );
          })}
        </CardRows>
      </div>
    </AriaCard>
  );
};

export default ProjectTypeCard;
