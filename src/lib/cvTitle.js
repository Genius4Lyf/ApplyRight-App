// A CV title counts as UNNAMED if it's blank or still the backend's creation default
// ("Untitled CV" — set by studio.controller buildStart when a build starts with no job).
// The Studio's auto-naming only fires while a title is unnamed, so it NEVER overwrites a
// name the user has typed. Keep the "Untitled CV" literal in sync with the backend default.
export const UNTITLED_CV = 'Untitled CV';

export const isUnnamedCv = (title) => {
  const t = (title || '').trim();
  return t === '' || t === UNTITLED_CV;
};

// The user's first name, for naming a build that skipped the job (`${first}'s CV`).
// Prefers an explicit firstName, else the first token of the full name. Returns '' when
// nothing is available — callers leave the title untouched rather than fabricate one.
export const firstNameFrom = (info = {}) => {
  const explicit = (info.firstName || '').trim();
  if (explicit) return explicit;
  const full = (info.fullName || info.name || '').trim();
  return full ? full.split(/\s+/)[0] : '';
};

// The CV's name as its OWNER gave it, or '' while it still carries a name the app chose:
// the "Untitled CV" default, or one of the two auto-names (from the job, "CV for …", or
// from their first name, "…'s CV"), in either language. The New CV pill shows this name in
// place of "New CV" once the user has renamed the CV (GENIUS, Dec 20 2026: "If the user
// renames it, the pill then says the name of the cv instead of new cv").
// `t` is i18next's t; it is passed in so this file stays free of the i18n setup.
const AUTO_NAME_LANGS = ['en', 'fr'];
export const userCvName = (cv, t) => {
  const title = (cv?.title || '').trim();
  if (isUnnamedCv(title)) return '';
  const jobTitle = (cv?.targetJob?.title || '').trim();
  const first = firstNameFrom(cv?.personalInfo || {});
  const autoNames = AUTO_NAME_LANGS.flatMap((lng) => [
    jobTitle ? t('ariaStudio.chat.cvForJob', { jobTitle, lng }) : null,
    first ? t('ariaStudio.chat.firstNamesCv', { first, lng }) : null,
  ]).filter(Boolean);
  return autoNames.includes(title) ? '' : title;
};
