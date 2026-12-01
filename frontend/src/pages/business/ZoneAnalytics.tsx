import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { mitigationLabel, zoneLabel } from '@/data/vocabulary';
import { fmt } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { BusinessZone, ScenarioResponse } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface ZoneAnalyticsProps {
  readonly copy: BusinessCopy['zones'];
  readonly data: ScenarioResponse | null;
  /** Executive View: plain area table with one recommended action each. */
  readonly executive?: Pick<BusinessCopy['exec'], 'zonesTitle' | 'zonesSub' | 'cols'>;
}

const EXPECTED_ZONES = ['Oficinas', 'Producción', 'Bodega', 'Logística'];

interface ChartTooltipProps {
  readonly active?: boolean;
  readonly label?: string | number;
  readonly payload?: readonly { readonly name?: string; readonly value?: number | string; readonly color?: string }[];
}

function ChartTooltip({ active, label, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="border border-line-strong bg-surface px-3 py-2 text-[11.5px] shadow-xl">
      <div className="mb-1 font-medium text-fg">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-4 font-mono tnum">
          <span className="flex items-center gap-1.5 text-mute">
            <span className="h-2 w-2" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="text-fg">{typeof p.value === 'number' ? fmt(p.value, 1) : p.value}</span>
        </div>
      ))}
    </div>
  );
}

interface ZoneChartProps {
  readonly title: string;
  readonly rows: readonly { zone: string; current: number; baseline: number }[];
  readonly currentLabel: string;
  readonly baselineLabel: string;
}

function ZoneChart({ title, rows, currentLabel, baselineLabel }: ZoneChartProps) {
  return (
    <div className="border-b border-r border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-medium text-fg">{title}</span>
        <span className="flex items-center gap-3 font-mono text-[10.5px] text-mute">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-line-strong" /> {baselineLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-acc" /> {currentLabel}
          </span>
        </span>
      </div>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows as { zone: string; current: number; baseline: number }[]} margin={{ top: 6, right: 6, left: -6, bottom: 0 }} barGap={3} barCategoryGap="26%">
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="zone" tickLine={false} axisLine={{ stroke: 'var(--line-strong)' }} tick={{ fill: 'var(--mute)', fontSize: 11 }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--mute)', fontSize: 10.5, fontFamily: 'var(--font-mono)' }} width={48} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'color-mix(in oklab, var(--fg) 5%, transparent)' }} />
            <Bar dataKey="baseline" name={baselineLabel} fill="var(--line-strong)" radius={0} isAnimationActive animationDuration={700} />
            <Bar dataKey="current" name={currentLabel} fill="var(--acc)" radius={0} isAnimationActive animationDuration={700} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function ZoneAnalytics({ copy, data, executive }: ZoneAnalyticsProps) {
  const { lang } = useI18n();
  const zones: readonly BusinessZone[] = data?.zones ?? [];
  const present = new Set(zones.map((z) => z.zone_name));
  const missing = zones.length ? EXPECTED_ZONES.filter((z) => !present.has(z)) : [];

  const energy = zones.map((z) => ({ zone: zoneLabel(z.zone_name, lang), current: z.kwh, baseline: z.baseline_kwh }));
  const scope = zones.map((z) => ({ zone: zoneLabel(z.zone_name, lang), current: z.scope2_emissions_kg, baseline: z.baseline_scope2_kg }));

  return (
    <section>
      <div className="mb-3">
        <h2 className="text-[18px] font-semibold tracking-tight">{executive?.zonesTitle ?? copy.title}</h2>
        {executive && <p className="mt-0.5 text-[13px] text-mute">{executive.zonesSub}</p>}
      </div>
      <div className="grid border-l border-t border-line lg:grid-cols-2">
        <ZoneChart title={copy.energyChart} rows={energy} currentLabel={copy.current} baselineLabel={copy.baseline} />
        <ZoneChart title={copy.scopeChart} rows={scope} currentLabel={copy.current} baselineLabel={copy.baseline} />
      </div>

      {executive ? (
        <div className="mt-5 border border-line bg-surface">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13.5px] tnum">
              <thead className="border-b border-line bg-bg-2 text-[11.5px] text-mute">
                <tr>
                  <th className="px-5 py-3 font-medium">{executive.cols.area}</th>
                  <th className="px-3 py-3 text-right font-medium">{executive.cols.kwh}</th>
                  <th className="px-3 py-3 text-right font-medium">{executive.cols.vs}</th>
                  <th className="px-3 py-3 text-right font-medium">{executive.cols.scope2}</th>
                  <th className="px-5 py-3 font-medium">{executive.cols.action}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {zones.map((z) => (
                  <tr key={z.zone_name} className="transition-colors hover:bg-bg-2">
                    <td className="px-5 py-4 font-semibold text-fg">{zoneLabel(z.zone_name, lang)}</td>
                    <td className="px-3 py-4 text-right text-fg">{fmt(z.kwh, 0)}</td>
                    <td className="px-3 py-4 text-right">
                      <span
                        className={cn(
                          'inline-flex min-w-[4.5rem] justify-end font-semibold',
                          z.reduction_pct >= 0 ? 'text-ok' : 'text-bad'
                        )}
                      >
                        {z.reduction_pct >= 0 ? '−' : '+'}
                        {fmt(Math.abs(z.reduction_pct), 1)}%
                      </span>
                    </td>
                    <td className="px-3 py-4 text-right text-fg">{fmt(z.scope2_emissions_kg, 1)}</td>
                    <td className="px-5 py-4 text-mute">{mitigationLabel(z.mitigation_action, lang)}</td>
                  </tr>
                ))}
                {missing.map((name) => (
                  <tr key={name} className="bg-[color-mix(in_oklab,var(--warn)_6%,transparent)]">
                    <td className="px-5 py-4 font-semibold text-warn">{zoneLabel(name, lang)}</td>
                    <td colSpan={4} className="px-3 py-4 text-warn">
                      {copy.missing}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="mt-5 border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="text-[13px] font-medium">{copy.table}</span>
          <span className="font-mono text-[10.5px] text-faint">zones[] · {zones.length}/4</span>
        </div>
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-[12.5px] tnum">
            <thead className="bg-bg-2 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
              <tr>
                <th className="px-5 py-2.5 font-normal">{copy.cols.zone}</th>
                <th className="px-3 py-2.5 text-right font-normal">{copy.cols.kwh}</th>
                <th className="px-3 py-2.5 text-right font-normal">{copy.cols.baseKwh}</th>
                <th className="px-3 py-2.5 text-right font-normal">{copy.cols.scope2}</th>
                <th className="px-3 py-2.5 text-right font-normal">{copy.cols.units}</th>
                <th className="px-3 py-2.5 text-right font-normal">{copy.cols.intensity}</th>
                <th className="px-3 py-2.5 text-right font-normal">{copy.cols.reduction}</th>
                <th className="px-3 py-2.5 font-normal">{copy.cols.source}</th>
                <th className="px-3 py-2.5 font-normal">{copy.cols.action}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {zones.map((z) => (
                <tr key={z.zone_name} className="transition-colors hover:bg-bg-2">
                  <td className="px-5 py-3 font-medium text-fg">{zoneLabel(z.zone_name, lang)}</td>
                  <td className="px-3 py-3 text-right font-mono text-fg">{fmt(z.kwh, 0)}</td>
                  <td className="px-3 py-3 text-right font-mono text-mute">{fmt(z.baseline_kwh, 0)}</td>
                  <td className="px-3 py-3 text-right font-mono text-fg">{fmt(z.scope2_emissions_kg, 2)}</td>
                  <td className="px-3 py-3 text-right font-mono text-mute">{fmt(z.units_produced, 0)}</td>
                  <td className="px-3 py-3 text-right font-mono text-fg">{fmt(z.intensity_kg_per_unit, 4)}</td>
                  <td className={cn('px-3 py-3 text-right font-mono font-medium', z.reduction_pct >= 0 ? 'text-ok' : 'text-bad')}>
                    {z.reduction_pct >= 0 ? '−' : '+'}
                    {fmt(Math.abs(z.reduction_pct), 1)}
                  </td>
                  <td className="px-3 py-3">
                    <span className="border border-warn/40 px-1.5 py-0.5 font-mono text-[10px] text-warn">{z.is_synthetic ? 'synthetic' : 'physical'}</span>
                  </td>
                  <td className="max-w-[22rem] px-3 py-3 text-mute">{mitigationLabel(z.mitigation_action, lang)}</td>
                </tr>
              ))}
              {missing.map((name) => (
                <tr key={name} className="bg-[color-mix(in_oklab,var(--warn)_6%,transparent)]">
                  <td className="px-5 py-3 font-medium text-warn">{zoneLabel(name, lang)}</td>
                  <td colSpan={8} className="px-3 py-3 font-mono text-[11.5px] text-warn">
                    {copy.missing}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </section>
  );
}
