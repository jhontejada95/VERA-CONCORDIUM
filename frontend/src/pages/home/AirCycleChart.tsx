import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PHASE_FRIENDLY, PHASE_LABELS } from '@/data/vocabulary';
import { recoveryLimit } from '@/data/status';
import { fmt, fmtDate, num } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { HomeAirReading, ScenarioResponse } from '@/types/vera';
import type { HomeCopy } from './copy';

interface AirCycleChartProps {
  readonly copy: HomeCopy['chart'];
  readonly data: ScenarioResponse | null;
  /** Home View: everyday title, local clock times, friendly phases and no technical KPIs. */
  readonly simple?: { readonly title: string; readonly subtitle: string; readonly threshold: string; readonly unit: string };
}

export function clockTime(iso: string | undefined, lang: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleTimeString(lang === 'es' ? 'es-CO' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

const PHASE_FILL: Record<string, string> = {
  baseline: 'transparent',
  anomaly_peak: 'color-mix(in oklab, var(--warn) 11%, transparent)',
  intervention: 'color-mix(in oklab, var(--info) 9%, transparent)',
  recovery: 'color-mix(in oklab, var(--acc) 10%, transparent)',
};

interface PhaseBand {
  readonly phase: string;
  readonly x1: number;
  readonly x2: number;
}

function phaseBands(readings: readonly HomeAirReading[]): PhaseBand[] {
  const bands: { phase: string; x1: number; x2: number }[] = [];
  readings.forEach((r) => {
    const last = bands[bands.length - 1];
    if (last && last.phase === r.phase) last.x2 = r.seq;
    else bands.push({ phase: r.phase, x1: r.seq, x2: r.seq });
  });
  return bands.map((b) => ({ ...b, x1: b.x1 - 0.5, x2: b.x2 + 0.5 }));
}

interface TooltipBodyProps {
  readonly active?: boolean;
  readonly payload?: readonly { readonly payload: HomeAirReading }[];
  readonly simpleUnit?: string;
}

function TooltipBody({ active, payload, simpleUnit }: TooltipBodyProps) {
  const { lang } = useI18n();
  const reading = payload?.[0]?.payload;
  if (!active || !reading) return null;
  if (simpleUnit) {
    return (
      <div className="rounded-2xl bg-surface px-3.5 py-2.5 text-[12px] shadow-xl ring-1 ring-line">
        <div className="font-semibold text-fg">
          {clockTime(reading.timestamp, lang)} · {PHASE_FRIENDLY[reading.phase]?.[lang] ?? reading.phase}
        </div>
        <div className="mt-0.5 font-display text-lg text-fg tnum">
          {fmt(reading.raw_signal, 0)} <span className="font-body text-[11px] text-mute">{simpleUnit}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-surface px-3.5 py-2.5 text-[12px] shadow-xl ring-1 ring-line">
      <div className="font-semibold text-fg">
        #{reading.seq} · {PHASE_LABELS[reading.phase]?.[lang] ?? reading.phase}
      </div>
      <div className="mt-0.5 font-display text-lg text-fg tnum">
        {fmt(reading.raw_signal, 2)} <span className="font-body text-[11px] text-mute">adc_raw</span>
      </div>
      <div className="text-mute">{fmtDate(reading.timestamp)}</div>
    </div>
  );
}

export function AirCycleChart({ copy, data, simple }: AirCycleChartProps) {
  const { lang } = useI18n();
  const readings = (data?.scenario === 'home_air' ? data.readings : []) as readonly HomeAirReading[];
  const bands = phaseBands(readings);
  const metrics = data?.evaluation.metrics ?? {};
  const limit = recoveryLimit(data?.evaluation);
  const meta = data?.metadata ?? {};
  const calibrationOk = !meta.expired_calibration;
  const coverage = num(metrics.coverage_ratio);

  const kpis = [
    { label: copy.kpis.baseline, value: fmt(num(metrics.baseline_value), 1), tone: 'text-fg' },
    { label: copy.kpis.peak, value: fmt(num(metrics.peak_value), 1), tone: 'text-warn' },
    { label: copy.kpis.recovery, value: fmt(num(metrics.recovery_value), 1), tone: 'text-ok' },
    {
      label: copy.kpis.coverage,
      value: coverage === null ? '—' : `${fmt(coverage * 100, 1)}%`,
      sub: `${fmt(num(metrics.reading_count), 0)} / 48 ${copy.readings}`,
      tone: coverage !== null && coverage < 0.85 ? 'text-warn' : 'text-fg',
    },
    {
      label: copy.kpis.calibration,
      value: calibrationOk ? copy.valid : copy.expired,
      sub: `${copy.until} ${fmtDate(String(meta.calibration_expires_at ?? ''), false)}`,
      tone: calibrationOk ? 'text-ok' : 'text-bad',
    },
  ];

  return (
    <section className="overflow-hidden rounded-[32px] bg-surface ring-1 ring-line">
      <div className="flex flex-wrap items-end justify-between gap-4 px-6 pt-7 sm:px-9">
        <div>
          <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight">{simple?.title ?? copy.title}</h2>
          <p className="mt-1 text-[14px] text-mute">{simple?.subtitle ?? copy.subtitle}</p>
        </div>
        <ul className="flex flex-wrap gap-2 text-[12px]">
          {Object.entries(simple ? PHASE_FRIENDLY : PHASE_LABELS).map(([phase, label]) => (
            <li key={phase} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-mute ring-1 ring-line">
              <span
                className="h-2.5 w-2.5 rounded-full ring-1 ring-line-strong"
                style={{ background: phase === 'baseline' ? 'var(--surface)' : PHASE_FILL[phase] }}
              />
              {label[lang]}
            </li>
          ))}
        </ul>
      </div>

      {!simple && (
        <div className="mt-6 grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
          {kpis.map((k) => (
            <div key={k.label} className="bg-surface px-6 py-4 sm:px-7">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">{k.label}</div>
              <div className={cn('mt-1 font-display text-[26px] font-medium leading-none tracking-tight tnum', k.tone)}>{k.value}</div>
              {k.sub && <div className="mt-1.5 text-[11.5px] text-mute">{k.sub}</div>}
            </div>
          ))}
        </div>
      )}

      <div className={cn('px-2 pb-4 pt-6 sm:px-5', simple ? 'h-[300px]' : 'h-[340px]')}>
        {readings.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={readings as HomeAirReading[]} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="homeAirFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--acc)" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="var(--acc)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              {bands.map((b) => (
                <ReferenceArea key={`${b.phase}-${b.x1}`} x1={b.x1} x2={b.x2} fill={PHASE_FILL[b.phase] ?? 'transparent'} strokeOpacity={0} ifOverflow="extendDomain" />
              ))}
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="2 6" />
              <XAxis
                dataKey="seq"
                type="number"
                domain={[0.5, 48.5]}
                ticks={[1, 8, 16, 24, 32, 40, 48]}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--mute)', fontSize: 11 }}
                tickFormatter={simple ? (seq: number) => clockTime(readings.find((r) => r.seq === seq)?.timestamp, lang) : undefined}
              />
              <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: 'var(--mute)', fontSize: 11 }} domain={['dataMin - 40', 'dataMax + 40']} tickFormatter={(v: number) => fmt(v, 0)} />
              {limit !== null && (
                <ReferenceLine
                  y={limit}
                  stroke="var(--ok)"
                  strokeDasharray="5 5"
                  label={{ value: simple ? simple.threshold : `${copy.threshold} · ${limit}`, position: 'insideTopRight', fill: 'var(--ok)', fontSize: 11 }}
                />
              )}
              <Tooltip content={<TooltipBody simpleUnit={simple?.unit} />} cursor={{ stroke: 'var(--line-strong)' }} />
              <Area
                type="monotone"
                dataKey="raw_signal"
                stroke="var(--acc)"
                strokeWidth={2.5}
                fill="url(#homeAirFill)"
                dot={false}
                activeDot={{ r: 5, fill: 'var(--acc)', stroke: 'var(--surface)', strokeWidth: 2 }}
                isAnimationActive
                animationDuration={900}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-mute">···</div>
        )}
      </div>
    </section>
  );
}
