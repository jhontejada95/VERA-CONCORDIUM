import { BadgeCheck, MessageSquareText, Radio } from 'lucide-react';
import { Reveal } from '@/components/shared/Reveal';
import type { LandingCopy } from './copy';

interface HowItWorksProps {
  readonly copy: LandingCopy['how'];
}

const ICONS = [Radio, MessageSquareText, BadgeCheck] as const;

/** The plain-language promise, before any of the machinery. */
export function HowItWorks({ copy }: HowItWorksProps) {
  return (
    <section id="how" className="relative border-t border-line bg-bg-2">
      <div className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-acc">{copy.kicker}</div>
            <h2 className="mt-5 font-display text-[clamp(2.4rem,5vw,4.4rem)] font-medium leading-[0.95] tracking-[-0.04em] text-balance">
              {copy.title}
            </h2>
          </div>
          <p className="max-w-md text-[16px] leading-relaxed text-mute lg:col-span-4 lg:col-start-9">{copy.note}</p>
        </div>

        <ol className="relative mt-16 grid gap-px bg-line md:grid-cols-3">
          {copy.steps.map((step, i) => {
            const Icon = ICONS[i] ?? BadgeCheck;
            return (
              <Reveal as="li" key={step.title} delay={i * 0.08} className="group relative bg-bg-2 p-7 sm:p-9">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center border border-line-strong text-acc transition-colors group-hover:border-acc">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-[56px] font-light leading-none tracking-[-0.05em] text-line-strong tnum">0{i + 1}</span>
                </div>
                <h3 className="mt-10 font-display text-[26px] font-medium tracking-[-0.02em] text-fg">{step.title}</h3>
                <p className="mt-3 max-w-[24rem] text-[15.5px] leading-relaxed text-mute">{step.body}</p>
                <span className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-acc transition-transform duration-500 group-hover:scale-x-100" aria-hidden />
              </Reveal>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
