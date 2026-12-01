import { ArrowDown, ArrowRight, BadgeCheck } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import type { LandingCopy } from './copy';

const HeroScene = lazy(() => import('./HeroScene'));

interface HeroProps {
  readonly copy: LandingCopy['hero'];
}

const EASE = [0.16, 1, 0.3, 1] as const;

export function Hero({ copy }: HeroProps) {
  const reduce = useReducedMotion();
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 28 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 1, delay, ease: EASE },
        };

  return (
    <section id="top" className="relative isolate min-h-[100svh] overflow-hidden">
      {/* blueprint grid + vignette */}
      <div className="bg-blueprint mask-fade-b absolute inset-0 -z-20 opacity-60" aria-hidden />
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(60% 55% at 72% 46%, color-mix(in oklab, var(--info) 9%, transparent), transparent 70%), radial-gradient(40% 40% at 72% 86%, color-mix(in oklab, var(--acc) 10%, transparent), transparent 70%)',
        }}
        aria-hidden
      />

      <Suspense fallback={null}>
        <HeroScene className="absolute inset-0 -z-10 opacity-45 lg:opacity-100" layerLabels={copy.layers} />
      </Suspense>

      <div className="mx-auto flex min-h-[100svh] max-w-[1440px] flex-col px-5 pb-8 pt-28 sm:px-8 lg:pt-28">
        <div className="max-w-[920px]">
          <motion.div {...rise(0.05)} className="mb-7 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.2em] text-mute">
            <span className="h-px w-10 bg-acc" />
            {copy.eyebrow}
          </motion.div>

          <h1 className="font-display text-[clamp(2.4rem,4.8vw,4.7rem)] font-medium leading-[0.9] tracking-[-0.045em] text-fg">
            <motion.span {...rise(0.12)} className="block">
              {copy.titleA}
            </motion.span>
            <motion.span {...rise(0.2)} className="block">
              {copy.titleB}
            </motion.span>
            <motion.span {...rise(0.3)} className="block text-mute">
              {copy.titleC}{' '}
              <span className="font-serif text-[1.08em] font-normal italic tracking-[-0.02em] text-acc">{copy.titleD}</span>
            </motion.span>
          </h1>

          <motion.p {...rise(0.42)} className="mt-8 max-w-[34rem] text-pretty text-[17px] leading-relaxed text-mute sm:text-lg">
            {copy.thesis}
          </motion.p>

          <motion.div {...rise(0.52)} className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/home"
              className="group inline-flex items-center justify-between gap-6 bg-[var(--home-cream)] px-5 py-4 text-[15px] font-semibold text-[var(--home-ink)] transition-transform duration-300 hover:-translate-y-0.5"
            >
              {copy.ctaHome}
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <Link
              to="/business"
              className="group inline-flex items-center justify-between gap-6 border border-info/45 bg-[var(--biz-navy)] px-5 py-4 text-[15px] font-semibold text-fg transition-all duration-300 hover:-translate-y-0.5 hover:border-info"
            >
              {copy.ctaBusiness}
              <ArrowRight className="h-4 w-4 text-info transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </motion.div>

          <motion.div {...rise(0.6)} className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-[13px]">
            <a
              href="#how"
              className="inline-flex items-center gap-2 text-mute underline decoration-line-strong underline-offset-[6px] transition-colors hover:text-fg hover:decoration-acc"
            >
              <ArrowDown className="h-4 w-4 text-acc" />
              {copy.howLink}
            </a>
            <a
              href="#under-the-hood"
              className="inline-flex items-center gap-2 border border-acc/30 px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-acc transition-colors hover:border-acc"
            >
              <BadgeCheck className="h-3.5 w-3.5" />
              {copy.verified}
            </a>
          </motion.div>
        </div>

        <motion.div
          {...(reduce ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 1.2, delay: 0.8 } })}
          className="mt-auto pt-16"
        >
          <div className="grid grid-cols-3 border-t border-line-strong bg-bg/60 backdrop-blur-[2px] lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.3fr)]">
            {copy.proof.map((item) => (
              <div key={item.label} className="border-r border-line py-5 pr-4 last:border-r-0 lg:last:border-r">
                <div className="font-display text-[clamp(2rem,4vw,3.5rem)] font-light leading-none tracking-[-0.04em] text-fg tnum">
                  {item.value}
                </div>
                <div className="mt-2 max-w-[12rem] text-[11.5px] uppercase leading-snug tracking-[0.12em] text-mute">
                  {item.label}
                </div>
              </div>
            ))}
            <div className="col-span-3 hidden flex-col justify-center gap-2 py-5 pl-6 lg:col-span-1 lg:flex">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                <BadgeCheck className="h-4 w-4 text-acc" /> {copy.sealTitle}
              </div>
              <p className="max-w-[20rem] text-[12.5px] leading-snug text-mute">{copy.sealBody}</p>
              <a href="#under-the-hood" className="inline-flex w-fit items-center gap-1 text-[12.5px] font-medium text-info hover:underline">
                {copy.sealLink} <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.18em] text-faint">
            <span className="relative block h-8 w-px overflow-hidden bg-line">
              <span className="absolute inset-x-0 top-0 h-1/2 bg-acc" style={{ animation: 'vera-scan 1.8s ease-in-out infinite' }} />
            </span>
            {copy.scroll}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
