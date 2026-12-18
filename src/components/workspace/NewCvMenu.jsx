import React from 'react';
import { FilePlus2, ClipboardCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// The ways to start something in the workspace sidebar.
//
// "New CV" is ONE action now: build it with Aria. It used to open a menu offering the
// step-by-step CV builder beside Aria, and that older path was retired on 2026-12-18 —
// a menu with a single entry is a click that asks a question with one answer. The
// builder's existing drafts can still be opened from where they are listed.
//
// UPLOADING AN EXISTING CV IS NOT HERE, deliberately. Aria owns that: her build session
// takes a file at the point where it knows the career stage and the target job.
//
// "Check a job" is shown only where a surface passes `onInterview`. Aria Studio's own
// sidebar no longer does (see SessionRail); the workspace sidebar still does.
const NewCvMenu = ({ onBuildWithAria, onInterview, newCvPrimary = true }) => {
  const { t } = useTranslation();

  const shape =
    'flex-1 min-w-0 justify-center gap-1.5 px-2 py-2 text-[15px] sm:text-[12.5px] focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100';

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => onBuildWithAria?.()}
        aria-label={t('workspace.newCv.aria')}
        className={`${newCvPrimary ? 'btn-primary' : 'btn-secondary'} ${shape}`}
      >
        <FilePlus2 className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
        <span className="whitespace-nowrap">{t('workspace.newCv.label')}</span>
      </button>

      {onInterview && (
        <button
          type="button"
          onClick={onInterview}
          aria-label={t('workspace.interview.label')}
          className={`btn-secondary ${shape}`}
        >
          <ClipboardCheck className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
          <span className="whitespace-nowrap">{t('workspace.interview.short')}</span>
        </button>
      )}
    </div>
  );
};

export default NewCvMenu;
