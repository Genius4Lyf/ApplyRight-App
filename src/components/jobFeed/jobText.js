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

// The job's own text as blocks the page can lay out: short lines on their own are the
// post's headings ("What you'll do"), runs of "• " lines are lists, everything else is a
// paragraph. The feeds send plain text with line breaks, so this is all the structure there is.
// Link addresses left in a job's text, from before the server cleaned them: the words of a
// link stay, a bracketed address after them goes, and an address in a sentence is shortened.
const ADDR = '(?:https?:\\/\\/|www\\.|mailto:)';
const shortUrl = (url) =>
  url
    .replace(/^(?:https?:\/\/)?(?:www\.)?/i, '')
    .replace(/^mailto:/i, '')
    .replace(/[/?#]+$/, '');
export const stripLinks = (text = '') =>
  String(text || '')
    .replace(new RegExp(`\\[([^\\]\\n]+)\\]\\(\\s*${ADDR}[^)\\s]*\\s*\\)`, 'gi'), '$1')
    .replace(new RegExp(`[ \\t]*\\[\\s*${ADDR}[^\\]\\s]*\\s*\\]`, 'gi'), '')
    .replace(new RegExp(`[ \\t]*\\(\\s*${ADDR}[^)\\s]*\\s*\\)`, 'gi'), '')
    .replace(new RegExp(`<\\s*(${ADDR}[^>\\s]*)\\s*>`, 'gi'), (_, u) => shortUrl(u))
    .replace(new RegExp(`${ADDR}[^\\s<>\\]\\)"']+`, 'gi'), (u) => {
      const tail = (u.match(/[.,;:!?]+$/) || [''])[0];
      return shortUrl(u.slice(0, u.length - tail.length)) + tail;
    })
    .replace(/\[\s*\]|\(\s*\)/g, '');

export const descriptionBlocks = (text = '') => {
  const blocks = [];
  const lines = stripLinks(text).split('\n');
  let para = [];
  let list = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ type: 'ul', items: list });
    list = [];
  };
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      return;
    }
    if (/^[•\-*]\s+/.test(line)) {
      flushPara();
      list.push(line.replace(/^[•\-*]\s+/, ''));
      return;
    }
    flushList();
    const next = (lines[i + 1] || '').trim();
    const isHeading =
      line.length <= 60 &&
      !/[.,;]$/.test(line) &&
      !para.length &&
      (next === '' || /^[•\-*]\s+/.test(next) || next.length > line.length);
    if (isHeading && /[a-z]/i.test(line)) {
      blocks.push({ type: 'h', text: line.replace(/:$/, '') });
      return;
    }
    para.push(line);
  });
  flushPara();
  flushList();
  // The page already heads this section "About the role".
  if (blocks[0]?.type === 'h' && /^about (the )?(role|job|position)$/i.test(blocks[0].text))
    blocks.shift();
  return blocks;
};
