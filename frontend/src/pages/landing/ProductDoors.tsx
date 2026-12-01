import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { zoneLabel } from '@/data/vocabulary';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { BusinessZone, HomeAirReading, ScenarioResponse } from '@/types/vera';
import type { LandingCopy } from './copy';

interface ProductDoorsProps {
  readonly copy: LandingCopy['doors'];
  readonly homeSample: ScenarioResponse | null;
  readonly businessSample: ScenarioResponse | null;
}

/** Fallback curve shaped like the 48-reading cycle (baseline → peak → ventilation → recovery). */
function fallbackReadings(): HomeAirReading[] {
  return Array.from({ length: 48 }, (_, i) => {
    const phase = i < 16 ? 'baseline' : i < 24 ? 'anomaly_peak' : i < 32 ? 'intervention' : 'recovery';
    const peak = Math.exp(-((i - 21) ** 2) / 10) * 320;
    const raw = 326 + Math.sin(i * 0.9) * 5 + peak + (i >= 24 && i < 32 ? (32 - i) * 6 : 0);
    return { seq: i + 1, timestamp: '', raw_signal: raw, phase };
  });
}

const FALLBACK_ZONES: BusinessZone[] = [
  ['Oficinas', 1050, 1200, 12.5],
  ['Producción', 4200, 4800, 12.5],
  ['Bodega', 1440, 1600, 10],
  ['Logística', 2100, 2400, 12.5],
].map(([zone_name, kwh, baseline_kwh, reduction_pct]) => ({
  zone_name: zone_name as string,
  kwh: kwh as number,
  baseline_kwh: baseline_kwh as number,
  reduction_pct: reduction_pct as number,
  scope2_emissions_kg: 0,
  baseline_scope2_kg: 0,
  units_produced: 0,
  intensity_kg_per_unit: 0,
  emission_factor_kg_per_kwh: 0,
  is_synthetic: true,
  mitigation_action: '',
}));

function AirSparkline({ readings }: { readonly readings: readonly HomeAirReading[] }) {
  const W = 520;
  const H = 150;
  const values = readings.map((r) => r.raw_signal);
  const min = Math.min(...values) - 20;
  const max = Math.max(...values) + 20;
  const x = (i: number) => (i / Math.max(1, readings.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / (max - min)) * H;
  const line = readings.map((r, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(r.raw_signal).toFixed(1)}`).join(' ');
  const area = `${line} L${W},${H} L0,${H} Z`;
  const peakIdx = values.indexOf(Math.max(...values));

  const bands: { phase: string; start: number; end: number }[] = [];
  readings.forEach((r, i) => {
    const last = bands[bands.length - 1];
    if (last && last.phase === r.phase) last.end = i;
    else bands.push({ phase: r.phase, start: i, end: i });
  });
  const bandFill: Record<string, string> = {
    baseline: 'transparent',
    anomaly_peak: 'color-mix(in oklab, var(--warn) 10%, transparent)',
    intervention: 'color-mix(in oklab, var(--info) 8%, transparent)',
    recovery: 'color-mix(in oklab, var(--acc) 9%, transparent)',
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" aria-hidden>
      {bands.map((b) => (
        <rect key={`${b.phase}-${b.start}`} x={x(b.start)} y={0} width={Math.max(2, x(b.end) - x(b.start))} height={H} fill={bandFill[b.phase] ?? 'transparent'} />
      ))}
      <path d={area} fill="color-mix(in oklab, var(--acc) 14%, transparent)" />
      <path d={line} fill="none" stroke="var(--acc)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {peakIdx >= 0 && (
        <g>
          <circle cx={x(peakIdx)} cy={y(values[peakIdx])} r={9} fill="color-mix(in oklab, var(--warn) 25%, transparent)" />
          <circle cx={x(peakIdx)} cy={y(values[peakIdx])} r={4} fill="var(--warn)" />
        </g>
      )}
    </svg>
  );
}

export function ProductDoors({ copy, homeSample, businessSample }: ProductDoorsProps) {
  const { lang } = useI18n();
  const [hover, setHover] = useState<'home' | 'business' | null>(null);
  const readings = (homeSample?.readings as readonly HomeAirReading[] | undefined)?.length
    ? (homeSample?.readings as readonly HomeAirReading[])
    : fallbackReadings();
  const zones = businessSample?.zones.length ? businessSample.zones : FALLBACK_ZONES;
  const maxKwh = Math.max(...zones.map((z) => z.baseline_kwh));

  return (
    <section id="products" className="relative border-t border-line">
      <div className="mx-auto max-w-[1440px] px-5 pb-12 pt-24 sm:px-8 lg:pt-32">
        <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-acc">{copy.kicker}</div>
        <h2 className="mt-5 font-display text-[clamp(2.2rem,5vw,4.4rem)] font-medium leading-[0.95] tracking-[-0.035em]">
          {copy.title}
        </h2>
      </div>

      <div className="flex flex-col lg:min-h-[86vh] lg:flex-row" onMouseLeave={() => setHover(null)}>
        {/* ─────────── HOME DOOR (rendered in the Home world) ─────────── */}
        <Link
          to="/home"
          onMouseEnter={() => setHover('home')}
          onFocus={() => setHover('home')}
          className={cn(
            'world-home bg-paper-grain group relative flex flex-col justify-between overflow-hidden bg-bg p-7 text-fg transition-[flex-grow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:p-10 lg:p-14',
            hover === 'home' ? 'lg:grow-[1.45]' : 'lg:grow'
          )}
          style={{ flexBasis: 0 }}
        >
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-sage opacity-80 blur-2xl transition-transform duration-1000 group-hover:scale-110"
            aria-hidden
          />
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-[12px] font-semibold text-acc shadow-sm ring-1 ring-line">
              <span className="h-1.5 w-1.5 rounded-full bg-acc" />
              {copy.home.tag}
            </div>
            <h3 className="mt-8 max-w-[16ch] font-display text-[clamp(2rem,3.6vw,3.4rem)] font-medium leading-[1.02] tracking-[-0.02em]">
              {copy.home.title}
            </h3>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-mute">{copy.home.body}</p>
          </div>

          <div className="relative mt-10">
            <div className="rounded-[28px] bg-surface p-5 shadow-[0_30px_60px_-30px_rgba(23,36,30,0.25)] ring-1 ring-line">
              <div className="mb-3 flex items-center justify-between text-[12px] text-mute">
                <span className="font-semibold text-fg">{copy.cycle}</span>
                <span className="rounded-full bg-[color-mix(in_oklab,var(--warn)_12%,transparent)] px-2 py-0.5 font-semibold text-warn">
                  {copy.home.chip}
                </span>
              </div>
              <AirSparkline readings={readings} />
            </div>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
              <ul className="flex flex-wrap gap-2">
                {copy.home.bullets.map((b) => (
                  <li key={b} className="rounded-full bg-surface-2 px-3 py-1.5 text-[12.5px] text-fg ring-1 ring-line">
                    {b}
                  </li>
                ))}
              </ul>
              <span className="inline-flex items-center gap-2 rounded-full bg-fg px-5 py-3 text-sm font-semibold text-bg transition-transform group-hover:translate-x-1">
                {copy.home.cta} <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Link>

        {/* ─────────── BUSINESS DOOR (rendered in the Business world) ─────────── */}
        <Link
          to="/business"
          onMouseEnter={() => setHover('business')}
          onFocus={() => setHover('business')}
          className={cn(
            'world-business group relative flex flex-col justify-between overflow-hidden bg-bg p-7 text-fg transition-[flex-grow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:p-10 lg:p-14',
            hover === 'business' ? 'lg:grow-[1.45]' : 'lg:grow'
          )}
          style={{ flexBasis: 0 }}
        >
          <div className="bg-fine-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden />
          <div className="relative">
            <div className="inline-flex items-center gap-2 border border-line-strong px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-acc">
              <span className="h-1.5 w-1.5 bg-acc" />
              {copy.business.tag}
            </div>
            <h3 className="mt-8 max-w-[18ch] font-display text-[clamp(1.9rem,3.4vw,3.2rem)] font-semibold leading-[1.04] tracking-[-0.025em]">
              {copy.business.title}
            </h3>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-mute">{copy.business.body}</p>
          </div>

          <div className="relative mt-10">
            <div className="border border-line-strong bg-surface">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-mute">
                <span>{copy.zones}</span>
                <span className="text-warn">{copy.business.chip}</span>
              </div>
              <div className="divide-y divide-line">
                {zones.map((z) => (
                  <div key={z.zone_name} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-3 px-4 py-3">
                    <span className="truncate text-[13px] text-fg">{zoneLabel(z.zone_name, lang)}</span>
                    <span className="relative h-3">
                      <span className="absolute inset-y-0 left-0 bg-line-strong" style={{ width: `${(z.baseline_kwh / maxKwh) * 100}%` }} />
                      <span
                        className="absolute inset-y-[3px] left-0 bg-acc transition-[width] duration-700"
                        style={{ width: `${(z.kwh / maxKwh) * 100}%` }}
                      />
                    </span>
                    <span
                      className={cn(
                        'text-right font-mono text-[12px] tnum',
                        z.reduction_pct >= 0 ? 'text-ok' : 'text-bad'
                      )}
                    >
                      {z.reduction_pct >= 0 ? '−' : '+'}
                      {Math.abs(z.reduction_pct).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
              <ul className="flex flex-wrap gap-2">
                {copy.business.bullets.map((b) => (
                  <li key={b} className="border border-line px-2.5 py-1.5 font-mono text-[11.5px] text-mute">
                    {b}
                  </li>
                ))}
              </ul>
              <span className="inline-flex items-center gap-2 bg-acc px-5 py-3 text-sm font-semibold text-acc-ink transition-transform group-hover:translate-x-1">
                {copy.business.cta} <ArrowRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Link>
      </div>
    </section>
  );
}
