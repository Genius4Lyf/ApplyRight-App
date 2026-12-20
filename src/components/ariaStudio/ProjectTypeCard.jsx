import React from 'react';
import { useTranslation } from 'react-i18next';
import { Folder } from 'lucide-react';
import { PROJECT_TYPES } from '../../lib/studioFlow';
import AriaCard from './AriaCard';
import { CardRow, CardRows } from './CardRows';
import { CardTop } from './CardTop';

// WHAT KIND OF PROJECT IS IT? Duet's card: one icon, the question, the kinds as rows, each
// with its one-line note.
const ProjectTypeCard = ({ onPick, busy }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="projecttype">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardTop
          icon={Folder}
          title={t('ariaStudio.projectType.whatKind')}
          body={t('ariaStudio.projectType.body')}
        />
        <CardRows>
          {PROJECT_TYPES.map((pt) => (
            <CardRow
              key={pt.key}
              label={t(pt.labelKey)}
              hint={t(pt.hintKey)}
              onClick={() => onPick?.(pt)}
              disabled={busy}
            />
          ))}
        </CardRows>
      </div>
    </AriaCard>
  );
};

export default ProjectTypeCard;
