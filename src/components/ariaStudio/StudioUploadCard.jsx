import React from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import AriaCard from './AriaCard';
import { CardQuietLink, CardTop } from './CardTop';
import CreditGate from '../CreditGate';
import CVUploader from '../CVUploader';
import { CREDIT_COSTS } from '../../lib/credits';

// The Studio's upload step — the one place a CV enters a build session as a file.
//
// It stands exactly where the contact step otherwise would: career stage and the target
// job are already answered, so the document lands into a session that knows who the user
// is and what they're aiming at.
//
// Two things this card is careful about:
//
//  1. THE PRICE IS STATED BEFORE THE FILE PICKER, not after. CreditGate additionally
//     blocks the whole thing when the balance is short, so nobody chooses a file, waits,
//     and only then learns they can't afford it.
//
//  2. IT ALWAYS HAS A WAY OUT. "I'll type it out instead" drops straight into the normal
//     build conversation. An upload that fails, or a CV the user can't find, must never
//     be the end of the session.
const StudioUploadCard = ({ draftId, onImported, onSkip }) => {
  const { t } = useTranslation();
  const cost = CREDIT_COSTS.CREATE_FROM_UPLOAD;

  // Duet's card: one icon, the ask, the price beside the title, then the file picker and a
  // quiet way out along the bottom edge.
  return (
    <AriaCard cardKey="upload">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl rounded-tl-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardTop
          icon={Upload}
          title={t('ariaStudio.chat.upload.title')}
          meta={t('ariaStudio.buildRoadmap.uploadCost', { n: cost })}
          body={t('ariaStudio.chat.upload.verbatimNote')}
        />

        <div className="px-4 pb-4">
          <CreditGate cost={cost} layout="card">
            <CVUploader
              embedded
              endpoint="/studio/upload-import"
              fields={{ draftId }}
              submitLabel={t('ariaStudio.chat.upload.submit')}
              busyLabel={t('ariaStudio.chat.upload.busy')}
              onUploadSuccess={onImported}
            />
          </CreditGate>
        </div>

        <CardQuietLink onClick={onSkip}>{t('ariaStudio.chat.upload.typeInstead')}</CardQuietLink>
      </div>
    </AriaCard>
  );
};

export default StudioUploadCard;
