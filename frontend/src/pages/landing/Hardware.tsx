import { AlertTriangle, TimerReset } from 'lucide-react';
import { useState } from 'react';
import { Reveal } from '@/components/shared/Reveal';
import { buildApiUrl } from '@/lib/env';
import { cn } from '@/lib/utils';
import type { LandingCopy } from './copy';

interface HardwareProps {
  readonly copy: LandingCopy['hardware'];
}

/** Hotspot coordinates on /img/sensor.jpg (percent of width / height). */
const HOTSPOTS: readonly { readonly x: number; readonly y: number }[] = [
  { x: 53, y: 40 },
  { x: 51, y: 53 },
  { x: 65, y: 41.5 },
  { x: 74, y: 78 },
];

export function Hardware({ copy }: HardwareProps) {
  const [active, setActive] = useState<number | null>(0);

  return (
    <section id="hardware" className="relative border-t border-line bg-bg-2">
      <div className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-5 lg:pr-6">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-acc">{copy.kicker}</div>
            <h2 className="mt-5 font-display text-[clamp(2.2rem,4.4vw,3.9rem)] font-medium leading-[0.98] tracking-[-0.035em] text-balance">
              {copy.title}
            </h2>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-mute">{copy.lede}</p>

            <ol className="mt-12 border-t border-line">
              {copy.parts.map((part, i) => (
                <li key={part.name} className="border-b border-line">
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onClick={() => setActive(i)}
                    className="grid w-full grid-cols-[2.5rem_1fr] gap-3 py-5 text-left"
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-7 w-7 items-center justify-center border font-mono text-[11px] transition-colors',
                        active === i ? 'border-acc bg-acc text-acc-ink' : 'border-line-strong text-mute'
                      )}
                    >
                      {i + 1}
                    </span>
                    <span>
                      <span className={cn('block text-lg font-medium transition-colors', active === i ? 'text-fg' : 'text-mute')}>
                        {part.name}
                      </span>
                      <span
                        className={cn(
                          'grid transition-[grid-template-rows,opacity] duration-500',
                          active === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        )}
                      >
                        <span className="overflow-hidden">
                          <span className="block pt-2 text-[15px] leading-relaxed text-mute">{part.body}</span>
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:col-span-6 lg:col-start-7">
            <Reveal className="relative">
              <figure className="relative">
                <div className="relative aspect-[3/4] overflow-hidden border border-line-strong bg-surface">
                  <img
                    src={buildApiUrl('/img/sensor.jpg')}
                    alt="VERA prototype: ESP8266 with MQ-135 gas sensor and GPS module on a breadboard, next to a window"
                    loading="lazy"
                    className="h-full w-full object-cover saturate-[0.85]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-bg/70 via-transparent to-transparent" aria-hidden />
                  {HOTSPOTS.map((spot, i) => (
                    <button
                      key={copy.parts[i]?.name ?? i}
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      onClick={() => setActive(i)}
                      aria-label={copy.parts[i]?.name}
                      className="absolute -translate-x-1/2 -translate-y-1/2"
                      style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    >
                      <span className="relative flex h-8 w-8 items-center justify-center">
                        {active === i && <span className="animate-ping-soft absolute inset-0 rounded-full bg-acc/60" />}
                        <span
                          className={cn(
                            'relative flex h-7 w-7 items-center justify-center rounded-full border font-mono text-[11px] font-semibold backdrop-blur transition-colors',
                            active === i ? 'border-acc bg-acc text-acc-ink' : 'border-white/70 bg-black/40 text-white'
                          )}
                        >
                          {i + 1}
                        </span>
                      </span>
                    </button>
                  ))}
                  <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between gap-4 p-5">
                    <figcaption className="max-w-xs font-mono text-[11px] uppercase leading-relaxed tracking-[0.14em] text-white/80">
                      {copy.caption}
                    </figcaption>
                    <img
                      src={buildApiUrl('/img/sensor2.jpg')}
                      alt="Second angle of the VERA field unit"
                      loading="lazy"
                      className="hidden h-28 w-28 border border-white/30 object-cover shadow-2xl sm:block"
                    />
                  </div>
                </div>
              </figure>
            </Reveal>

            <div className="mt-px grid gap-px bg-line sm:grid-cols-2">
              <div className="bg-bg-2 p-6">
                <TimerReset className="h-5 w-5 text-info" />
                <div className="mt-4 text-[15px] font-medium text-fg">{copy.calibration.title}</div>
                <p className="mt-2 text-sm leading-relaxed text-mute">{copy.calibration.body}</p>
              </div>
              <div className="bg-bg-2 p-6">
                <AlertTriangle className="h-5 w-5 text-warn" />
                <div className="mt-4 text-[15px] font-medium text-fg">{copy.adc.title}</div>
                <p className="mt-2 text-sm leading-relaxed text-mute">
                  <code className="font-mono text-warn">is_certified_co2: false</code>
                  {copy.adc.body.replace('is_certified_co2: false', '')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
