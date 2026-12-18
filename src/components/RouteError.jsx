import React, { useEffect, useState } from 'react';
import { useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isChunkLoadError, reloadForNewBuild } from '../lib/lazyWithRetry';
import BrandMark from './BrandMark';
import '../styles/public.css';

// One automatic reload per tab per minute. A stale tab is cured by one fresh document;
// anything still failing after that is a real outage, and looping would trap the user.
const AUTO_KEY = 'applyright:route-error-reload';
const AUTO_WINDOW_MS = 60_000;

const recentlyReloaded = () => {
  try {
    const at = Number(sessionStorage.getItem(AUTO_KEY));
    return Number.isFinite(at) && Date.now() - at < AUTO_WINDOW_MS;
  } catch {
    return false;
  }
};

const markReloaded = () => {
  try {
    sessionStorage.setItem(AUTO_KEY, String(Date.now()));
  } catch {
    /* blocked storage: the in-render guard below still stops a loop in this document */
  }
};

/**
 * RouteError — the router's errorElement, so nobody ever sees React Router's raw
 * "Unexpected Application Error!" page again.
 *
 * A missing code chunk (a tab that was open across a deploy) reloads itself once into
 * the current build without the user doing anything. Any other error, or a chunk that
 * still fails after that reload, gets a calm ApplyRight page with a way back.
 */
const RouteError = () => {
  const error = useRouteError();
  const { t } = useTranslation();
  const stale = isChunkLoadError(error);
  const [reloading] = useState(() => stale && !recentlyReloaded());

  useEffect(() => {
    console.error('Route error:', error);
    if (reloading) {
      markReloaded();
      reloadForNewBuild();
    }
  }, [error, reloading]);

  // While the fresh document loads, hold a quiet screen rather than flash an error.
  if (reloading) return <div className="min-h-screen pub-bg-cream" aria-busy="true" />;

  return (
    <main className="pub-starfield flex min-h-screen items-center justify-center px-6 text-white">
      <div className="relative z-10 max-w-md text-center">
        <BrandMark color="#ffffff" className="mx-auto h-12 w-12" />
        <h1 className="mt-6 font-heading text-3xl font-semibold text-white md:text-4xl">
          {stale ? t('errors.route.staleTitle') : t('errors.route.title')}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-white/75">
          {stale ? t('errors.route.staleBody') : t('errors.route.body')}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button type="button" onClick={reloadForNewBuild} className="pub-btn pub-btn-gold">
            {t('errors.route.reload')}
          </button>
          <a href="/" className="pub-btn pub-btn-ghost-dark">
            {t('errors.route.home')}
          </a>
        </div>
      </div>
    </main>
  );
};

export default RouteError;
