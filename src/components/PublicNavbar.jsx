import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useMotionValueEvent } from 'framer-motion';
import logo from '../assets/logo/applyright-icon-black.png';
import { useTranslation } from 'react-i18next';
import '../styles/public.css';

const Motion = motion;

/**
 * PublicNavbar — the floating pill navbar for logged-out pages (landing, pricing,
 * guides). A white pill from the start, so it reads over the navy starfield and the
 * coloured guide heroes alike; once the page scrolls it tightens and lifts.
 */
const PublicNavbar = ({ hidden = false }) => {
  const { t } = useTranslation();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setScrolled(latest > 50);
  });

  return (
    <nav className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 sm:px-4">
      <Motion.div
        initial={false}
        animate={
          hidden
            ? { y: -96, opacity: 0 }
            : scrolled
              ? {
                  y: 12,
                  opacity: 1,
                  boxShadow: '0 14px 30px -12px rgba(13, 23, 40, 0.28)',
                }
              : {
                  y: 16,
                  opacity: 1,
                  boxShadow: '0 8px 24px -14px rgba(13, 23, 40, 0.35)',
                }
        }
        transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
        className={`${hidden ? 'pointer-events-none' : 'pointer-events-auto'} mx-auto h-16 w-full max-w-[1080px] overflow-hidden rounded-full border border-[#0d1728]/10 bg-white/95 backdrop-blur`}
      >
        <div className="mx-auto flex h-full items-center justify-between gap-2 pl-4 pr-2.5 md:pl-6 md:pr-3">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <img src={logo} alt={t('common.logoAlt')} className="h-7 w-auto sm:h-8" />
            <span className="truncate font-brand text-lg font-semibold tracking-tight text-[#0d1728] sm:text-xl">
              ApplyRight
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-3 sm:gap-5">
            <Link
              to="/pricing"
              className="hidden text-sm font-semibold text-[#1c2a5e]/80 transition-colors hover:text-[#1c2a5e] sm:block"
            >
              {t('nav.pricing')}
            </Link>
            <Link
              to="/login"
              className="text-sm font-semibold text-[#1c2a5e]/80 transition-colors hover:text-[#1c2a5e]"
            >
              {t('common.signIn')}
            </Link>
            <Link to="/register" className="pub-btn pub-btn-navy pub-btn-sm">
              {t('common.startFreeShort')}
            </Link>
          </div>
        </div>
      </Motion.div>
    </nav>
  );
};

export default PublicNavbar;
