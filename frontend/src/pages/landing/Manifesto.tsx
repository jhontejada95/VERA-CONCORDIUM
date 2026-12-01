import { Check, X } from 'lucide-react';
import { Reveal } from '@/components/shared/Reveal';
import type { LandingCopy } from './copy';

interface ManifestoProps {
  readonly copy: LandingCopy['scope'];
}

export function Manifesto({ copy }: ManifestoProps) {
  return (
    <section id="scope" className="relative border-t border-line bg-bg-2">
      <div className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-36">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-warn">{copy.kicker}</div>
            <h2 className="mt-6 font-serif text-[clamp(3rem,7.5vw,7rem)] font-normal italic leading-[0.92] tracking-[-0.02em] text-fg">
              {copy.title}
            </h2>
          </div>
          <p className="max-w-md self-end text-[17px] leading-relaxed text-mute lg:col-span-4 lg:col-start-9">{copy.lede}</p>
        </div>

        <div className="mt-16 grid border-t-2 border-warn lg:grid-cols-2">
          <Reveal className="border-b border-line py-8 lg:border-b-0 lg:border-r lg:pr-12">
            <h3 className="font-mono text-[12px] uppercase tracking-[0.18em] text-acc">{copy.verifiesTitle}</h3>
            <ul className="mt-6 divide-y divide-line">
              {copy.verifies.map((item) => (
                <li key={item} className="flex items-start gap-4 py-4 text-[17px] text-fg">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-acc" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1} className="py-8 lg:pl-12">
            <h3 className="font-mono text-[12px] uppercase tracking-[0.18em] text-warn">{copy.notTitle}</h3>
            <ul className="mt-6 divide-y divide-line">
              {copy.not.map((item) => (
                <li key={item} className="flex items-start gap-4 py-4 text-[17px] text-mute">
                  <X className="mt-1 h-4 w-4 shrink-0 text-warn" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
