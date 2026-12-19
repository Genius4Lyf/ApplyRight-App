// Small shared helpers for the Jobs tab.

const DAY = 24 * 60 * 60 * 1000;

// "Today", "Yesterday", "3 days ago", then a date. `t` is i18next's.
export const postedWhen = (date, t, now = new Date()) => {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / DAY);
  if (days <= 0) return t('jobFeed.when.today');
  if (days === 1) return t('jobFeed.when.yesterday');
  if (days < 14) return t('jobFeed.when.daysAgo', { count: days });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

export const placeOf = (job, t) => {
  if (job?.remote && !job?.location) return t('jobFeed.remote');
  if (job?.remote) return `${job.location} · ${t('jobFeed.remote')}`;
  return job?.location || '';
};

// The words on a fit badge.
export const fitLabel = (fit, t) => {
  if (!fit) return '';
  const gaps = Math.max(0, (fit.total || 0) - (fit.met || 0));
  if (fit.level === 'strong') return t('jobFeed.fit.strong');
  if (fit.level === 'good') return t('jobFeed.fit.good', { count: gaps });
  return t('jobFeed.fit.stretch', { count: gaps });
};
