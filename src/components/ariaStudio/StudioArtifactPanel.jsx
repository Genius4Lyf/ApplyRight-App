import React, { useRef, useState } from 'react';
import { Check, ChevronDown, Eye, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAriaStudio } from '../../context/AriaStudioContext';
import { bandOf } from '../../lib/applicationInsights';
import { UNTITLED_CV } from '../../lib/cvTitle';
import { BAND_TEXT, BAND_RULEBG } from '../../lib/noteStyles';
import {
  buildProgress,
  BUILD_SECTIONS,
  sectionLabel,
  withoutBlankEntries,
} from '../../lib/studioFlow';
import AriaOrbit from '../cv/AriaOrbit';
import useOrbitSize from '../../hooks/useOrbitSize';

// A ring that fills as the number grows. Drawn in SVG so it stays crisp at any size; the
// track is the faintest slate so an empty ring still reads as a ring, not as nothing.
const RING_STROKE = {
  ok: 'stroke-emerald-500',
  warn: 'stroke-amber-500',
  bad: 'stroke-rose-500',
  neutral: 'stroke-slate-400',
  ink: 'stroke-slate-900 dark:stroke-slate-100',
};

export const HealthRing = ({ value, tone = 'ok', children }) => {
  const size = 92;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-slate-100 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={`${RING_STROKE[tone] || RING_STROKE.ok} transition-[stroke-dashoffset] duration-700 ease-out`}
          style={pct === 0 ? { opacity: 0 } : undefined}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
};

// White card, one outline, a whisper of shadow. Shared by every block in the panel so the
// whole sheet reads as one set instead of grey slabs.
const CARD =
  'rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:border-slate-800 dark:bg-slate-900';
const BLOCK_LABEL =
  'mb-2.5 px-1 text-[13px] sm:text-[11.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500';
const ENTRY_TITLE =
  'text-[15px] sm:text-[13px] font-semibold leading-snug text-slate-800 dark:text-slate-100';
const ENTRY_META = 'mt-0.5 text-[13px] sm:text-[11.5px] text-slate-400 dark:text-slate-500';
const ENTRY_BULLET =
  'list-disc text-[14px] sm:text-[12.5px] leading-relaxed text-slate-600 marker:text-emerald-400 dark:text-slate-300 dark:marker:text-emerald-500';

// The right rail — a standing summary of where the tailored CV is right now: the role
// it's aimed at, the fit score, the per-section dots, and what the job keeps asking for
// that the CV still doesn't say.
//
// Reads entirely from the persisted `studioScan` snapshot on the draft, so it survives a
// refresh without re-scanning (and without re-charging).
const StudioArtifactPanel = ({ onClose, onViewCv, bare = false }) => {
  const { t } = useTranslation();
  const orbitSize = useOrbitSize(44);
  const { cvData, renameCv } = useAriaStudio();
  const [openSection, setOpenSection] = useState(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const nameInput = useRef(null);

  // Open while the field is up. A ref, not the state, so the blur that can follow Enter or
  // Escape (the field leaving the page) does nothing a second time.
  const nameOpen = useRef(false);

  const startNameEdit = () => {
    setNameDraft(cvData?.title || UNTITLED_CV);
    nameOpen.current = true;
    setEditingName(true);
    window.requestAnimationFrame?.(() => nameInput.current?.select());
  };
  // A name cleared to nothing goes back to "Untitled CV" rather than leaving the CV blank.
  const commitName = () => {
    if (!nameOpen.current) return;
    nameOpen.current = false;
    setEditingName(false);
    renameCv?.(nameDraft.trim() || UNTITLED_CV);
  };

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
                <dt className="text-[12.5px] sm:text-[11px] text-slate-400 dark:text-slate-500">
                  {t(`ariaStudio.contactConfirm.fields.${field}.label`)}
                </dt>
                <dd className="break-words text-[14.5px] sm:text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-200">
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
                <p className={ENTRY_TITLE}>
                  {role.title || t('ariaStudio.studioArtifactPanel.untitledRole')}
                  {role.company && (
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {' '}
                      · {role.company}
                    </span>
                  )}
                </p>
                {(role.startDate || role.endDate || role.isCurrent) && (
                  <p className={ENTRY_META}>
                    {role.startDate || ''}
                    {' – '}
                    {role.isCurrent ? t('ariaStudio.pinnedEntry.present') : role.endDate || ''}
                  </p>
                )}
                {bullets.length > 0 && (
                  <ul className="mt-2 space-y-1.5 pl-4">
                    {bullets.map((bullet, bulletIndex) => (
                      <li key={`${bullet}-${bulletIndex}`} className={ENTRY_BULLET}>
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
                <p className={ENTRY_TITLE}>
                  {project.title || t('ariaStudio.studioArtifactPanel.untitledProject')}
                </p>
                {bullets.length > 0 && (
                  <ul className="mt-2 space-y-1.5 pl-4">
                    {bullets.map((bullet, bulletIndex) => (
                      <li key={`${bullet}-${bulletIndex}`} className={ENTRY_BULLET}>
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
              <p className={ENTRY_TITLE}>
                {entry.degree}
                {entry.school && (
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    {' '}
                    · {entry.school}
                  </span>
                )}
              </p>
              {entry.graduationDate && <p className={ENTRY_META}>{entry.graduationDate}</p>}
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
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill, index) => (
            <span
              key={`${skill}-${index}`}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[13.5px] sm:text-[11.5px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              {skill}
            </span>
          ))}
        </div>
      );
    }

    return (
      <p className="text-[14.5px] sm:text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">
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
      {/* Header: the CV's name, which a tap turns into a text field (GENIUS, Dec 20 2026:
        no "CV health" tag here; "touch on it and it enters the edit text mode"). The field
        has no border: the name just turns selected, and tapping anywhere else saves it. In a
        tailoring session the role it is aimed at sits under the name; a build has no job
        yet, so it shows nothing there rather than a "Tailored copy" line that isn't true. */}
      <div className="shrink-0 px-5 pt-5 pb-2 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {cvData && editingName ? (
            <input
              ref={nameInput}
              value={nameDraft}
              maxLength={80}
              onChange={(event) => setNameDraft(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitName();
                } else if (event.key === 'Escape') {
                  nameOpen.current = false;
                  setEditingName(false);
                }
              }}
              aria-label={t('ariaStudio.studioArtifactPanel.cvName')}
              placeholder={UNTITLED_CV}
              enterKeyHint="done"
              className="-mx-1.5 block w-[calc(100%+0.75rem)] rounded-lg bg-transparent px-1.5 py-0.5 text-[21px] sm:text-[16px] font-semibold tracking-tight text-slate-900 caret-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-50 dark:caret-white"
            />
          ) : cvData ? (
            <button
              type="button"
              onClick={startNameEdit}
              aria-label={t('ariaStudio.studioArtifactPanel.renameCv', {
                name: cvData.title || UNTITLED_CV,
              })}
              className="-mx-1.5 block max-w-[calc(100%+0.75rem)] truncate rounded-lg px-1.5 py-0.5 text-left text-[21px] sm:text-[16px] font-semibold tracking-tight text-slate-900 transition-colors hover:bg-slate-100 dark:text-slate-50 dark:hover:bg-slate-800"
            >
              {cvData.title || UNTITLED_CV}
            </button>
          ) : (
            <p className="py-0.5 text-[21px] sm:text-[16px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {t('ariaStudio.studioArtifactPanel.noCvYet')}
            </p>
          )}
          {!isBuild && (
            <p className="mt-0.5 text-[14px] sm:text-[12px] text-slate-500 dark:text-slate-400 truncate">
              {[
                t('ariaStudio.studioArtifactPanel.tailoredCopy'),
                brief?.role || targetJob?.title,
                brief?.company,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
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
          className={`h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-none space-y-6 ${
            // As a full-screen sheet the side padding is the only thing between the
            // content and the bezel, so it can be narrower than it is beside the chat.
            bare ? 'px-5 pt-4 pb-6' : 'px-5 pt-4 pb-6'
          }`}
        >
          {/* Health: a ring that fills as sections are finished, the count in words beside
            it, and one plain line on what happens next. The ring is green, never red: at
            the start of a build every CV is 0%, and a red ring would read as a warning
            about something nobody did wrong. */}
          <div className={`${CARD} flex items-center gap-4 p-4`}>
            <HealthRing value={progress.percent} tone="ok">
              <span className="text-[22px] sm:text-[20px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
                {progress.percent}%
              </span>
            </HealthRing>
            <div className="min-w-0">
              <p className="text-[17px] sm:text-[14.5px] font-semibold leading-snug text-slate-900 dark:text-slate-50">
                {t('ariaStudio.studioArtifactPanel.sectionsDoneCount', {
                  done: progress.done,
                  total: progress.total,
                })}
              </p>
              <p className="mt-1 text-[14px] sm:text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                {progress.total > 0 && progress.done === progress.total
                  ? t('ariaStudio.studioArtifactPanel.healthHintDone')
                  : t('ariaStudio.studioArtifactPanel.healthHintBuilding')}
              </p>
            </div>
          </div>

          <div>
            <p className={BLOCK_LABEL}>{t('ariaStudio.studioArtifactPanel.capturedSoFar')}</p>
            <ul
              className={`${CARD} divide-y divide-slate-100 overflow-hidden dark:divide-white/[0.06]`}
            >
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
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      {/* Done is a filled check, in progress a half-filled amber ring, not
                          started an empty dashed circle: three shapes, so the state reads
                          without relying on colour alone. The status beside it is plain
                          text, with no tag behind it (GENIUS, 2026-12-19). */}
                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          done
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : inProgress
                              ? 'border-2 border-amber-400'
                              : 'border-[1.5px] border-dashed border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {done ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        ) : inProgress ? (
                          <span className="h-2 w-2 rounded-full bg-amber-400" />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[16px] sm:text-[13.5px] font-medium text-slate-800 dark:text-slate-100">
                        {t(s.labelKey)}
                      </span>
                      <span
                        className={`shrink-0 text-[13px] sm:text-[11.5px] font-medium ${
                          done
                            ? 'text-slate-500 dark:text-slate-400'
                            : inProgress
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {statusLabel}
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 text-slate-300 transition-transform duration-200 dark:text-slate-600 ${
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
                        <div className="pb-4 pl-[52px] pr-4">{renderCapturedSection(s.key)}</div>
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-[15px] sm:text-[13px] font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  <Eye className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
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
          className={`h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-none space-y-6 ${
            // As a full-screen sheet the side padding is the only thing between the
            // content and the bezel, so it can be narrower than it is beside the chat.
            bare ? 'px-5 pt-4 pb-6' : 'px-5 pt-4 pb-6'
          }`}
        >
          {/* Overall: the fit score inside a ring in its band's colour. */}
          <div className={`${CARD} flex items-center gap-4 p-4`}>
            <HealthRing value={score ?? 0} tone={score == null ? 'neutral' : band}>
              <span
                className={`text-[24px] sm:text-[22px] font-semibold leading-none tracking-tight tabular-nums ${BAND_TEXT[band]}`}
              >
                {score ?? '—'}
              </span>
              <span className="mt-0.5 text-[11px] sm:text-[10px] text-slate-400 dark:text-slate-500">
                {t('ariaStudio.common.outOf100')}
              </span>
            </HealthRing>
            <div className="min-w-0">
              <p className="text-[17px] sm:text-[14.5px] font-semibold text-slate-900 dark:text-slate-50">
                {t('ariaStudio.studioArtifactPanel.fit')}
              </p>
              {(brief?.role || targetJob?.title) && (
                <p className="mt-1 text-[14px] sm:text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {[brief?.role || targetJob?.title, brief?.company].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Sections: one card, a row each, with a short bar that fills to the score. */}
          <div>
            <p className={BLOCK_LABEL}>{t('ariaStudio.studioArtifactPanel.sections')}</p>
            <ul
              className={`${CARD} divide-y divide-slate-100 overflow-hidden dark:divide-white/[0.06]`}
            >
              {sections.map((s) => (
                <li key={s.key} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1 truncate text-[16px] sm:text-[13.5px] font-medium text-slate-800 dark:text-slate-100">
                    {sectionLabel(t, s)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  >
                    <span
                      className={`block h-full rounded-full ${BAND_RULEBG[s.band] || 'bg-slate-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, Number(s.score) || 0))}%` }}
                    />
                  </span>
                  <span
                    className={`w-7 shrink-0 text-right text-[14px] sm:text-[12px] font-semibold tabular-nums ${BAND_TEXT[s.band] || BAND_TEXT.neutral}`}
                  >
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

          {/* Still missing: white chips, the same as the skills chips in a build. */}
          {missingKeywords.length > 0 && (
            <div>
              <p className={BLOCK_LABEL}>{t('ariaStudio.studioArtifactPanel.stillNotMentioned')}</p>
              <div className="flex flex-wrap gap-1.5">
                {missingKeywords.map((k) => (
                  <span
                    key={k}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[13.5px] sm:text-[11.5px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
