import React from 'react';
import { useTranslation } from 'react-i18next';
import { Briefcase } from 'lucide-react';
import AriaCard from './AriaCard';
import { CardRow, CardRows } from './CardRows';
import { CardTop } from './CardTop';

// WHAT KIND OF EXPERIENCE WAS THIS? Asked before the role's details so the interview that
// follows asks the right questions. Duet's card: one icon, the question, the kinds as rows.
const TYPES = ['job', 'internship', 'partTime', 'volunteer', 'coursework'];
const HINTS = { internship: 'ariaStudio.chat.experienceType.internshipHint' };

const ExperienceTypeCard = ({ onPick, busy }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="experiencetype">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardTop
          icon={Briefcase}
          title={t('ariaStudio.chat.experienceType.heading')}
          body={t('ariaStudio.chat.experienceType.body')}
        />
        <CardRows>
          {TYPES.map((key) => (
            <CardRow
              key={key}
              label={t(`ariaStudio.chat.experienceType.${key}`)}
              hint={HINTS[key] ? t(HINTS[key]) : undefined}
              onClick={() => onPick(key)}
              disabled={busy}
            />
          ))}
        </CardRows>
      </div>
    </AriaCard>
  );
};

export default ExperienceTypeCard;
