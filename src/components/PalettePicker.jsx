import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { PALETTES } from '../utils/palette';
import BrandMark from './BrandMark';

// What each swatch shows: the palette's main colour, with its accent as a small dot.
// Inline colours on purpose: a swatch must show its own palette, not the active one.
const SWATCH = {
  // The landing page's own look: the ApplyRight mark in navy on its cream.
  applyright: { fill: '#fbf5e7', dot: '#1c2a5e', mark: true },
  starfield: { fill: '#1c2a5e', dot: '#e9a23b' },
  classic: { fill: '#0f172a', dot: '#ffffff' },
  ember: { fill: '#b9472a', dot: '#fbede7' },
  violet: { fill: '#5132d6', dot: '#efecfd' },
  hibiscus: { fill: '#9d2363', dot: '#f0a6c7' },
  harmattan: { fill: '#8a5a12', dot: '#f1c26b' },
  atlantic: { fill: '#0f5f6b', dot: '#e9a23b' },
};

const Swatch = ({ palette, selected, size }) => {
  const { fill, dot, mark } = SWATCH[palette];
  return (
    <span
      aria-hidden="true"
      className={`ar-fixed-colours relative grid shrink-0 place-items-center rounded-full ${
        mark ? 'ring-1 ring-inset ring-[#1c2a5e]/15' : ''
      }`}
      style={{ width: size, height: size, backgroundColor: fill }}
    >
      {mark ? (
        <BrandMark color={dot} label="" className={size > 24 ? 'h-4 w-4' : 'h-3 w-3'} />
      ) : selected ? (
        <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
      ) : (
        <span
          className="rounded-full"
          style={{ width: size / 4, height: size / 4, backgroundColor: dot }}
        />
      )}
    </span>
  );
};

/**
 * The colour palette choice (Starfield, Classic, Lagos Ember).
 * `variant="swatches"` is three round swatches for a tight menu; `variant="cards"`
 * names each one, for the profile page.
 */
const PalettePicker = ({ variant = 'swatches', columns }) => {
  const { t } = useTranslation();
  const { palette, setPalette } = useTheme();

  if (variant === 'cards') {
    return (
      <div
        role="radiogroup"
        aria-label={t('nav.account.colours')}
        className={`grid gap-2 ${columns === 4 ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-4'}`}
      >
        {PALETTES.map((p) => {
          const selected = palette === p;
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setPalette(p)}
              className={`flex flex-col items-center gap-2 rounded-xl border bg-white px-2 py-3 text-xs font-semibold transition-colors dark:bg-slate-900 ${
                selected
                  ? 'border-slate-400 text-slate-900 shadow-sm dark:border-slate-400 dark:text-white'
                  : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              <Swatch palette={p} selected={selected} size={32} />
              {t(`nav.account.palette.${p}`)}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={t('nav.account.colours')}
      className="flex flex-wrap items-center justify-end gap-1.5"
    >
      {PALETTES.map((p) => {
        const selected = palette === p;
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={t(`nav.account.palette.${p}`)}
            title={t(`nav.account.palette.${p}`)}
            onClick={() => setPalette(p)}
            className={`rounded-full p-0.5 transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
              selected ? 'ring-2 ring-slate-300 dark:ring-slate-500' : ''
            }`}
          >
            <Swatch palette={p} selected={selected} size={22} />
          </button>
        );
      })}
    </div>
  );
};

export default PalettePicker;
