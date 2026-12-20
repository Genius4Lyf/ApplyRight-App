import React from 'react';
import { useTranslation } from 'react-i18next';
import { Target } from 'lucide-react';
import AriaCard from './AriaCard';
import { CardRow, CardRows } from './CardRows';
import { CardTop } from './CardTop';

// ARE YOU AIMING AT A SPECIFIC JOB? Duet's card: one icon, the question, and the two
// answers as rows. Saying no is a first-class answer, so it is a row like the yes, not a
// smaller button under it.
const TargetJobAskCard = ({ onYes, onNo }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="jobask">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardTop
          icon={Target}
          title={t('ariaStudio.targetJobAsk.title')}
          body={t('ariaStudio.targetJobAsk.body')}
        />
        <CardRows>
          <CardRow
            label={t('ariaStudio.targetJobAsk.yesIHaveOne')}
            hint={t('ariaStudio.targetJobAsk.yesHint')}
            onClick={onYes}
          />
          <CardRow
            label={t('ariaStudio.targetJobAsk.notYet')}
            hint={t('ariaStudio.targetJobAsk.notYetHint')}
            onClick={onNo}
          />
        </CardRows>
      </div>
    </AriaCard>
  );
};

export default TargetJobAskCard;
