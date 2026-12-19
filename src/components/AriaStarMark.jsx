import React from 'react';
import AriaOrbit from './cv/AriaOrbit';

// ARIA's starfield mark: her orbit in white on a small navy night sky, with the gold
// satellite. Used where ARIA herself stands for the thing (the Jobs tab: ARIA finds the
// jobs) and as the ApplyRight theme's swatch.
//
// `fixed` keeps the navy sky in dark mode too (a swatch must show its own colours);
// without it, dark mode turns the sky into the app's raised grey, like the other marks.
export default function AriaStarMark({ size = 22, fixed = false, className = '' }) {
  const orbit = Math.round(size * 0.6);
  return (
    <span
      aria-hidden="true"
      className={`ar-star-mark ${fixed ? 'ar-star-mark-fixed' : ''} relative inline-grid shrink-0 place-items-center rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      <AriaOrbit size={orbit} tone="mono" className="text-white" />
    </span>
  );
}
