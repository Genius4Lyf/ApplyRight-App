import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useMotionValueEvent } from 'framer-motion';
import logoDark from '../assets/logo/applyright-icon-black.png';
import logoLight from '../assets/logo/applyright-icon-white.png';
import { useTranslation } from 'react-i18next';
import '../styles/public.css';

const Motion = motion;

/** Relative luminance of an rgb()/rgba() colour, or null when it is (nearly) transparent. */
const luminanceOf = (cssColor) => {
  const m = cssColor.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  if (a < 0.5) return null;
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/**
 * Finds what sits behind the navbar at (x, y): the first element under that point
 * that isn't the navbar itself, then walks up until something paints an opaque
 * background. Returns true when that background is dark.
 */
const isDarkBehind = (x, y, navEl) => {
  if (typeof document.elementsFromPoint !== 'function') return false;
  const stack = document.elementsFromPoint(x, y);
  const under = stack.find((el) => !navEl?.contains(el));
  for (let el = under; el && el !== document.documentElement; el = el.parentElement) {
    const lum = luminanceOf(getComputedStyle(el).backgroundColor);
    if (lum !== null) return lum < 0.2;
  }
  return false;
};

/**
 * PublicNavbar — the floating pill navbar for logged-out pages (landing, pricing,
 * guides). Like iOS, it adapts to what is behind it: dark glass with the white logo
 * over the navy starfield sections, a white pill with the dark logo over light ones.
 * It samples the page at both edges of the bar (cards rarely reach the edges, so the
 * section's own ground decides) on scroll and resize.
 */
const PublicNavbar = ({ hidden = false }) => {
  const { t } = useTranslation();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [onDark, setOnDark] = useState(false);
  const pillRef = useRef(null);
  const frame = useRef(0);

  const sample = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const pill = pillRef.current;
      if (!pill) return;
      const rect = pill.getBoundingClientRect();
      const y = Math.round(rect.top + rect.height / 2);
      const left = Math.max(2, Math.round(rect.left + 6));
      const right = Math.min(window.innerWidth - 3, Math.round(rect.right - 6));
      const darkLeft = isDarkBehind(left, y, pill);
      const darkRight = isDarkBehind(right, y, pill);
      // Both edges must agree before going dark, so a light card brushing one edge
      // doesn't flicker the bar.
      setOnDark(darkLeft && darkRight);
    });
  }, []);

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setScrolled(latest > 50);
    sample();
  });

  useEffect(() => {
    sample();
    // Sections reveal and images load after first paint; check again once settled.
    const settle = setTimeout(sample, 400);
    window.addEventListener('resize', sample);
    return () => {
      clearTimeout(settle);
      cancelAnimationFrame(frame.current);
      window.removeEventListener('resize', sample);
    };
  }, [sample]);

  const linkTone = onDark
    ? 'text-white/80 hover:text-white'
    : 'text-[#1c2a5e]/80 hover:text-[#1c2a5e]';

  return (
    <nav className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 sm:px-4">
      <Motion.div
        ref={pillRef}
        data-tone={onDark ? 'dark' : 'light'}
        initial={false}
        animate={
          hidden
            ? { y: -96, opacity: 0 }
            : {
                y: scrolled ? 12 : 16,
                opacity: 1,
                boxShadow: onDark
                  ? '0 14px 30px -14px rgba(0, 0, 0, 0.55)'
                  : scrolled
                    ? '0 14px 30px -12px rgba(13, 23, 40, 0.28)'
                    : '0 8px 24px -14px rgba(13, 23, 40, 0.35)',
              }
        }
        transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
        className={`${hidden ? 'pointer-events-none' : 'pointer-events-auto'} mx-auto h-16 w-full max-w-[1080px] overflow-hidden rounded-full border backdrop-blur-md transition-[background-color,border-color] duration-300 ${
          onDark ? 'border-white/15 bg-[#0d1728]/60' : 'border-[#0d1728]/10 bg-white/90'
        }`}
      >
        <div className="mx-auto flex h-full items-center justify-between gap-2 pl-4 pr-2.5 md:pl-6 md:pr-3">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <span className="relative block h-7 w-7 shrink-0 sm:h-8 sm:w-8">
              <img
                src={logoDark}
                alt={t('common.logoAlt')}
                className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${onDark ? 'opacity-0' : 'opacity-100'}`}
              />
              <img
                src={logoLight}
                alt=""
                aria-hidden="true"
                className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${onDark ? 'opacity-100' : 'opacity-0'}`}
              />
            </span>
            <span
              className={`truncate font-brand text-lg font-semibold tracking-tight transition-colors duration-300 sm:text-xl ${onDark ? 'text-white' : 'text-[#0d1728]'}`}
            >
              ApplyRight
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-3 sm:gap-5">
            <Link
              to="/pricing"
              className={`hidden text-sm font-semibold transition-colors duration-300 sm:block ${linkTone}`}
            >
              {t('nav.pricing')}
            </Link>
            <Link
              to="/login"
              className={`text-sm font-semibold transition-colors duration-300 ${linkTone}`}
            >
              {t('common.signIn')}
            </Link>
            <Link
              to="/register"
              className={`pub-btn pub-btn-sm ${onDark ? 'pub-btn-gold' : 'pub-btn-navy'}`}
            >
              {t('common.startFreeShort')}
            </Link>
          </div>
        </div>
      </Motion.div>
    </nav>
  );
};

export default PublicNavbar;
