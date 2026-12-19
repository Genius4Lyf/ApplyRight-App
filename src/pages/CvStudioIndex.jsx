import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkspaceSidebar } from '../hooks/useWorkspaceSidebar';
import WorkspaceShell from '../components/workspace/WorkspaceShell';
import SidebarToggle from '../components/workspace/SidebarToggle';
import ChatButton from '../components/workspace/ChatButton';

// The CV Studio with no CV open — the address the studio needs in order to be LINKABLE,
// and the counterpart of /cv-builder.
//
// The studio itself is /resume/:id: it is a document surface, so until now it had no
// address that did not already name a document. That is why nothing on the dashboard
// could point at it — there was nowhere to point. This is that nowhere.
//
// Not a list page returning. There is no deck and no search: the list is the sidebar, the
// same Completed CVs sidebar every other surface carries, and this is only the frame that
// holds it when no document is loaded — so the frame stays a sentence, and every control
// lives in the one place that has them.
const CvStudioIndex = () => {
  const { t } = useTranslation();
  const { openSidebar, sidebar, inlineSidebar, railInline, pagePush } = useWorkspaceSidebar({
    scope: 'cvStudio',
    persistent: true,
    chatStyle: true,
  });

  useEffect(() => {
    // Only where the list has no inline home. Wide, it is already a column on screen, and
    // opening a drawer over it would be showing the same list twice.
    if (!railInline) openSidebar();
    // Once, on arrival — reopening every render would make it impossible to close.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const header = (
    <div className="shrink-0 flex items-center gap-2.5 px-3 pt-3 pb-1">
      {!railInline && <SidebarToggle onClick={openSidebar} />}
      <span className="text-[17px] sm:text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
        {t('workspace.cvStudio.title')}
      </span>
      {!railInline && <ChatButton className="ml-auto" />}
    </div>
  );

  return (
    <WorkspaceShell
      sidebar={sidebar}
      inlineSidebar={inlineSidebar}
      header={header}
      pagePush={pagePush}
    >
      {/* JUST THE SENTENCE. This used to repeat the New CV menu, which sits three inches
          away at the top of the sidebar — the same two buttons twice on one screen, and
          the copy underneath pointing at the sidebar while the controls sat here. The
          blurb names the sidebar and the sidebar carries the controls.

          Nobody is stranded by that. Where the panel is a column it is always on screen;
          where it is a drawer this page opens it on arrival, and the header keeps a
          toggle to bring it back. */}
      <div className="flex h-full items-center justify-center px-6">
        <div className="w-full max-w-xs text-center">
          <h1 className="font-heading text-xl font-bold text-slate-900 dark:text-slate-100">
            {t('workspace.cvStudio.indexTitle')}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t('workspace.cvStudio.indexBlurb')}
          </p>
        </div>
      </div>
    </WorkspaceShell>
  );
};

export default CvStudioIndex;
