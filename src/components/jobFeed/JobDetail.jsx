import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bookmark, Check, ChevronLeft, ArrowUpRight, FileText } from 'lucide-react';
import jobFeedService from '../../services/jobFeedService';
import AriaLoader from '../ui/AriaLoader';
import { descriptionBlocks, placeOf, postedWhen } from './jobText';

// ONE JOB, AND HOW THE CV FITS IT (voice plan stage 5).
//
// The top of the mockup GENIUS approved: company, the title in the serif, where and when it
// was posted, a link back to the original post, then "How you fit" as a plain checklist.
// A requirement is ticked only when the CV already shows it; the rest say "Not on your CV",
// which is a gap to talk about, never a mark against the person.
//
// Calling or chatting with ARIA to tailor a copy for this job is stage 6, so it is not here.
const FIRST_ROWS = 4;
// Blocks shown before "Read more".
const DESC_PREVIEW_BLOCKS = 5;

const JobDetail = ({ id, onBack, onSavedChange }) => {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [readMore, setReadMore] = useState(false);
  const [saving, setSaving] = useState(false);
  // The CV the fit is checked against. Empty means the server's pick: the CV that ranks
  // highest on this job out of all of the person's CVs.
  const [cvId, setCvId] = useState('');
  const [picking, setPicking] = useState(false);

  const load = useCallback(
    () =>
      jobFeedService
        .getJob(id, cvId)
        .then((d) => {
          setError(false);
          setData(d);
        })
        .catch(() => setError(true)),
    [id, cvId]
  );

  useEffect(() => {
    load();
  }, [load]);

  const retry = () => {
    setError(false);
    setData(null);
    load();
  };

  const job = data?.job;
  const requirements = data?.requirements || [];
  // Null while the fit is checked again against another CV.
  const fitLoading = !!data && data.requirements == null;
  const cvs = data?.cvs || [];
  const bestCvId = data?.bestCvId || '';

  const pickCv = (next) => {
    setPicking(false);
    if (next === (data?.cv?.id || '')) return;
    setData((d) => (d ? { ...d, requirements: null } : d));
    setShowAll(false);
    setCvId(next === bestCvId ? '' : next);
  };

  const toggleSave = async () => {
    if (!job || saving) return;
    const next = !job.saved;
    setSaving(true);
    setData((d) => ({ ...d, job: { ...d.job, saved: next } }));
    try {
      if (next) await jobFeedService.save(job.id);
      else await jobFeedService.unsave(job.id);
      onSavedChange?.(job.id, next);
    } catch {
      setData((d) => ({ ...d, job: { ...d.job, saved: !next } }));
    } finally {
      setSaving(false);
    }
  };

  const met = requirements.filter((r) => r.met).length;
  const rows = showAll ? requirements : requirements.slice(0, FIRST_ROWS);
  const desc = job?.description || '';
  const blocks = descriptionBlocks(desc);
  const longDesc = blocks.length > DESC_PREVIEW_BLOCKS;
  const shown = readMore || !longDesc ? blocks : blocks.slice(0, DESC_PREVIEW_BLOCKS);
  const meta = job
    ? [
        placeOf(job, t),
        job.employmentType,
        job.postedAt
          ? job.source === 'Posted on ApplyRight'
            ? t('jobFeed.detail.postedOnApplyRight', { when: postedWhen(job.postedAt, t) })
            : t('jobFeed.detail.posted', { when: postedWhen(job.postedAt, t) })
          : '',
      ].filter(Boolean)
    : [];

  return (
    <div className="h-full min-h-0 overflow-y-auto chat-scroll">
      <div className="sticky top-0 z-10 bg-white dark:bg-slate-900">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-3 pb-1 pt-3 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('jobFeed.detail.back')}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-800 hover:bg-black/[0.04] dark:text-slate-100 dark:hover:bg-white/[0.06]"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          {job && (
            <button
              type="button"
              onClick={toggleSave}
              aria-pressed={!!job.saved}
              aria-label={job.saved ? t('jobFeed.detail.unsave') : t('jobFeed.detail.save')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-800 hover:bg-black/[0.04] dark:text-slate-100 dark:hover:bg-white/[0.06]"
            >
              <Bookmark className="h-5 w-5" fill={job.saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-2xl px-5 pb-28 pt-3 sm:px-8">
        {!data && !error && (
          <div
            role="status"
            aria-label={t('jobFeed.loading')}
            className="flex justify-center py-20"
          >
            <AriaLoader size={36} />
          </div>
        )}

        {error && (
          <div className="py-14 text-center">
            <p className="text-[16px] text-slate-700 dark:text-slate-200">
              {t('jobFeed.detail.error')}
            </p>
            <button
              type="button"
              onClick={retry}
              className="mt-4 h-11 rounded-xl border border-slate-200 px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {t('jobFeed.tryAgain')}
            </button>
          </div>
        )}

        {job && (
          <>
            <p className="text-[16px] text-slate-600 dark:text-slate-300">{job.company}</p>
            <h1 className="mt-1 text-[32px] font-bold leading-tight sm:text-[38px]">{job.title}</h1>
            {meta.length > 0 && (
              <p className="mt-2 text-[15px] text-slate-500 dark:text-slate-400">
                {meta.join(' · ')}
              </p>
            )}
            {!job.active && (
              <p className="mt-2 text-[15px] text-slate-600 dark:text-slate-300">
                {t('jobFeed.detail.closed')}
              </p>
            )}
            {job.url ? (
              <a
                href={job.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="mt-3 inline-flex items-center gap-1 text-[16px] font-semibold text-[#1c2a5e] underline-offset-4 hover:underline dark:text-slate-100"
              >
                {t('jobFeed.detail.viewOriginal')}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            ) : job.applyEmail ? (
              <p className="mt-3 text-[16px] text-slate-700 dark:text-slate-200">
                {t('jobFeed.detail.applyByEmail')}{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {job.applyEmail}
                </span>
              </p>
            ) : null}

            <section className="mt-6 border-t border-black/[0.08] pt-6 dark:border-slate-800">
              <h2 className="text-[20px] font-bold">{t('jobFeed.detail.howYouFit')}</h2>
              {data.cv && (
                <div className="mt-2">
                  <div className="flex items-center gap-2 text-[15px] text-slate-600 dark:text-slate-300">
                    <FileText className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                    <p className="min-w-0 flex-1 truncate">
                      {t('jobFeed.detail.checkedAgainst')}{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {data.cv.title || t('jobFeed.detail.untitledCv')}
                      </span>
                    </p>
                    {cvs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPicking((v) => !v)}
                        aria-expanded={picking}
                        className="shrink-0 rounded-lg px-2 py-1 text-[15px] font-semibold text-[#1c2a5e] hover:bg-black/[0.04] dark:text-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        {picking ? t('jobFeed.detail.closeCvs') : t('jobFeed.detail.changeCv')}
                      </button>
                    )}
                  </div>
                  {picking && (
                    // A box of about five rows that scrolls on its own, so ten CVs never
                    // push the checklist off the screen. The best fit is listed first.
                    <ul
                      data-cv-list
                      aria-label={t('jobFeed.detail.yourCvs')}
                      className="mt-3 max-h-[264px] overflow-y-auto overscroll-contain rounded-2xl border border-black/[0.08] bg-white dark:border-slate-700 dark:bg-slate-900"
                    >
                      {[
                        ...cvs.filter((c) => c.id === bestCvId),
                        ...cvs.filter((c) => c.id !== bestCvId),
                      ].map((c, i) => {
                        const current = c.id === data.cv.id;
                        return (
                          <li
                            key={c.id}
                            className={
                              i ? 'border-t border-black/[0.06] dark:border-slate-800' : ''
                            }
                          >
                            <button
                              type="button"
                              onClick={() => pickCv(c.id)}
                              aria-current={current ? 'true' : undefined}
                              className="flex w-full items-center gap-3 px-4 py-3 text-left text-[16px] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                            >
                              <span className="min-w-0 flex-1 truncate text-slate-900 dark:text-white">
                                {c.title || t('jobFeed.detail.untitledCv')}
                              </span>
                              {c.id === bestCvId && (
                                <span className="shrink-0 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                                  {t('jobFeed.detail.bestFit')}
                                </span>
                              )}
                              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                                {current && (
                                  <Check className="h-[18px] w-[18px] text-slate-900 dark:text-white" />
                                )}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
              {fitLoading ? (
                <div
                  role="status"
                  aria-label={t('jobFeed.loading')}
                  className="flex justify-center py-8"
                >
                  <AriaLoader size={28} />
                </div>
              ) : !data.cv ? (
                <p className="mt-2 text-[16px] text-slate-600 dark:text-slate-300">
                  {t('jobFeed.detail.noCv')}
                </p>
              ) : requirements.length === 0 ? (
                <p className="mt-2 text-[16px] text-slate-600 dark:text-slate-300">
                  {t('jobFeed.detail.noFit')}
                </p>
              ) : (
                <>
                  <p className="mt-1 text-[16px] text-slate-600 dark:text-slate-300">
                    {t('jobFeed.detail.fitLine', { met, total: requirements.length })}
                  </p>
                  <ul className="mt-4 space-y-3">
                    {rows.map((r) => (
                      <li key={r.name} className="flex items-start gap-3 text-[16px]">
                        <span className="mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                          {r.met ? (
                            <Check
                              aria-label={t('jobFeed.detail.onCv')}
                              className="h-[18px] w-[18px] text-slate-900 dark:text-white"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="h-3.5 w-3.5 rounded-full border-[1.5px] border-slate-400 dark:border-slate-500"
                            />
                          )}
                        </span>
                        <span
                          className={`min-w-0 flex-1 ${r.met ? 'text-slate-900 dark:text-slate-50' : 'text-slate-700 dark:text-slate-200'}`}
                        >
                          {r.name}
                        </span>
                        {!r.met && (
                          <span className="shrink-0 pt-0.5 text-[14px] text-slate-400 dark:text-slate-500">
                            {t('jobFeed.detail.notOnCv')}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {requirements.length > FIRST_ROWS && (
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      className="ml-[30px] mt-3 text-[15px] font-semibold text-[#1c2a5e] underline-offset-4 hover:underline dark:text-slate-100"
                    >
                      {showAll
                        ? t('jobFeed.detail.showFewer')
                        : t('jobFeed.detail.showAll', { count: requirements.length })}
                    </button>
                  )}
                </>
              )}
            </section>

            {desc && (
              <section className="mt-6 border-t border-black/[0.08] pt-6 dark:border-slate-800">
                <h2 className="text-[20px] font-bold">{t('jobFeed.detail.about')}</h2>
                <div className="mt-2 space-y-3 text-[15.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                  {shown.map((b, i) =>
                    b.type === 'h' ? (
                      <h3
                        key={i}
                        className="!font-sans pt-2 text-[16px] font-semibold text-slate-900 dark:text-white"
                      >
                        {b.text}
                      </h3>
                    ) : b.type === 'ul' ? (
                      <ul key={i} className="space-y-1.5">
                        {b.items.map((item, j) => (
                          <li key={j} className="flex gap-3">
                            <span
                              aria-hidden="true"
                              className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
                            />
                            <span className="min-w-0">{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p key={i}>{b.text}</p>
                    )
                  )}
                </div>
                {longDesc && (
                  <button
                    type="button"
                    onClick={() => setReadMore((v) => !v)}
                    className="mt-2 text-[15px] font-semibold text-[#1c2a5e] underline-offset-4 hover:underline dark:text-slate-100"
                  >
                    {readMore ? t('jobFeed.detail.readLess') : t('jobFeed.detail.readMore')}
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default JobDetail;
