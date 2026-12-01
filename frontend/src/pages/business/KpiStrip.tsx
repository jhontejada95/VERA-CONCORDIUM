import { fmt, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ScenarioResponse } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface KpiStripProps {
  readonly copy: BusinessCopy['kpis'];
  readonly data: ScenarioResponse | null;
  /** Executive View: business KPIs only (no rule counter). */
  readonly executive?: boolean;
}

function expectedOf(data: ScenarioResponse | null, check: string): number | null {
  const c = data?.evaluation.checks.find((x) => x.name === check);
  return num(c?.expected);
}

interface Cell {
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly note: string;
  readonly ratio: number | null;
  readonly good: boolean | null;
}

export function KpiStrip({ copy, data, executive = false }: KpiStripProps) {
  const m = data?.evaluation.metrics ?? {};
  const zones = data?.zones ?? [];
  const sum = (pick: (z: (typeof zones)[number]) => number) => (zones.length ? zones.reduce((acc, z) => acc + pick(z), 0) : null);
  // When the engine stops early (incomplete / tampered) the metrics are empty: fall back to the raw declared zones.
  const evaluated = num(m.total_kwh) !== null;
  const totalKwh = num(m.total_kwh) ?? sum((z) => z.kwh);
  const baselineKwh = sum((z) => z.baseline_kwh);
  const scope2 = num(m.scope2_total_kg_co2e) ?? sum((z) => z.scope2_emissions_kg);
  const baselineScope2 = num(m.baseline_value) ?? sum((z) => z.baseline_scope2_kg);
  const units = sum((z) => z.units_produced);
  const intensity = num(m.intensity_kg_per_unit) ?? (scope2 !== null && units ? scope2 / units : null);
  const intensityLimit = expectedOf(data, 'business_carbon_intensity_threshold');
  const reduction =
    num(m.improvement_pct) ?? (scope2 !== null && baselineScope2 ? ((baselineScope2 - scope2) / baselineScope2) * 100 : null);
  const declaredNote = evaluated || !zones.length ? '' : ` · ${copy.declared}`;
  const minReduction = expectedOf(data, 'business_scope2_reduction_threshold');
  const checks = data?.evaluation.checks ?? [];
  const passed = checks.filter((c) => c.passed).length;

  const allCells: Cell[] = [
    {
      label: copy.energy,
      value: fmt(totalKwh, 0),
      unit: 'kWh',
      note: `${copy.baseline} ${fmt(baselineKwh, 0)} kWh${declaredNote}`,
      ratio: totalKwh !== null && baselineKwh ? totalKwh / baselineKwh : null,
      good: totalKwh !== null && baselineKwh !== null ? totalKwh <= baselineKwh : null,
    },
    {
      label: copy.scope2,
      value: fmt(scope2, 1),
      unit: 'kg CO₂e',
      note: `${copy.baseline} ${fmt(baselineScope2, 1)} · ${copy.estimated}${declaredNote}`,
      ratio: scope2 !== null && baselineScope2 ? scope2 / baselineScope2 : null,
      good: scope2 !== null && baselineScope2 !== null ? scope2 <= baselineScope2 : null,
    },
    {
      label: copy.intensity,
      value: fmt(intensity, 4),
      unit: copy.perUnit,
      note: `${copy.limit} ≤ ${fmt(intensityLimit, 2)}${declaredNote}`,
      ratio: intensity !== null && intensityLimit ? intensity / intensityLimit : null,
      good: intensity !== null && intensityLimit !== null ? intensity <= intensityLimit : null,
    },
    {
      label: copy.reduction,
      value: reduction === null ? '—' : `${reduction >= 0 ? '−' : '+'}${fmt(Math.abs(reduction), 1)}`,
      unit: '%',
      note: `${copy.min} ${minReduction === null ? '—' : `${fmt(minReduction, 1)}%`}${declaredNote}`,
      ratio: reduction !== null && minReduction ? Math.max(0, reduction) / (minReduction * 3) : null,
      good: reduction !== null && minReduction !== null ? reduction >= minReduction : null,
    },
    {
      label: copy.rules,
      value: checks.length ? `${passed}/${checks.length}` : '—',
      unit: '',
      note: 'PolicyEngine · vera-policy-v1',
      ratio: checks.length ? passed / checks.length : null,
      good: checks.length ? passed === checks.length : null,
    },
  ];

  const cells = executive ? allCells.slice(0, 4) : allCells;

  return (
    <section className={cn('grid grid-cols-2 border-l border-t border-line', executive ? 'lg:grid-cols-4' : 'md:grid-cols-3 xl:grid-cols-5')}>
      {cells.map((c) => (
        <div key={c.label} className="border-b border-r border-line bg-surface px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] text-mute">{c.label}</span>
            {c.good !== null && <span className={cn('h-1.5 w-1.5', c.good ? 'bg-ok' : 'bg-bad')} />}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={cn('font-medium leading-none tracking-tight tnum', executive ? 'text-[26px] sm:text-[34px]' : 'text-[28px]')}>{c.value}</span>
            <span className="text-[12px] text-mute">{c.unit}</span>
          </div>
          <div className="mt-3 h-1 bg-line">
            <div
              className={cn('h-full transition-[width] duration-700', c.good === false ? 'bg-bad' : 'bg-acc')}
              style={{ width: `${Math.min(100, Math.max(0, (c.ratio ?? 0) * 100))}%` }}
            />
          </div>
          <div className="mt-2 truncate font-mono text-[10.5px] text-faint" title={c.note}>
            {c.note}
          </div>
        </div>
      ))}
    </section>
  );
}
