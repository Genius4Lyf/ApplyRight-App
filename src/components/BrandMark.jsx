import React from 'react';
import icon from '../assets/logo/applyright-icon-black.png';

/**
 * BrandMark — the ApplyRight icon painted in any colour. The icon PNG is used as a
 * mask, so the mark takes the theme's colours (navy on light grounds, gold on the
 * starfield) instead of plain black or white, and can fade between them.
 */
const BrandMark = ({ color = '#1c2a5e', label = 'ApplyRight', className = 'h-7 w-7' }) => (
  <span
    role="img"
    aria-label={label}
    className={`inline-block shrink-0 transition-[background-color] duration-300 ${className}`}
    style={{
      backgroundColor: color,
      WebkitMaskImage: `url(${icon})`,
      maskImage: `url(${icon})`,
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
    }}
  />
);

export default BrandMark;
