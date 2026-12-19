import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CircleDashed,
  FileSearch,
  HeartPulse,
  MessageCircle,
  Palette,
  PenLine,
  Quote,
} from 'lucide-react';
import { useTranslation, Trans } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import axios from 'axios';
import Seo from '../components/Seo';
import AriaOrbit from '../components/cv/AriaOrbit';
import Footer from '../components/Footer';
import PublicNavbar from '../components/PublicNavbar';
import '../styles/public.css';

/*
 * The landing page, in the colours of the ApplyRight videos.
 *
 * The story runs the way the videos do: the problem first ("Every CV says this."),
 * then Meet ARIA 2.0, then what ARIA does, and it ends on "Apply the right way.
 * ApplyRight." Every claim on this page is something the app does today; there are
 * no stats, no other brands' logos and no prices beyond what Pricing shows.
 */

const Motion = motion;

// Fade-and-rise as a block scrolls into view. Off when the visitor asks for less motion.
const Reveal = ({ children, delay = 0, className = '', as = 'div' }) => {
  const reduce = useReducedMotion();
  if (reduce) {
    const Plain = as;
    return <Plain className={className}>{children}</Plain>;
  }
  const Tag = Motion[as] || Motion.div;
  return (
    <Tag
      // Starts BEFORE the block scrolls into view (the 160px bottom margin) and needs
      // only a sliver of it on screen, so a phone never scrolls onto an empty section
      // waiting for 20% of a tall block to show. (Reported on iPhone, Dec 18.)
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0, margin: '0px 0px 160px 0px' }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </Tag>
  );
};

const Kicker = ({ children, dark = false }) => (
  <p
    className={`font-mono text-[0.7rem] font-semibold uppercase tracking-[0.2em] ${
      dark ? 'text-[#fcd38a]' : 'text-[#b45309]'
    }`}
  >
    {children}
  </p>
);

// Big serif title with one accent word, as on every video title card.
const SectionTitle = ({ lead, accent, dark = false, className = '' }) => (
  <h2
    className={`font-heading text-[clamp(2.1rem,5vw,3.6rem)] font-bold leading-[1.04] tracking-[-0.02em] ${
      dark ? 'text-white' : 'text-[#0d1728]'
    } ${className}`}
  >
    {lead}{' '}
    <span className={`italic ${dark ? 'pub-accent-dark' : 'pub-accent-light'}`}>{accent}</span>
  </h2>
);

const ChatBubble = ({ from, label, children }) => {
  const aria = from === 'aria';
  return (
    <div className={`flex ${aria ? 'justify-start' : 'justify-end'}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-3 shadow-lg ${
          aria
            ? 'rounded-tl-sm bg-white text-[#0d1728]'
            : 'rounded-tr-sm bg-[#e9a23b] text-[#0d1728]'
        }`}
      >
        <p
          className={`mb-1 flex items-center gap-1.5 text-xs font-bold ${
            aria ? 'text-[#1c2a5e]' : 'text-[#5a3a0a]'
          }`}
        >
          {aria && <AriaOrbit size={14} />}
          {label}
        </p>
        <p className="text-[0.98rem] leading-snug">{children}</p>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ hero ---- */

// Flat shapes like the reference site's hero, in the videos' colours.
const HeroShapes = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    <div className="pub-dots absolute left-[4%] top-[22%] h-40 w-40 text-white/15 sm:h-56 sm:w-56" />
    <div className="absolute -left-20 bottom-2 h-40 w-40 rounded-[45%_55%_50%_50%] bg-[#f08a6c] opacity-90 sm:h-56 sm:w-56 lg:-left-28 lg:bottom-6" />
    <div className="absolute right-[-56px] top-20 h-24 w-24 rotate-[14deg] rounded-[1.75rem] bg-[#2f9c8f] opacity-90 sm:right-[-40px] sm:top-28 sm:h-40 sm:w-40 lg:right-[3%] lg:top-32" />
    <div className="absolute bottom-28 right-[4%] hidden h-24 w-24 rounded-tl-full bg-[#fcefc6] opacity-90 lg:block" />
    <div className="absolute left-[46%] top-24 hidden h-5 w-5 rounded-full border-[3px] border-[#e9a23b] lg:block" />
  </div>
);

// The CV card from the videos: a generic line gets the red pen, a real one gets
// highlighted, and ARIA asks the question that got it there.
const HeroVisual = ({ t }) => (
  <div className="relative mx-auto w-full max-w-[440px] pt-4">
    <div className="pub-paper relative rotate-[-1.5deg] p-6 sm:p-7">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <p className="font-heading text-xl font-bold text-[#0d1728]">
            {t('landing.home.visual.cvName')}
          </p>
          <p className="text-sm text-slate-500">{t('landing.home.visual.cvRole')}</p>
        </div>
        <span className="h-10 w-10 rounded-full bg-[#fde2d2]" />
      </div>
      <p className="mt-4 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-[#b45309]">
        {t('landing.home.visual.cvSection')}
      </p>
      <p className="pub-pen-strike mt-3 text-[0.95rem] leading-snug text-slate-500">
        {t('landing.home.visual.genericLine')}
      </p>
      <p className="pub-pen-note mt-1 rotate-[-2deg] text-lg">{t('landing.home.visual.penNote')}</p>
      <p className="mt-3 text-[0.98rem] font-semibold leading-snug text-[#0d1728]">
        <span className="pub-highlight">{t('landing.home.visual.betterLine')}</span>
      </p>
      <div className="mt-5 space-y-2">
        <span className="block h-2 w-full rounded-full bg-slate-100" />
        <span className="block h-2 w-4/5 rounded-full bg-slate-100" />
      </div>
    </div>

    <div className="relative -mt-4 ml-auto w-[86%] rounded-2xl rounded-tr-sm bg-[#1c2a5e] p-4 text-white shadow-xl ring-1 ring-white/10 sm:-mr-6">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-white">
          <AriaOrbit size={16} tone="mono" />
        </span>
        <span className="text-sm font-bold text-[#e9a23b]">{t('landing.home.visual.aria')}</span>
      </div>
      <p className="mt-2 text-[0.95rem] leading-snug">{t('landing.home.visual.ariaAsk')}</p>
    </div>

    <div className="absolute -left-2 -top-2 flex items-center gap-2 rounded-full bg-[#d4f3e1] px-3.5 py-2 text-[#0c4b38] shadow-lg sm:-left-8">
      <HeartPulse size={16} />
      <span className="text-xs font-bold">{t('landing.home.visual.health')}</span>
      <span className="text-xs">{t('landing.home.visual.healthBody')}</span>
    </div>
  </div>
);

const Hero = ({ t }) => (
  <section className="pub-starfield pub-curve-bottom z-10 overflow-hidden pb-24 pt-32 text-white sm:pb-28 lg:pb-36 lg:pt-40">
    <HeroShapes />
    <div className="relative mx-auto grid max-w-[1180px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-12">
      <Reveal className="text-center lg:text-left">
        <Kicker dark>{t('landing.home.hero.kicker')}</Kicker>
        <h1 className="mt-5 font-heading text-[clamp(2.5rem,7vw,4.6rem)] font-bold leading-[1.02] tracking-[-0.025em] text-white">
          <span className="block text-white/80">{t('landing.home.hero.titleLead')}</span>
          <span className="block">
            {t('landing.home.hero.titleApply')}{' '}
            <span className="pub-accent-dark italic">{t('landing.home.hero.titleAccent')}</span>
          </span>
        </h1>
        <p className="mx-auto mt-6 max-w-[46ch] text-lg leading-relaxed text-white/80 lg:mx-0">
          {t('landing.home.hero.subcopy')}
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
          <Link to="/register" className="pub-btn pub-btn-gold w-full sm:w-auto">
            {t('landing.home.hero.ctaPrimary')} <ArrowRight size={18} />
          </Link>
          <a href="#how" className="pub-btn pub-btn-ghost-dark w-full sm:w-auto">
            {t('landing.home.hero.ctaSecondary')}
          </a>
        </div>
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-white/75 lg:justify-start">
          {['note1', 'note2', 'note3'].map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <Check size={15} className="text-[#e9a23b]" />
              {t(`landing.home.hero.${k}`)}
            </li>
          ))}
        </ul>
      </Reveal>
      <Reveal delay={0.15}>
        <HeroVisual t={t} />
      </Reveal>
    </div>
  </section>
);

/* --------------------------------------------------------------- problem ---- */

// Sits tucked under the hero's curve, so the navy swoops into peach.
const Problem = ({ t }) => (
  <section className="pub-bg-peach relative -mt-16 overflow-hidden pb-24 pt-36 md:-mt-28 md:pt-48">
    <div className="mx-auto grid max-w-[1180px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:px-12">
      <Reveal>
        <Kicker>{t('landing.home.problem.kicker')}</Kicker>
        <SectionTitle
          className="mt-4"
          lead={t('landing.home.problem.titleLead')}
          accent={t('landing.home.problem.titleAccent')}
        />
        <p className="mt-5 max-w-[44ch] text-lg leading-relaxed text-[#3b2a22]">
          {t('landing.home.problem.body')}
        </p>
      </Reveal>
      <Reveal delay={0.1} className="relative">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`pub-paper p-4 ${
                i === 3 ? 'outline outline-[3px] outline-offset-4 outline-[#d62828]' : ''
              }`}
            >
              <span className="block h-2 w-1/2 rounded-full bg-slate-200" />
              <p className="mt-3 text-[0.8rem] leading-snug text-slate-500 sm:text-sm">
                {t('landing.home.problem.line')}
              </p>
              <span className="mt-3 block h-2 w-3/4 rounded-full bg-slate-100" />
            </div>
          ))}
        </div>
        <p className="pub-pen-note mt-6 text-right text-2xl">{t('landing.home.problem.yours')}</p>
      </Reveal>
    </div>
  </section>
);

/* ------------------------------------------------------------- meet aria ---- */

const MeetAria = ({ t }) => (
  <section className="pub-starfield overflow-hidden py-24 text-white md:py-32">
    <div className="mx-auto grid max-w-[1180px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:px-12">
      <Reveal className="text-center lg:text-left">
        <span className="inline-grid h-20 w-20 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20">
          <AriaOrbit size={44} tone="mono" />
        </span>
        <div className="mt-6">
          <Kicker dark>{t('landing.home.aria.kicker')}</Kicker>
        </div>
        <SectionTitle
          dark
          className="mt-4"
          lead={t('landing.home.aria.titleLead')}
          accent={t('landing.home.aria.titleAccent')}
        />
        <p className="mx-auto mt-5 max-w-[44ch] text-lg leading-relaxed text-white/80 lg:mx-0">
          {t('landing.home.aria.body')}
        </p>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="mx-auto max-w-[520px] space-y-4">
          <ChatBubble from="aria" label={t('landing.home.visual.aria')}>
            {t('landing.journey.ariaQuestion')}
          </ChatBubble>
          <ChatBubble from="you" label={t('landing.home.aria.you')}>
            {t('landing.journey.userAnswer')}
          </ChatBubble>
          <ChatBubble from="aria" label={t('landing.home.visual.aria')}>
            {t('landing.journey.ariaFollowUp')}
          </ChatBubble>
        </div>
      </Reveal>
    </div>
  </section>
);

/* -------------------------------------------------------- what aria does ---- */

const FEATURE_TONES = {
  butter: 'bg-[#fcefc6] text-[#0d1728]',
  mint: 'bg-[#d4f3e1] text-[#0c4b38]',
  peach: 'bg-[#fde2d2] text-[#3b2a22]',
  terra: 'bg-[#ba6136] text-white',
  court: 'bg-[#0c4b38] text-white',
};

const FeatureCard = ({ tone, icon, title, body, children, className = '' }) => {
  const Icon = icon;
  const dark = tone === 'terra' || tone === 'court';
  return (
    <Reveal className={`h-full ${className}`}>
      <article
        className={`flex h-full flex-col rounded-[1.75rem] p-6 sm:p-8 ${FEATURE_TONES[tone]}`}
      >
        <span
          className={`grid h-11 w-11 place-items-center rounded-full ${
            dark ? 'bg-white/15 text-white' : 'bg-white text-[#1c2a5e]'
          }`}
        >
          <Icon size={20} />
        </span>
        <h3 className="mt-5 font-heading text-2xl font-bold leading-tight text-current">{title}</h3>
        <p className={`mt-3 leading-relaxed ${dark ? 'text-white/85' : 'opacity-85'}`}>{body}</p>
        {children && <div className="mt-6 flex-1">{children}</div>}
      </article>
    </Reveal>
  );
};

const WhatAriaDoes = ({ t }) => (
  <section className="pub-bg-cream py-24 md:py-32">
    <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-12">
      <Reveal className="mx-auto max-w-[760px] text-center">
        <Kicker>{t('landing.home.does.kicker')}</Kicker>
        <SectionTitle
          className="mt-4"
          lead={t('landing.home.does.titleLead')}
          accent={t('landing.home.does.titleAccent')}
        />
      </Reveal>

      <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-6">
        <FeatureCard
          className="lg:col-span-3"
          tone="butter"
          icon={MessageCircle}
          title={t('landing.home.does.askTitle')}
          body={t('landing.home.does.askBody')}
        >
          <div className="rounded-2xl rounded-tl-sm bg-white p-4 text-[#0d1728] shadow-sm">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#1c2a5e]">
              <AriaOrbit size={14} /> {t('landing.home.visual.aria')}
            </p>
            <p className="text-sm leading-snug">{t('landing.home.visual.ariaAsk')}</p>
          </div>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-3"
          tone="mint"
          icon={FileSearch}
          title={t('landing.home.does.jobTitle')}
          body={t('landing.home.does.jobBody')}
        >
          <ul className="space-y-2 rounded-2xl bg-white p-4 text-sm text-[#0d1728] shadow-sm">
            {[
              ['jobLine1', true],
              ['jobLine2', true],
              ['jobLine3', false],
            ].map(([k, ok]) => (
              <li key={k} className="flex items-center justify-between gap-3">
                <span className="leading-snug">{t(`landing.home.does.${k}`)}</span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[0.7rem] font-bold ${
                    ok ? 'bg-[#d4f3e1] text-[#0c4b38]' : 'bg-[#fde2d2] text-[#9a3412]'
                  }`}
                >
                  {ok ? t('landing.home.does.covered') : t('landing.home.does.missing')}
                </span>
              </li>
            ))}
          </ul>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-2"
          tone="peach"
          icon={PenLine}
          title={t('landing.home.does.writeTitle')}
          body={t('landing.home.does.writeBody')}
        >
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm">
            <p className="pub-pen-strike leading-snug text-slate-500">
              {t('landing.home.visual.genericLine')}
            </p>
            <p className="mt-2 font-semibold leading-snug text-[#0d1728]">
              <span className="pub-highlight">{t('landing.home.visual.betterLine')}</span>
            </p>
          </div>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-2"
          tone="terra"
          icon={Palette}
          title={t('landing.home.does.designTitle')}
          body={t('landing.home.does.designBody')}
        >
          <div className="space-y-3 rounded-2xl bg-white/10 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span>{t('landing.home.does.accent')}</span>
              <span className="flex gap-1.5">
                {['#1c2a5e', '#0c4b38', '#fde2d2', '#e9a23b'].map((c) => (
                  <span
                    key={c}
                    className="h-5 w-5 rounded-full ring-2 ring-white/70"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('landing.home.does.spacing')}</span>
              <span className="relative h-1.5 w-24 rounded-full bg-white/25">
                <span className="absolute left-[55%] top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white" />
              </span>
            </div>
            <p className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#0c4b38]">
              <Check size={14} /> {t('landing.home.does.fitsOnePage')}
            </p>
          </div>
        </FeatureCard>

        <FeatureCard
          className="md:col-span-2 lg:col-span-2"
          tone="court"
          icon={HeartPulse}
          title={t('landing.home.does.healthTitle')}
          body={t('landing.home.does.healthBody')}
        >
          <ul className="space-y-2 rounded-2xl bg-white/10 p-4 text-sm">
            {[
              ['landing.journey.summary', true],
              ['landing.journey.workHistory', true],
              ['landing.journey.education', true],
              ['landing.journey.skills', false],
            ].map(([k, done]) => (
              <li key={k} className="flex items-center justify-between">
                <span>{t(k)}</span>
                {done ? (
                  <span className="flex items-center gap-1 text-xs font-bold text-[#d4f3e1]">
                    <Check size={14} /> {t('landing.home.does.done')}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-bold text-[#fcd38a]">
                    <CircleDashed size={14} /> {t('landing.home.does.inProgress')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </FeatureCard>
      </div>
    </div>
  </section>
);

/* ---------------------------------------------------------------- steps ---- */

const StepDoodle = ({ n }) => {
  if (n === 1)
    return (
      <svg aria-hidden="true" width="56" height="56" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="26" stroke="#e9a23b" strokeWidth="3" strokeDasharray="6 7" />
      </svg>
    );
  if (n === 2)
    return (
      <svg aria-hidden="true" width="56" height="56" viewBox="0 0 64 64" fill="none">
        <path d="M32 8 58 54H6Z" stroke="#2f9c8f" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg aria-hidden="true" width="56" height="56" viewBox="0 0 64 64" fill="none">
      <path
        d="M6 36c6-14 12-14 18 0s12 14 18 0 12-14 16-4"
        stroke="#f08a6c"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

const Steps = ({ t }) => (
  <section id="how" className="scroll-mt-24 bg-white py-24 md:py-32">
    <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-12">
      <Reveal className="mx-auto max-w-[760px] text-center">
        <Kicker>{t('landing.home.steps.kicker')}</Kicker>
        <SectionTitle
          className="mt-4"
          lead={t('landing.home.steps.titleLead')}
          accent={t('landing.home.steps.titleAccent')}
        />
      </Reveal>
      <ol className="mt-14 grid gap-6 md:grid-cols-3">
        {[1, 2, 3].map((n, i) => (
          <Reveal as="li" key={n} delay={i * 0.08}>
            <div className="h-full rounded-[1.75rem] border-2 border-[#0d1728]/10 bg-[#fbf5e7] p-7">
              <div className="flex items-center justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-[#1c2a5e] font-heading text-xl font-bold text-white">
                  {n}
                </span>
                <StepDoodle n={n} />
              </div>
              <h3 className="mt-6 font-heading text-2xl font-bold text-[#0d1728]">
                {t(`landing.home.steps.s${n}Title`)}
              </h3>
              <p className="mt-3 leading-relaxed text-slate-600">
                {t(`landing.home.steps.s${n}Body`)}
              </p>
            </div>
          </Reveal>
        ))}
      </ol>
      <div className="mt-12 text-center">
        <Link to="/register" className="pub-btn pub-btn-navy">
          {t('landing.home.hero.ctaPrimary')} <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  </section>
);

/* --------------------------------------------------------- testimonials ---- */

const CARD_TONES = ['bg-[#fde2d2]', 'bg-[#d4f3e1]', 'bg-[#fbf5e7]'];

const Testimonials = ({ t, feedbacks }) => (
  <section className="pub-bg-butter py-24 md:py-32">
    <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-12">
      <Reveal className="mx-auto max-w-[760px] text-center">
        <Kicker>{t('landing.testimonials.kicker')}</Kicker>
        <h2 className="mt-4 font-heading text-[clamp(2.1rem,5vw,3.6rem)] font-bold leading-[1.04] text-[#0d1728]">
          {t('landing.testimonials.title')}
        </h2>
        <p className="mx-auto mt-4 max-w-[52ch] text-lg text-[#3b2a22]">
          {t('landing.home.testimonials.subcopy')}
        </p>
      </Reveal>
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {feedbacks.slice(0, 3).map((feedback, i) => {
          const first = feedback.user?.firstName || '';
          const last = feedback.user?.lastName || '';
          return (
            <Reveal key={feedback._id || i} delay={i * 0.08} className="h-full">
              <article
                className={`flex h-full flex-col justify-between rounded-[1.75rem] p-7 shadow-[0_18px_40px_-24px_rgba(13,23,40,0.45)] ${
                  CARD_TONES[i % CARD_TONES.length]
                }`}
              >
                <div>
                  <Quote size={28} className="text-[#b45309]" />
                  <p className="mt-4 font-heading text-lg italic leading-relaxed text-[#0d1728]">
                    {feedback.message}
                  </p>
                </div>
                <div className="mt-6 flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[#1c2a5e] text-xs font-bold text-white">
                    {`${first[0] || ''}${last[0] || ''}`}
                  </span>
                  <p className="font-semibold text-[#0d1728]">
                    {first} {last}
                  </p>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>
      <div className="mt-10 text-center">
        <Link to="/feedback" className="pub-btn pub-btn-ghost-light">
          {t('landing.testimonials.cta')} <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  </section>
);

/* --------------------------------------------------------------- pricing ---- */

const PricingStrip = ({ t }) => (
  <section className="pub-bg-mint relative overflow-hidden py-20 md:py-24">
    <div
      aria-hidden="true"
      className="pub-dots pointer-events-none absolute -right-10 top-6 h-48 w-48 text-[#0c4b38]/15"
    />
    <Reveal className="relative mx-auto max-w-[900px] px-5 text-center sm:px-8">
      <Kicker>{t('landing.home.pricing.kicker')}</Kicker>
      <h2 className="mt-4 font-heading text-[clamp(2rem,4.6vw,3.2rem)] font-bold leading-[1.06] text-[#0c4b38]">
        {t('billing.pricing.headingSeeker')}
      </h2>
      <p className="mx-auto mt-4 max-w-[56ch] text-lg leading-relaxed text-[#0c4b38]/85">
        <Trans i18nKey="billing.pricing.subcopySeeker" components={{ strong: <strong /> }} />
      </p>
      <ul className="mt-8 flex flex-wrap justify-center gap-3">
        {['chip1', 'chip2', 'chip3'].map((k) => (
          <li
            key={k}
            className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0c4b38] shadow-sm"
          >
            <Check size={15} /> {t(`landing.home.pricing.${k}`)}
          </li>
        ))}
      </ul>
      <Link to="/ai-credits" className="pub-btn pub-btn-navy mt-9">
        {t('landing.home.pricing.cta')} <ArrowRight size={18} />
      </Link>
    </Reveal>
  </section>
);

/* ---------------------------------------------------------------- guides ---- */

const GUIDES = [
  { to: '/ats-guide', key: 'footer.atsGuide', tone: 'bg-[#fde2d2] text-[#3b2a22]' },
  { to: '/cv-builder-guide', key: 'footer.cvBuilderGuide', tone: 'bg-[#fcefc6] text-[#0d1728]' },
  { to: '/aria-studio-guide', key: 'footer.ariaStudioGuide', tone: 'bg-[#1c2a5e] text-white' },
  { to: '/cv-health', key: 'footer.cvHealth', tone: 'bg-[#d4f3e1] text-[#0c4b38]' },
  { to: '/cv-tips', key: 'footer.cvTips', tone: 'bg-[#ba6136] text-white' },
  { to: '/how-ats-recruiters-work', key: 'footer.howAtsWorks', tone: 'bg-[#0c4b38] text-white' },
];

const Guides = ({ t }) => (
  <section className="pub-bg-cream pb-32 pt-24 md:pb-44 md:pt-32">
    <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-12">
      <Reveal className="mx-auto max-w-[760px] text-center">
        <Kicker>{t('landing.home.guides.kicker')}</Kicker>
        <SectionTitle
          className="mt-4"
          lead={t('landing.home.guides.titleLead')}
          accent={t('landing.home.guides.titleAccent')}
        />
      </Reveal>
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GUIDES.map((g, i) => (
          <Reveal key={g.to} delay={(i % 3) * 0.06}>
            <Link
              to={g.to}
              className={`group flex min-h-[150px] flex-col justify-between rounded-[1.5rem] p-6 transition-transform hover:-translate-y-1 ${g.tone}`}
            >
              <span className="font-heading text-2xl font-bold leading-tight">{t(g.key)}</span>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold">
                {t('landing.home.guides.read')}
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </div>
  </section>
);

/* --------------------------------------------------------------- closing ---- */

// The ending, as in every video: what ARIA does, then "Apply the right way.
// ApplyRight." on the starfield. No glow under the wordmark.
const Closing = ({ t }) => (
  <section className="pub-starfield -mt-16 overflow-hidden rounded-t-[50%_64px] py-28 text-center text-white md:-mt-24 md:rounded-t-[50%_120px] md:py-36">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -right-14 bottom-10 h-40 w-40 rotate-[14deg] rounded-[1.75rem] bg-[#2f9c8f] opacity-80"
    />
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-12 top-24 h-32 w-32 rounded-[45%_55%_50%_50%] bg-[#f08a6c] opacity-80"
    />
    <Reveal className="relative mx-auto max-w-[760px] px-5">
      <span className="inline-grid h-16 w-16 place-items-center rounded-full bg-white/10 ring-1 ring-white/20">
        <AriaOrbit size={34} tone="mono" />
      </span>
      <p className="mx-auto mt-6 max-w-[40ch] text-lg leading-relaxed text-white/80 md:text-xl">
        {t('landing.home.closing.aria')}
      </p>
      <h2 className="mt-8 font-heading text-[clamp(2.6rem,7vw,4.8rem)] font-bold leading-[1.02] tracking-[-0.02em] text-white">
        {t('landing.home.closing.title')}
      </h2>
      <p className="mt-2 font-brand text-[clamp(2rem,5vw,3.4rem)] font-semibold text-[#e9a23b]">
        {t('landing.home.closing.brand')}
      </p>
      <Link to="/register" className="pub-btn pub-btn-gold mt-10">
        {t('landing.home.closing.cta')} <ArrowRight size={18} />
      </Link>
    </Reveal>
  </section>
);

/* ------------------------------------------------------------------ page ---- */

const LandingPage = () => {
  const { t } = useTranslation();
  const [featuredFeedbacks, setFeaturedFeedbacks] = useState([]);

  useEffect(() => {
    const fetchFeatured = async () => {
      try {
        const { data } = await axios.get(`${import.meta.env.VITE_API_URL}/feedback/featured`);
        if (data.success) setFeaturedFeedbacks(data.data);
      } catch (error) {
        console.error('Error fetching featured feedbacks:', error);
      }
    };
    fetchFeatured();
  }, []);

  return (
    <div className="pub-bg-cream min-h-screen font-sans text-[#0d1728] selection:bg-[#fcefc6] selection:text-[#0d1728]">
      <Seo title={t('landing.seo.title')} description={t('landing.seo.description')} />
      <PublicNavbar />
      <main className="relative">
        <Hero t={t} />
        <Problem t={t} />
        <MeetAria t={t} />
        <WhatAriaDoes t={t} />
        <Steps t={t} />
        {featuredFeedbacks.length > 0 && <Testimonials t={t} feedbacks={featuredFeedbacks} />}
        <PricingStrip t={t} />
        <Guides t={t} />
        <Closing t={t} />
      </main>
      <Footer />
    </div>
  );
};

export default LandingPage;
