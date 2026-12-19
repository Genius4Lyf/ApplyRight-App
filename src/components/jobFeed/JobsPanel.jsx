import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import jobFeedService from '../../services/jobFeedService';
import AriaLoader from '../ui/AriaLoader';
import FitDot from './FitDot';
import JobDetail from './JobDetail';
import SidebarToggle from '../workspace/SidebarToggle';
import { fitLabel, placeOf, postedWhen } from './jobText';

// THE JOBS TAB (voice plan stage 5, Dec 2026).
//
// "Jobs for you": up to ten jobs a week, read from companies' own careers feeds and from
// the free post-a-job form, each matched to the person's CV. Laid out like the mockup
// GENIUS approved: a serif title, two quiet tabs, and plain rows divided by hairlines.
// No cards, no grey fills, no coloured scores. Tapping a row opens the job in place.
//
// Used twice: as the phone's Jobs tab inside Aria Studio, and as the /my-jobs page.
// `onBuildCv` is where "Build my CV" goes when there is no CV yet; it defaults to the chat.
// `onOpenMenu` opens the drawer, for the phone tab where this page takes the chat's place.
const TABS = ['week', 'saved'];

const JobRow = ({ job, onOpen }) => {
  const { t } = useTranslation();
  const place = placeOf(job, t);
  const when = postedWhen(job.postedAt, t);
  return (
    <li className="border-b border-black/[0.08] last:border-b-0 dark:border-slate-800">
      <button
        type="button"
        onClick={() => onOpen(job.id)}
        className="block w-full py-4 text-left focus:outline-none focus-visible:bg-black/[0.03] dark:focus-visible:bg-white/[0.04]"
      >
        <span className="block text-[17px] font-semibold leading-snug text-slate-900 dark:text-slate-50">
          {job.title}
        </span>
        <span className="mt-1 block text-[15px] text-slate-600 dark:text-slate-300">
          {job.company}
          {place ? ` · ${place}` : ''}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[14px] text-slate-500 dark:text-slate-400">
          {job.fit && (
            <>
              <span className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-100">
                <FitDot level={job.fit.level} />
                {fitLabel(job.fit, t)}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>
            {t(`jobFeed.source.${job.source === 'Posted on ApplyRight' ? 'posted' : 'company'}`)}
          </span>
          {when && (
            <>
              <span aria-hidden="true">·</span>
              <span>{when}</span>
            </>
          )}
        </span>
      </button>
    </li>
  );
};

const JobsPanel = ({ onBuildCv, onOpenMenu, className = '' }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tab, setTab] = useState('week');
  const [week, setWeek] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState(false);
  const [openId, setOpenId] = useState(null);

  // State is only set once the request answers, never inside the effect itself.
  const load = useCallback(
    (which) =>
      (which === 'saved' ? jobFeedService.getSaved() : jobFeedService.getWeek())
        .then((data) => {
          setError(false);
          if (which === 'saved') setSaved(data?.jobs || []);
          else setWeek(data || { cv: null, jobs: [] });
        })
        .catch(() => setError(true)),
    []
  );

  const retry = () => {
    setError(false);
    load(tab);
  };

  useEffect(() => {
    if (tab === 'week' && week === null) load('week');
    if (tab === 'saved') load('saved');
  }, [tab, week, load]);

  // Saving on the job page updates the lists behind it.
  const onSavedChange = useCallback((id, isSaved) => {
    setWeek((w) =>
      w
        ? { ...w, jobs: (w.jobs || []).map((j) => (j.id === id ? { ...j, saved: isSaved } : j)) }
        : w
    );
    setSaved((list) => (list && !isSaved ? list.filter((j) => j.id !== id) : list));
  }, []);

  if (openId) {
    return (
      <div className={`h-full min-h-0 ${className}`}>
        <JobDetail id={openId} onBack={() => setOpenId(null)} onSavedChange={onSavedChange} />
      </div>
    );
  }

  const buildCv = onBuildCv || (() => navigate('/aria-studio'));
  const jobs = tab === 'saved' ? saved : week?.jobs;
  const loading = !error && (tab === 'saved' ? saved === null : week === null);
  const noCv = tab === 'week' && week && !week.cv;
  const count = week?.jobs?.length || 0;

  return (
    <div className={`h-full min-h-0 overflow-y-auto chat-scroll ${className}`}>
      {/* In Aria Studio on a phone this page stands in for the chat, so it carries the
          same round menu button the chat header has. */}
      {onOpenMenu && (
        <div className="px-3 pt-3">
          <SidebarToggle onClick={onOpenMenu} />
        </div>
      )}
      <div
        className={`mx-auto w-full max-w-2xl px-5 pb-28 sm:px-8 ${onOpenMenu ? 'pt-4' : 'pt-6'}`}
      >
        <h1 className="text-[34px] font-bold leading-tight sm:text-[40px]">{t('jobFeed.title')}</h1>
        <p className="mt-1 text-[16px] text-slate-500 dark:text-slate-400">
          {noCv ? t('jobFeed.subtitleNoCv') : week ? t('jobFeed.subtitle', { count }) : '\u00a0'}
        </p>

        <div
          role="tablist"
          aria-label={t('jobFeed.tabsLabel')}
          className="mt-5 flex gap-7 border-b border-black/[0.08] dark:border-slate-800"
        >
          {TABS.map((id) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`-mb-px border-b-2 pb-2.5 text-[16px] font-semibold transition-colors focus:outline-none ${
                  active
                    ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'
                }`}
              >
                {t(`jobFeed.tabs.${id}`)}
              </button>
            );
          })}
        </div>

        {loading && (
          <div
            role="status"
            aria-label={t('jobFeed.loading')}
            className="flex flex-col items-center gap-3 py-16 text-[15px] text-slate-500 dark:text-slate-400"
          >
            <AriaLoader size={36} />
            {tab === 'week' && <span>{t('jobFeed.matching')}</span>}
          </div>
        )}

        {error && (
          <div className="py-14 text-center">
            <p className="text-[16px] text-slate-700 dark:text-slate-200">{t('jobFeed.error')}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-4 h-11 rounded-xl border border-slate-200 px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {t('jobFeed.tryAgain')}
            </button>
          </div>
        )}

        {!loading && !error && noCv && (
          <div className="py-12">
            <p className="text-[16px] leading-relaxed text-slate-700 dark:text-slate-200">
              {t('jobFeed.noCv')}
            </p>
            <button
              type="button"
              onClick={buildCv}
              className="mt-5 h-12 w-full rounded-full bg-[#1c2a5e] text-[16px] font-semibold text-white hover:bg-[#16224d] dark:bg-white dark:text-slate-900 sm:w-auto sm:px-8"
            >
              {t('jobFeed.buildCv')}
            </button>
          </div>
        )}

        {!loading && !error && !noCv && jobs && jobs.length === 0 && (
          <p className="py-12 text-[16px] leading-relaxed text-slate-600 dark:text-slate-300">
            {tab === 'saved' ? t('jobFeed.emptySaved') : t('jobFeed.emptyWeek')}
          </p>
        )}

        {!loading && !error && !noCv && jobs && jobs.length > 0 && (
          <ul className="mt-1">
            {jobs.map((job) => (
              <JobRow key={job.id} job={job} onOpen={setOpenId} />
            ))}
          </ul>
        )}

        <p className="mt-10 text-[14px] text-slate-500 dark:text-slate-400">
          {t('jobFeed.hiring')}{' '}
          <button
            type="button"
            onClick={() => navigate('/post-a-job')}
            className="font-semibold text-[#1c2a5e] underline-offset-4 hover:underline dark:text-slate-100"
          >
            {t('jobFeed.postJob')}
          </button>
        </p>
      </div>
    </div>
  );
};

export default JobsPanel;
