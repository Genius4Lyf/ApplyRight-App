import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import BrandMark from './BrandMark';
import { useTranslation } from 'react-i18next';
import { Gauge, ShieldCheck, Zap, Check } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import '../styles/public.css';

/**
 * AuthShell
 *
 * Two-column responsive layout shared by Login and Register. On desktop
 * (lg+), the left panel surfaces the brand and a small set of value props
 * — the pattern Stripe, Vercel, Linear, and Railway all use to make auth
 * pages feel more substantial than a generic centered card. On mobile a
 * short starfield band carries the logo and heading, and the form sits in a
 * white card that rises over the band's bottom edge.
 *
 * Props:
 *   formTitle    - heading inside the form card (e.g., "Welcome back")
 *   formSubtitle - small line under the heading
 *   leftHeading  - h1 on the left brand panel (desktop only)
 *   leftSubcopy  - sentence under the h1 on the left panel
 *   valueProps   - array of { icon: ReactNode, title, body } for the left
 *                  panel bullet list (desktop only)
 *   trustSignals - array of strings rendered as small comma-separated
 *                  bullets under the form ("Free to start", etc.)
 *   accent       - brand accent for the page: 'ink' (default, neutral) or
 *                  'agent' (the CV-agent signup path)
 *   badge        - optional { icon, label } pill shown above the headings to
 *                  signal a special signup context (e.g. "CV Agent sign-up")
 *   showLanguageSwitcher - shows a small EN/FR toggle above the form heading.
 *                  Locale is chrome, not a form field, so it stays out of the
 *                  field flow — no label, no explanation, just the control.
 *   children     - the actual form
 */
// Full, static class strings per accent so Tailwind keeps them at build time.
// The seeker path is INK/neutral. The agent path uses a brighter ink treatment
// as its distinct accent (app-wide amber stays the paid-tier accent, untouched).
// On the dark left panel the touches are a right-edge hairline + a value-prop
// icon tint; never a glow.

// The page ground is the landing page's cream (from the videos), so arriving at the
// login from the landing page is one continuous surface rather than a step down onto a
// grey app screen.
const PAGE_GROUND = '#fbf5e7';

const ACCENTS = {
  ink: {
    hairline: 'via-white/15',
    icon: 'text-[#e9a23b]',
    badgeDark: 'bg-white/10 border border-white/20 text-white',
    badgeLight: 'bg-[#fcefc6] border border-[#e9a23b]/40 text-[#1c2a5e]',
  },
  agent: {
    hairline: 'via-white/25',
    icon: 'text-[#fcd38a]',
    badgeDark: 'bg-white/20 border border-white/30 text-white',
    // Same outline treatment as `ink` — the badge marks which sign-up page this is,
    // not the account type's brand, so it shouldn't carry its own accent weight.
    badgeLight: 'bg-[#fcefc6] border border-[#e9a23b]/40 text-[#1c2a5e]',
  },
};

const AuthShell = ({
  formTitle,
  formSubtitle,
  leftHeading,
  leftSubcopy,
  valueProps = [],
  trustSignals = [],
  accent = 'ink',
  badge = null,
  showLanguageSwitcher = false,
  children,
}) => {
  const { t } = useTranslation();
  const a = ACCENTS[accent] || ACCENTS.ink;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="auth-surface min-h-screen flex flex-col lg:flex-row"
      style={{ backgroundColor: PAGE_GROUND }}
    >
      {/* Mobile hero band. The landing page's night sky carries over to the phone, so
          tapping Start free feels like one continuous place, not a drop onto a form.
          The white logo, the language toggle, the badge and the heading all sit on the
          sky; the form card then rises over the band's bottom edge. Above lg the left
          panel does this job, so the band is hidden. */}
      <header className="lg:hidden pub-starfield relative overflow-hidden text-white px-5 pt-5 pb-20 rounded-b-[2rem]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-10 -bottom-12 h-32 w-32 rounded-[45%_55%_50%_50%] bg-[#f08a6c] opacity-80"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 top-16 h-20 w-20 rotate-[14deg] rounded-[1.25rem] bg-[#2f9c8f] opacity-80"
        />
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity">
            <BrandMark color="#ffffff" className="h-7 w-7" />
            <span className="text-lg font-brand font-semibold tracking-tight">ApplyRight</span>
          </Link>
          {showLanguageSwitcher && <LanguageSwitcher tone="dark" />}
        </div>
        <div className="relative z-10 mt-8 text-center">
          {badge && (
            <span
              className={`inline-flex items-center gap-1.5 mb-3 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${a.badgeDark}`}
            >
              {badge.icon}
              {badge.label}
            </span>
          )}
          <h1 className="text-[1.75rem] font-bold leading-[1.15] text-white text-balance">
            {formTitle}
          </h1>
          {formSubtitle && (
            <p className="mt-2 text-[15px] leading-relaxed text-slate-300 text-balance">
              {formSubtitle}
            </p>
          )}
        </div>
      </header>

      {/* Left brand panel (desktop): sticky so it stays put while the form column
          scrolls. The videos' night sky (from .pub-starfield) with two flat shapes in
          their colours, the same pair the landing page hero uses. Never a glow. */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-1/2 xl:w-2/5 pub-starfield text-white relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -bottom-16 h-56 w-56 rounded-[45%_55%_50%_50%] bg-[#f08a6c] opacity-80"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-24 h-32 w-32 rotate-[14deg] rounded-[1.75rem] bg-[#2f9c8f] opacity-80"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-16 bottom-28 h-12 w-12 rounded-full bg-[#e9a23b] opacity-90"
        />
        <div
          className={`absolute top-0 right-0 bottom-0 w-px bg-gradient-to-b from-transparent ${a.hairline} to-transparent pointer-events-none`}
        />

        <div className="relative z-10 flex flex-col h-full w-full px-12 py-12 max-w-xl mx-auto">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 hover:opacity-90 transition-opacity"
          >
            <BrandMark color="#ffffff" className="h-8 w-8" />
            <span className="text-lg font-brand font-semibold tracking-tight">ApplyRight</span>
          </Link>

          <div className="flex-1 flex items-center py-8">
            <div className="space-y-8 w-full">
              <div>
                {badge && (
                  <span
                    className={`inline-flex items-center gap-1.5 mb-4 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${a.badgeDark}`}
                  >
                    {badge.icon}
                    {badge.label}
                  </span>
                )}
                <h1 className="text-[2rem] xl:text-[2.5rem] font-semibold leading-[1.15] tracking-tight text-slate-50 text-balance">
                  {leftHeading}
                </h1>
                {leftSubcopy && (
                  <p className="mt-4 text-slate-300/90 text-base leading-relaxed text-balance">
                    {leftSubcopy}
                  </p>
                )}
              </div>
              {valueProps.length > 0 && (
                <ul className="space-y-3 pt-2">
                  {valueProps.map((vp, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3 rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3"
                    >
                      <span
                        className={`mt-0.5 shrink-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#e9a23b]/15 ${a.icon}`}
                      >
                        {vp.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-slate-50">
                          {vp.titleKey ? t(vp.titleKey) : vp.title}
                        </p>
                        <p className="text-xs text-slate-300/80 leading-relaxed mt-0.5">
                          {vp.bodyKey ? t(vp.bodyKey) : vp.body}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-400 text-center">
            {t('common.copyright', { year: new Date().getFullYear() })}
          </p>
        </div>
      </aside>

      {/* Form column. On a phone the white card rises over the hero band's bottom
          edge (-mt-12); on desktop it sits centred on the cream ground. The card is
          paper white on cream, the same pairing as the landing page's CV cards. */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-start lg:justify-center px-4 pb-10 sm:px-8 lg:p-12">
        <div className="w-full max-w-md -mt-12 lg:mt-0">
          <div className="rounded-[1.75rem] bg-white px-5 py-6 sm:px-8 sm:py-8 shadow-[0_18px_40px_-24px_rgba(13,23,40,0.45)] ring-1 ring-[#1c2a5e]/[0.06]">
            <div className="hidden lg:block mb-7">
              {showLanguageSwitcher && (
                <div className="flex justify-end mb-3">
                  <LanguageSwitcher />
                </div>
              )}
              <div className="text-center">
                {badge && (
                  <span
                    className={`inline-flex items-center gap-1.5 mb-4 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${a.badgeLight}`}
                  >
                    {badge.icon}
                    {badge.label}
                  </span>
                )}
                {/* Headings are Gelasio app-wide (index.css). */}
                <h2 className="text-[2rem] font-bold leading-[1.15] text-[#0d1728] text-balance">
                  {formTitle}
                </h2>
                {formSubtitle && (
                  <p className="mt-2.5 text-[15px] leading-relaxed text-slate-500 text-balance">
                    {formSubtitle}
                  </p>
                )}
              </div>
            </div>
            {children}
          </div>

          {trustSignals.length > 0 && (
            <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
              {trustSignals.map((signal, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#2f9c8f] text-white">
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                  {/* Callers pass translation keys. t() returns unknown input
                      unchanged, so a plain literal still renders as-is. */}
                  {t(signal)}
                </li>
              ))}
            </ul>
          )}

          <p className="lg:hidden text-center mt-6 text-xs text-slate-400">
            {t('common.copyright', { year: new Date().getFullYear() })}
          </p>
        </div>
      </main>
    </motion.div>
  );
};

// Default value-prop set used by both pages (Register can override).
// Carries translation KEYS rather than literals: this is a module constant, so
// literals would be frozen in whatever language was active at import time.
export const DEFAULT_VALUE_PROPS = [
  {
    icon: <Zap className="w-4 h-4" />,
    titleKey: 'auth.shell.valueProps.tailor.title',
    bodyKey: 'auth.shell.valueProps.tailor.body',
  },
  {
    icon: <Gauge className="w-4 h-4" />,
    titleKey: 'auth.shell.valueProps.score.title',
    bodyKey: 'auth.shell.valueProps.score.body',
  },
  {
    icon: <ShieldCheck className="w-4 h-4" />,
    titleKey: 'auth.shell.valueProps.ownData.title',
    bodyKey: 'auth.shell.valueProps.ownData.body',
  },
];

export default AuthShell;
