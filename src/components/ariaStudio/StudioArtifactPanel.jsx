import React, { useState } from 'react';
import { ChevronDown, Eye, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAriaStudio } from '../../context/AriaStudioContext';
import { bandOf } from '../../lib/applicationInsights';
import { BAND_TEXT, BAND_RULEBG } from '../../lib/noteStyles';
import {
  buildProgress,
  BUILD_SECTIONS,
  sectionLabel,
  withoutBlankEntries,
} from '../../lib/studioFlow';
import AriaOrbit from '../cv/AriaOrbit';
import useOrbitSize from '../../hooks/useOrbitSize';

// The right rail — a standing summary of where the tailored CV is right now: the role
// it's aimed at, the fit score, the per-section dots, and what the job keeps asking for
// that the CV still doesn't say.
//
// Reads entirely from the persisted `studioScan` snapshot on the draft, so it survives a
// refresh without re-scanning (and without re-charging).
const StudioArtifactPanel = ({ onClose, onViewCv, bare = false }) => {
  const { t } = useTranslation();
  const orbitSize = useOrbitSize(44);
  const { cvData } = useAriaStudio();
  const [openSection, setOpenSection] = useState(null);

  const scan = cvData?.studioScan;
  const targetJob = cvData?.targetJob;
  const brief = targetJob?.brief;
  const sections = scan?.sections || [];
  const score = scan?.fitScore;
  const band = bandOf(score);

  // Missing keywords across the JD-relevant sections, deduped and must-haves first.
  // The panel answers "what am I still not saying?" — one list, not six.
  const missingKeywords = [...new Set(sections.flatMap((s) => s.missingKeywords || []))].slice(
    0,
    10
  );

  // A build session has no job to match against yet, so the job-match block would be
  // six empty rows. It shows the document's own health instead — the same
  // getCompletionStatus figure the sidebar and the Dashboard use, derived live.
  const isBuild = cvData?.studioKind === 'build';
  const progress = buildProgress(cvData, cvData?.coachChats?.studio || []);
  const capturedCv = withoutBlankEntries(cvData);
  const roles = capturedCv.experience || [];
  const projects = capturedCv.projects || [];
  const education = capturedCv.education || [];
  const certifications = cvData?.certifications || [];
  const skills = (cvData?.skills || [])
    .map((skill) => (typeof skill === 'string' ? skill : skill?.name))
    .filter(Boolean);
  const summary = (cvData?.professionalSummary || '').trim();
  const contact = cvData?.personalInfo || {};

  const lines = (description) =>
    (description || '')
      .split('\n')
      .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
      .filter(Boolean);

  const hasCaptured = {
    // CONTACT IS NOT LIKE THE OTHERS. Every new build session is seeded with the name,
    // email and links from the user's ACCOUNT before the conversation starts, so "this
    // field has a value" is no evidence the user has told us anything here — and a panel
    // headed "Captured so far" saying Contact is in progress, on a session where nothing
    // has been asked yet, is simply wrong.
    //
    // buildProgress already draws this distinction for done/not-done (it holds Contact
    // open until ContactConfirmCard saves). Reusing its answer keeps ONE rule instead of
    // a second, softer one that calls the same prefill "in progress". It also means
    // Contact has no half-state, which is honest: it is a single confirmation, not a
    // section you can be part-way through.
    contact: progress.status.contact,
    experience: roles.length > 0,
    projects: projects.length > 0,
    education: education.length > 0 || certifications.length > 0,
    skills: skills.length > 0,
    summary: !!summary,
  };

  const emptyCaptured = (
    <p className="text-[14px] sm:text-[12px] italic leading-relaxed text-slate-400 dark:text-slate-500">
      {t('ariaStudio.studioArtifactPanel.nothingCapturedYet')}
    </p>
  );

  const renderCapturedSection = (key) => {
    if (!hasCaptured[key]) return emptyCaptured;

    if (key === 'contact') {
      const contactFields = ['fullName', 'email', 'phone', 'address', 'linkedin', 'website'].filter(
        (field) => (contact[field] || '').trim()
      );
      return (
        <div className="space-y-2">
          {contact.photoUrl && (
            <img
              src={contact.photoUrl}
              alt={t('ariaStudio.contactConfirm.photoPreviewAlt')}
              className="h-10 w-10 rounded-full border border-slate-200 object-cover dark:border-slate-700"
            />
          )}
          <dl className="space-y-1.5">
            {contactFields.map((field) => (
              <div key={field} className="min-w-0">
                <dt className="text-[12px] sm:text-[10.5px] text-slate-400 dark:text-slate-500">
                  {t(`ariaStudio.contactConfirm.fields.${field}.label`)}
                </dt>
                <dd className="break-words text-[14px] sm:text-[12px] leading-relaxed text-slate-700 dark:text-slate-300">
                  {contact[field]}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      );
    }

    if (key === 'experience') {
      return (
        <div className="space-y-3">
          {roles.map((role, index) => {
            const bullets = lines(role.description);
            return (
              <div key={role._sortId || `${role.title}-${index}`}>
                <p className="text-[11.5px] font-semibold leading-snug text-slate-800 dark:text-slate-200">
                  {role.title || t('ariaStudio.studioArtifactPanel.untitledRole')}
                  {role.company && (
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {' '}
                      · {role.company}
                    </span>
                  )}
                </p>
                {(role.startDate || role.endDate || role.isCurrent) && (
                  <p className="mt-0.5 text-[12px] sm:text-[10.5px] text-slate-400 dark:text-slate-500">
                    {role.startDate || ''}
                    {' – '}
                    {role.isCurrent ? t('ariaStudio.pinnedEntry.present') : role.endDate || ''}
                  </p>
                )}
                {bullets.length > 0 && (
                  <ul className="mt-1.5 space-y-1 pl-3">
                    {bullets.map((bullet, bulletIndex) => (
                      <li
                        key={`${bullet}-${bulletIndex}`}
                        className="list-disc text-[13.5px] sm:text-[11.5px] leading-relaxed text-slate-600 marker:text-slate-300 dark:text-slate-400 dark:marker:text-slate-600"
                      >
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (key === 'projects') {
      return (
        <div className="space-y-3">
          {projects.map((project, index) => {
            const bullets = lines(project.description);
            return (
              <div key={project._sortId || `${project.title}-${index}`}>
                <p className="text-[11.5px] font-semibold leading-snug text-slate-800 dark:text-slate-200">
                  {project.title || t('ariaStudio.studioArtifactPanel.untitledProject')}
                </p>
                {bullets.length > 0 && (
                  <ul className="mt-1.5 space-y-1 pl-3">
                    {bullets.map((bullet, bulletIndex) => (
                      <li
                        key={`${bullet}-${bulletIndex}`}
                        className="list-disc text-[13.5px] sm:text-[11.5px] leading-relaxed text-slate-600 marker:text-slate-300 dark:text-slate-400 dark:marker:text-slate-600"
                      >
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (key === 'education') {
      return (
        <div className="space-y-3">
          {education.map((entry, index) => (
            <div key={entry._sortId || `${entry.degree}-${index}`}>
              <p className="text-[11.5px] font-semibold leading-snug text-slate-800 dark:text-slate-200">
                {entry.degree}
                {entry.school && (
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    {' '}
                    · {entry.school}
                  </span>
                )}
              </p>
              {entry.graduationDate && (
                <p className="mt-0.5 text-[12px] sm:text-[10.5px] text-slate-400 dark:text-slate-500">
                  {entry.graduationDate}
                </p>
              )}
            </div>
          ))}
          {certifications.length > 0 && (
            <div>
              <p className="text-[12px] sm:text-[10.5px] text-slate-400 dark:text-slate-500">
                {t('ariaStudio.studioArtifactPanel.certifications')}
              </p>
              <ul className="mt-1.5 space-y-1">
                {certifications.map((certificate, index) => (
                  <li
                    key={`${certificate.name}-${index}`}
                    className="text-[13.5px] sm:text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-400"
                  >
                    {certificate.name}
                    {certificate.issuer ? ` · ${certificate.issuer}` : ''}
                    {certificate.date ? ` · ${certificate.date}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }

    if (key === 'skills') {
      return (
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          {skills.map((skill, index) => (
            <span
              key={`${skill}-${index}`}
              className="text-[13.5px] sm:text-[11.5px] text-slate-600 dark:text-slate-400"
            >
              {skill}
            </span>
          ))}
        </div>
      );
    }

    return (
      <p className="text-[14px] sm:text-[12px] leading-relaxed text-slate-600 dark:text-slate-400">
        {summary}
      </p>
    );
  };

  return (
    <aside
      className={`h-full min-h-0 overflow-hidden flex flex-col ${
        bare ? '' : 'border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
      }`}
    >
      {/* Header: the CV's name first, what this panel is beneath it in plain grey. No
        rule under it — the space does the separating. */}
      <div className="shrink-0 px-5 pt-5 pb-1 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[19px] sm:text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 truncate">
            {cvData?.title || t('ariaStudio.studioArtifactPanel.noCvYet')}
          </p>
          <p className="mt-0.5 text-[14px] sm:text-[12px] text-slate-500 dark:text-slate-400 truncate">
            {[
              t('ariaStudio.studioArtifactPanel.tailoredCopy'),
              brief?.role || targetJob?.title,
              brief?.company,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {targetJob?.source === 'ai_drafted' && (
            <p className="mt-0.5 text-[12px] sm:text-[10.5px] text-slate-400 dark:text-slate-500 truncate">
              {t('ariaStudio.jobCapture.draftedTag')}
            </p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('ariaStudio.studioArtifactPanel.closePanel')}
            className="shrink-0 -mr-2 -mt-1 w-9 h-9 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        )}
      </div>

      {isBuild ? (
        /* BUILD MODE — the document's own progress, not a job match. */
        <div
          className={`h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-none space-y-7 ${
            // As a full-screen sheet the side padding is the only thing between the
            // content and the bezel, so it can be narrower than it is beside the chat.
            bare ? 'px-5 pt-4 pb-6' : 'px-5 pt-4 pb-6'
          }`}
        >
          {/* Health: one big calm number, a thin bar, and the count in words. The number
            is ink, not a red/amber/green grade — at the start of a build every CV is 0%,
            and painting that red reads as a warning about something nobody did wrong. */}
          <div>
            <p className="text-[14px] sm:text-[12px] font-medium text-slate-500 dark:text-slate-400">
              {t('ariaStudio.studioArtifactPanel.cvHealth')}
            </p>
            <p className="mt-1 text-[40px] sm:text-[32px] leading-none font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
              {progress.percent}%
            </p>
            <div
              aria-hidden="true"
              className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${
                  progress.percent >= 100 ? 'bg-emerald-500' : 'bg-slate-900 dark:bg-slate-100'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }}
              />
            </div>
            <p className="mt-2 text-[14px] sm:text-[12px] text-slate-500 dark:text-slate-400">
              {t('ariaStudio.studioArtifactPanel.sectionsDoneCount', {
                done: progress.done,
                total: progress.total,
              })}
            </p>
          </div>

          <div>
            <p className="text-[14px] sm:text-[12px] font-medium text-slate-500 dark:text-slate-400 mb-2">
              {t('ariaStudio.studioArtifactPanel.capturedSoFar')}
            </p>
            <ul className="-mx-2 space-y-0.5">
              {BUILD_SECTIONS.map((s) => {
                const done = progress.status[s.key];
                const inProgress = !done && hasCaptured[s.key];
                const isOpen = openSection === s.key;
                const statusLabel = done
                  ? t('ariaStudio.studioArtifactPanel.complete')
                  : inProgress
                    ? t('ariaStudio.studioArtifactPanel.inProgress')
                    : t('ariaStudio.studioArtifactPanel.notStarted');
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => setOpenSection(isOpen ? null : s.key)}
                      aria-expanded={isOpen}
                      aria-controls={`artifact-captured-${s.key}`}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/60"
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          done
                            ? 'bg-emerald-500'
                            : inProgress
                              ? 'bg-amber-500'
                              : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex flex-1 items-baseline justify-between gap-3">
                        <span className="truncate text-[16px] sm:text-[13.5px] text-slate-800 dark:text-slate-100">
                          {t(s.labelKey)}
                        </span>
                        <span
                          className={`shrink-0 text-[13px] sm:text-[11.5px] ${
                            done
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : inProgress
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 dark:text-slate-500 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      id={`artifact-captured-${s.key}`}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                        isOpen
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'pointer-events-none grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="pb-3 pl-7 pr-2 pt-0.5">{renderCapturedSection(s.key)}</div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="sr-only">
              {BUILD_SECTIONS.map((s) =>
                t('ariaStudio.studioArtifactPanel.srSectionLine', {
                  label: t(s.labelKey),
                  status: progress.status[s.key]
                    ? t('ariaStudio.studioArtifactPanel.srDone')
                    : hasCaptured[s.key]
                      ? t('ariaStudio.studioArtifactPanel.srInProgress')
                      : t('ariaStudio.studioArtifactPanel.srNotStarted'),
                })
              ).join(' ')}
            </p>
            {progress.total > 0 && progress.done === progress.total && onViewCv && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={onViewCv}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-[15px] sm:text-[13px] font-medium text-white transition-colors hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {t('ariaStudio.studioArtifactPanel.viewCv')}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : !scan ? (
        /* IDLE — Aria's orbit, larger and slowly turning. Reuses the shared AriaOrbit
           and the global .aria-orbit keyframes; `working` is what drives the rotation,
           so there's no second animation to maintain. */
        <div className="flex-1 min-h-0 flex items-center justify-center p-6">
          <div className="max-w-[230px] text-center">
            <span className="aria-orbit-slow inline-block">
              <AriaOrbit size={orbitSize} working />
            </span>
            <p className="mt-4 text-[15px] sm:text-[13px] font-medium text-slate-700 dark:text-slate-200">
              {t('ariaStudio.studioArtifactPanel.standingBy')}
            </p>
            <p className="mt-1.5 text-[14px] sm:text-[12.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {cvData?._id
                ? t('ariaStudio.studioArtifactPanel.emptyWithCv')
                : t('ariaStudio.studioArtifactPanel.emptyNoCv')}
            </p>
          </div>
        </div>
      ) : (
        <div
          className={`h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-none space-y-7 ${
            // As a full-screen sheet the side padding is the only thing between the
            // content and the bezel, so it can be narrower than it is beside the chat.
            bare ? 'px-5 pt-4 pb-6' : 'px-5 pt-4 pb-6'
          }`}
        >
          {/* Overall */}
          <div>
            <p className="text-[14px] sm:text-[12px] font-medium text-slate-500 dark:text-slate-400">
              {t('ariaStudio.studioArtifactPanel.fit')}
            </p>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span
                className={`text-[40px] sm:text-[32px] leading-none font-semibold tracking-tight tabular-nums ${BAND_TEXT[band]}`}
              >
                {score ?? '—'}
              </span>
              <span className="text-[14px] sm:text-[12px] text-slate-400 dark:text-slate-500">
                {t('ariaStudio.common.outOf100')}
              </span>
            </div>
          </div>

          {/* Section dots */}
          <div>
            <p className="text-[14px] sm:text-[12px] font-medium text-slate-500 dark:text-slate-400 mb-2">
              {t('ariaStudio.studioArtifactPanel.sections')}
            </p>
            <ul className="space-y-2.5">
              {sections.map((s) => (
                <li key={s.key} className="flex items-center gap-2.5">
                  <span
                    className={`shrink-0 w-1.5 h-1.5 rounded-full ${BAND_RULEBG[s.band] || 'bg-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-[16px] sm:text-[13.5px] text-slate-800 dark:text-slate-100">
                    {sectionLabel(t, s)}
                  </span>
                  <span className="shrink-0 text-[14px] sm:text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
                    {s.score}
                  </span>
                </li>
              ))}
            </ul>
            <p className="sr-only">
              {sections
                .map((s) =>
                  t('ariaStudio.studioArtifactPanel.srSectionLine', {
                    label: sectionLabel(t, s),
                    status:
                      // 'neutral' is a DISMISSED section — unscored by the user's own
                      // choice. It has to be named before the final else, which is the
                      // 'bad' case: without this, the one section they marked
                      // not-applicable was the one announced to a screen reader as
                      // "poor" — the sighted row is muted slate and says the opposite.
                      s.band === 'neutral'
                        ? t('ariaStudio.sectionBreakdown.notApplicable')
                        : s.band === 'ok'
                          ? t('ariaStudio.studioArtifactPanel.srGood')
                          : s.band === 'warn'
                            ? t('ariaStudio.studioArtifactPanel.srNeedsWork')
                            : t('ariaStudio.studioArtifactPanel.srPoor'),
                  })
                )
                .join(' ')}
            </p>
          </div>

          {/* Still missing */}
          {missingKeywords.length > 0 && (
            <div>
              <p className="text-[14px] sm:text-[12px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                {t('ariaStudio.studioArtifactPanel.stillNotMentioned')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {missingKeywords.map((k) => (
                  <span
                    key={k}
                    className="text-[13px] sm:text-[11.5px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    {k}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

export default StudioArtifactPanel;
