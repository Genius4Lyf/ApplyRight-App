// Colour themes for the signed-in app. Separate from light/dark mode: a palette
// only decides the brand colour of buttons, ARIA's mark and the active tab.
//
// applyright brings the landing page into the app: its cream page, navy starfield and
// gold. starfield is the default (navy + gold, the colours of the marketing videos).
// classic keeps the original near-black look. The rest are brand colours (see
// src/styles/palettes.css): ember terracotta, violet, hibiscus berry, harmattan ochre,
// atlantic deep teal.
// Like dark mode, the class only goes on <html> for app routes (see theme.js),
// so the landing page, auth pages and admin keep their own colours.
export const PALETTES = [
  'applyright',
  'starfield',
  'classic',
  'ember',
  'violet',
  'hibiscus',
  'harmattan',
  'atlantic',
];
export const DEFAULT_PALETTE = 'starfield';
export const PALETTE_STORAGE_KEY = 'applyright-palette';

export const isPalette = (value) => PALETTES.includes(value);

export function readStoredPalette() {
  try {
    const stored = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isPalette(stored)) return stored;
  } catch {
    // localStorage unavailable (private mode / SSR): fall through to the default.
  }
  return DEFAULT_PALETTE;
}

/**
 * Puts exactly one `pal-*` class on <html> when `on`, and none otherwise.
 * classic still gets its class so CSS can tell "chosen classic" from "public page".
 */
export function applyPaletteClass(palette, on) {
  const root = document.documentElement;
  PALETTES.forEach((p) => root.classList.toggle(`pal-${p}`, on && p === palette));
  // pal-brand switches the brand rules on for every palette except classic.
  root.classList.toggle('pal-brand', on && palette !== 'classic');
}
