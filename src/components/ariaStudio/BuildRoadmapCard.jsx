import React from 'react';
import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import { CREDIT_COSTS } from '../../lib/credits';
import AriaCard from './AriaCard';
import { CardTop } from './CardTop';
import { CardRow, CardRows } from './CardRows';

// HOW DO YOU WANT TO START? — the first card of a build typed in chat.
//
// Duet's card (GENIUS, Dec 19 2026): one drawn icon, a question, a line under it, and the
// two ways in as rows, each with what it costs on the row itself. The six sections used to
// be listed here too; the section cards that follow now carry them as a stepper, so they
// are shown where they are being worked through rather than all at once up front.
//
// `onUploadInstead` is optional — without it the card offers starting fresh alone, so any
// surface that only builds from scratch is unaffected. `status` is still accepted for
// callers that pass it; the card no longer shows it.
const BuildRoadmapCard = ({ onStart, starting, onUploadInstead }) => {
  const { t } = useTranslation();
  return (
    <AriaCard cardKey="roadmap">
      <div className="ar-build w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardTop
          icon={FileText}
          title={t('ariaStudio.buildRoadmap.title')}
          body={t('ariaStudio.buildRoadmap.body')}
        />
        {/* Both rows share `starting`: two taps in the same beat would create two drafts. */}
        <CardRows>
          <CardRow
            label={
              starting
                ? t('ariaStudio.buildRoadmap.settingUp')
                : t('ariaStudio.buildRoadmap.startBuilding')
            }
            hint={t('ariaStudio.buildRoadmap.startHint')}
            meta={t('ariaStudio.buildRoadmap.free')}
            onClick={onStart}
            disabled={starting}
          />
          {onUploadInstead && (
            <CardRow
              label={t('ariaStudio.buildRoadmap.uploadTitle')}
              hint={t('ariaStudio.buildRoadmap.uploadBody')}
              meta={t('ariaStudio.buildRoadmap.uploadCost', { n: CREDIT_COSTS.CREATE_FROM_UPLOAD })}
              onClick={onUploadInstead}
              disabled={starting}
            />
          )}
        </CardRows>
      </div>
    </AriaCard>
  );
};

export default BuildRoadmapCard;
