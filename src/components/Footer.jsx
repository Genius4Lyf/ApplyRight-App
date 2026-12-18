import React from 'react';
import { Link } from 'react-router-dom';
import logo from '../assets/logo/applyright-icon-white.png';
import { useTranslation } from 'react-i18next';
import '../styles/public.css';

/**
 * Footer — shared site footer for the landing page, Pricing and the guide pages.
 * It sits on the videos' navy starfield with a gold tagline, so every public page
 * ends the way the videos do.
 */

// Translation KEYS, not literals — a module constant would otherwise freeze in
// whatever language was active at import and ignore a live language switch.
const COLUMNS = [
  {
    headerKey: 'footer.colProduct',
    links: [
      { key: 'nav.pricing', to: '/pricing' },
      { key: 'common.startFreeShort', to: '/register' },
      { key: 'common.signIn', to: '/login' },
    ],
  },
  {
    headerKey: 'footer.colGuides',
    links: [
      { key: 'footer.atsGuide', to: '/ats-guide' },
      { key: 'footer.cvBuilderGuide', to: '/cv-builder-guide' },
      { key: 'footer.ariaStudioGuide', to: '/aria-studio-guide' },
      { key: 'footer.cvHealth', to: '/cv-health' },
      { key: 'footer.cvTips', to: '/cv-tips' },
      { key: 'footer.howAtsWorks', to: '/how-ats-recruiters-work' },
      { key: 'footer.howToAce', to: '/how-to-ace-your-interview' },
    ],
  },
  {
    headerKey: 'footer.colCompany',
    links: [
      { key: 'footer.contact', to: '/contact' },
      { key: 'footer.giveFeedback', to: '/feedback' },
    ],
  },
  {
    headerKey: 'footer.colLegal',
    links: [
      { key: 'common.legal.privacyPolicy', to: '/privacy' },
      { key: 'common.legal.termsOfService', to: '/terms' },
    ],
  },
];

const Footer = () => {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  return (
    <footer className="pub-starfield text-white">
      <div className="mx-auto max-w-[1160px] px-5 py-14 sm:px-8 lg:px-12">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_2fr] lg:gap-14">
          {/* Brand block */}
          <div className="flex flex-col items-start gap-4">
            <Link to="/" className="flex items-center gap-2">
              <img src={logo} alt={t('common.logoAlt')} className="h-7 w-auto" />
              <span className="font-brand text-xl font-bold tracking-tight text-white">
                ApplyRight
              </span>
            </Link>
            <p className="font-heading text-lg italic text-[#e9a23b]">{t('footer.tagline')}</p>
            <Link to="/register" className="pub-btn pub-btn-gold pub-btn-sm mt-1">
              {t('common.startFreeShort')}
            </Link>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {COLUMNS.map((col) => (
              <div key={col.headerKey} className="flex flex-col gap-3">
                <h3 className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[#fcd38a]">
                  {t(col.headerKey)}
                </h3>
                <ul className="flex flex-col gap-2.5">
                  {col.links.map((link) => (
                    <li key={link.to + link.key}>
                      <Link
                        to={link.to}
                        className="text-sm text-white/75 transition-colors hover:text-white"
                      >
                        {t(link.key)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 sm:flex-row sm:items-center">
          <p className="text-sm text-white/60">{t('common.copyright', { year })}</p>
          <p className="font-mono text-[0.72rem] tracking-[0.04em] text-white/60">
            {t('footer.builtFor')}
          </p>
        </div>

        {/* Disclaimer */}
        <p className="mt-8 max-w-3xl text-[11px] leading-relaxed text-white/45">
          <strong>{t('footer.disclaimerLabel')}</strong> {t('footer.disclaimerBody')}
        </p>
      </div>
    </footer>
  );
};

export default Footer;
