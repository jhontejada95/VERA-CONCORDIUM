import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { HOME_AIR_PHASE_LABELS } from '@/data/mockData';
import type { BusinessZone, HomeAirReading, ScenarioResponse, TelemetryRecentResponse } from '@/types/vera';

export interface TelemetryChartProps {
  readonly data: ScenarioResponse | null;
  readonly telemetry: TelemetryRecentResponse | null;
  readonly loading: boolean;
}

export function TelemetryChart({ data, telemetry, loading }: TelemetryChartProps) {
  if (loading && !data) {
    return (
      <Card>
        <CardContent className="flex h-80 items-center justify-center text-sm text-muted-foreground">
          Cargando serie de telemetría verificable...
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const isHomeAir = data.scenario === 'home_air';
  const statusVariant = data.evaluation.payout_eligible ? 'success' : 'destructive';

  if (isHomeAir) {
    const readings = (data.readings as readonly HomeAirReading[]).map((r) => ({
      seq: `#${r.seq}`,
      raw_signal: r.raw_signal,
      phaseLabel: HOME_AIR_PHASE_LABELS[r.phase] ?? r.phase,
    }));

    return (
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Vera Home Air — Serie Temporal MQ-135 (Señal Cruda ADC)</CardTitle>
            <CardDescription>
              Línea base, pico de anomalía, intervención y recuperación ({readings.length} lecturas)
            </CardDescription>
          </div>
          <Badge variant={statusVariant}>{data.evaluation.status}</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={readings} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="veraSignalFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="seq" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--card)',
                    borderColor: 'var(--border)',
                    borderRadius: '0.5rem',
                    color: 'var(--foreground)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="raw_signal"
                  name="Señal MQ-135 (ADC)"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fill="url(#veraSignalFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {telemetry && telemetry.count > 0 && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-foreground">
                <span>Últimas lecturas físicas recibidas por hardware (`POST /api/telemetry`)</span>
                <Badge variant="info">{telemetry.count} registros</Badge>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                {telemetry.records.slice(0, 5).map((rec) => (
                  <span key={rec.id} className="rounded border border-border bg-card px-2 py-1">
                    {rec.device_id}: <strong className="text-foreground">{rec.raw_signal}</strong> ({rec.sensor_model})
                  </span>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  const zones: readonly BusinessZone[] = data.zones;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Vera Business — Emisiones Scope 2 por Zona (Sintético Declarado)</CardTitle>
          <CardDescription>
            Comparación de línea base vs periodo actual en {zones.length} zonas operativas
          </CardDescription>
        </div>
        <Badge variant={statusVariant}>{data.evaluation.status}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={[...zones]} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="zone_name" stroke="var(--muted-foreground)" fontSize={12} />
              <YAxis stroke="var(--muted-foreground)" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  borderColor: 'var(--border)',
                  borderRadius: '0.5rem',
                  color: 'var(--foreground)',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="baseline_scope2_kg"
                name="Línea base (kg CO2e)"
                fill="var(--chart-2)"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="scope2_emissions_kg"
                name="Actual (kg CO2e)"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-secondary/60 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-semibold">Zona</th>
                <th className="px-3 py-2 font-semibold">kWh</th>
                <th className="px-3 py-2 font-semibold">Scope 2 (kg)</th>
                <th className="px-3 py-2 font-semibold">Unidades</th>
                <th className="px-3 py-2 font-semibold">Intensidad</th>
                <th className="px-3 py-2 font-semibold">Reducción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {zones.map((z) => (
                <tr key={z.zone_name} className="hover:bg-secondary/30">
                  <td className="px-3 py-2 font-medium text-foreground">{z.zone_name}</td>
                  <td className="px-3 py-2 text-muted-foreground">{z.kwh.toLocaleString('es-CO')}</td>
                  <td className="px-3 py-2 text-muted-foreground">{z.scope2_emissions_kg.toFixed(1)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{z.units_produced.toLocaleString('es-CO')}</td>
                  <td className="px-3 py-2 text-info">{z.intensity_kg_per_unit.toFixed(4)}</td>
                  <td className="px-3 py-2">
                    <Badge variant={z.reduction_pct >= 5 ? 'success' : 'destructive'}>
                      {z.reduction_pct.toFixed(2)}%
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
