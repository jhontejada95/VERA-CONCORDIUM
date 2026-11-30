import { Activity, AlertTriangle, Factory, Gauge, Info, TrendingDown } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { BRAND_TEXT } from '@/data/mockData';
import type { ScenarioResponse } from '@/types/vera';

export interface KpiGridProps {
  readonly data: ScenarioResponse | null;
}

function asNumber(value: unknown, fallback: number = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function KpiGrid({ data }: KpiGridProps) {
  if (!data) return null;

  const isHomeAir = data.scenario === 'home_air';
  const evalMetrics = data.evaluation.metrics;
  const meta = data.metadata;

  const cards = isHomeAir
    ? [
        {
          label: 'Lecturas en Lote',
          value: `${data.readings.length}`,
          helper: 'Señal cruda ADC (MQ-135)',
          icon: Activity,
          tone: 'text-info',
        },
        {
          label: 'Línea Base / Pico',
          value: `${asNumber(evalMetrics.baseline_avg, asNumber(meta.baseline_raw, 325)).toFixed(0)} / ${asNumber(evalMetrics.peak_value, 650).toFixed(0)}`,
          helper: 'Valores crudos observados',
          icon: Gauge,
          tone: 'text-warning',
        },
        {
          label: 'Recuperación Media',
          value: `${asNumber(evalMetrics.recovery_avg, 335).toFixed(1)}`,
          helper: `Mejora: ${asNumber(evalMetrics.improvement_pct, 0).toFixed(1)}%`,
          icon: TrendingDown,
          tone: 'text-primary',
        },
        {
          label: 'Estado Calibración',
          value: meta.expired_calibration ? 'EXPIRADA' : 'VIGENTE',
          helper: String(meta.device_id ?? 'esp32-mq135'),
          icon: AlertTriangle,
          tone: meta.expired_calibration ? 'text-destructive' : 'text-success',
        },
      ]
    : [
        {
          label: 'Zonas Declaradas',
          value: `${data.zones.length}`,
          helper: 'Datos sintéticos declarados',
          icon: Factory,
          tone: 'text-info',
        },
        {
          label: 'Consumo Total',
          value: `${asNumber(evalMetrics.total_kwh, asNumber(meta.total_kwh)).toLocaleString('es-CO')} kWh`,
          helper: `${asNumber(evalMetrics.total_units, asNumber(meta.total_units)).toLocaleString('es-CO')} unidades`,
          icon: Activity,
          tone: 'text-primary',
        },
        {
          label: 'Emisiones Scope 2',
          value: `${asNumber(evalMetrics.scope2_total_kg_co2e, asNumber(meta.scope2_total_kg_co2e)).toFixed(1)} kg CO2e`,
          helper: `Intensidad: ${asNumber(evalMetrics.intensity_kg_per_unit, asNumber(meta.intensity_kg_per_unit)).toFixed(4)} kg/u`,
          icon: Gauge,
          tone: 'text-warning',
        },
        {
          label: 'Reducción vs Línea Base',
          value: `${asNumber(evalMetrics.overall_reduction_pct, asNumber(meta.reduction_pct)).toFixed(2)}%`,
          helper: String(meta.org_name ?? 'Vera Business'),
          icon: TrendingDown,
          tone:
            asNumber(evalMetrics.overall_reduction_pct, asNumber(meta.reduction_pct)) >= 5
              ? 'text-success'
              : 'text-destructive',
        },
      ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
                  <Icon className={`h-4 w-4 ${item.tone}`} />
                </div>
                <div className="mt-2 text-xl font-bold text-foreground">{item.value}</div>
                <p className="mt-1 text-xs text-muted-foreground">{item.helper}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-info/30 bg-info/10 px-4 py-3 text-xs text-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span>Alcance Honesto del MVP</span>
            <Badge variant={data.report.is_synthetic ? 'warning' : 'info'}>
              Origen: {data.source_classification}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            {data.report.honest_scope_notice_es || BRAND_TEXT.honestScopeFallback}
          </p>
        </div>
      </div>
    </div>
  );
}
