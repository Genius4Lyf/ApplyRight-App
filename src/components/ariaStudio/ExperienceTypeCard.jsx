import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Briefcase, Clock, GraduationCap, HeartHandshake } from 'lucide-react';
import AriaCard from './AriaCard';
import CardEyebrow from './CardEyebrow';
import { CardRow, CardRows } from './CardRows';

const TYPES = [
  { key: 'job', Icon: Briefcase },
  { key: 'internship', Icon: GraduationCap },
  { key: 'partTime', Icon: Clock },
  { key: 'volunteer', Icon: HeartHandshake },
  { key: 'coursework', Icon: BookOpen },
];

// One list of rows, Duet-style: tap the kind of experience. It used to be five outlined
// buttons stacked on a phone and wrapping into a ragged line on a wider screen.
const ExperienceTypeCard = ({ onPick, busy }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="experiencetype">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 pb-3 pt-4">
          <CardEyebrow>{t('ariaStudio.chat.experienceType.heading')}</CardEyebrow>
          <p className="aria-keep-size mt-1.5 text-[16px] leading-snug text-slate-700 dark:text-slate-200 sm:text-[15px]">
            {t('ariaStudio.chat.experienceType.body')}
          </p>
        </div>
        <CardRows>
          {TYPES.map((type) => {
            const Icon = type.Icon;
            return (
              <CardRow
                key={type.key}
                icon={<Icon className="h-[18px] w-[18px]" />}
                label={t(`ariaStudio.chat.experienceType.${type.key}`)}
                onClick={() => onPick(type.key)}
                disabled={busy}
              />
            );
          })}
        </CardRows>
      </div>
    </AriaCard>
  );
};

export default ExperienceTypeCard;
