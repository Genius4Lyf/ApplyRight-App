// How many bullets ARIA writes, and whether she still asks first. Set in the bullets drawer
// ("Use this every time": ARIA won't ask again). Per user, in localStorage, like the
// writer model itself (useGenerationModel's 'aria.genModel'), because both are about the
// person's taste rather than about one CV.
const KEY = 'aria.bulletPrefs';

export const BULLET_MIN = 1;
export const BULLET_MAX = 8; // the server refuses more than 8 in one go
export const DEFAULT_BULLET_PREFS = Object.freeze({ job: 6, project: 4, always: false });

const clampCount = (n, fallback) =>
  Number.isInteger(n) && n >= BULLET_MIN && n <= BULLET_MAX ? n : fallback;

export function readBulletPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        job: clampCount(raw.job, DEFAULT_BULLET_PREFS.job),
        project: clampCount(raw.project, DEFAULT_BULLET_PREFS.project),
        always: raw.always === true,
      };
    }
  } catch {
    // Unreadable or private mode: the defaults below.
  }
  return { ...DEFAULT_BULLET_PREFS };
}

export function saveBulletPrefs(prefs) {
  const next = {
    job: clampCount(prefs?.job, DEFAULT_BULLET_PREFS.job),
    project: clampCount(prefs?.project, DEFAULT_BULLET_PREFS.project),
    always: prefs?.always === true,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Safari private mode etc.: the choice still holds for this visit.
  }
  return next;
}
