import { Cpu, MapPin, Radio } from 'lucide-react';
import { buildApiUrl } from '@/lib/env';
import { fmt, fmtDate } from '@/lib/format';
import type { ScenarioResponse, TelemetryRecentResponse } from '@/types/vera';
import type { HomeCopy } from './copy';

interface DevicePanelProps {
  readonly copy: HomeCopy['device'];
  readonly data: ScenarioResponse | null;
  readonly telemetry: TelemetryRecentResponse | null;
  readonly telemetryError: string | null;
}

export function DevicePanel({ copy, data, telemetry, telemetryError }: DevicePanelProps) {
  const source = data?.lineage.find((n) => n.level === 1)?.payload ?? {};
  const meta = data?.metadata ?? {};
  const rows: [string, string][] = [
    [copy.device, String(source.device_id ?? meta.device_id ?? '—')],
    [copy.model, String(source.sensor_model ?? meta.sensor_model ?? 'MQ-135')],
    [copy.firmware, String(source.firmware_or_generator ?? '—')],
    [copy.location, String(source.location_label ?? '—')],
    [copy.calibrated, fmtDate(String(meta.calibrated_at ?? ''), false)],
  ];
  const records = telemetry?.records ?? [];

  return (
    <section className="flex flex-col overflow-hidden rounded-[32px] bg-surface ring-1 ring-line">
      <div className="relative aspect-[16/11] overflow-hidden">
        <img
          src={buildApiUrl('/img/sensor.jpg')}
          alt="VERA Home sensor: ESP8266, MQ-135 and GPS on a breadboard by a window"
          loading="lazy"
          className="h-full w-full object-cover object-[50%_42%]"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-5 pt-12">
          <div className="flex items-center gap-2 text-white">
            <Radio className="h-4 w-4" />
            <span className="font-display text-2xl font-medium">{copy.title}</span>
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-6 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">{k}</dt>
            <dd className="mt-0.5 truncate font-medium text-fg" title={v}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <div className="border-t border-line px-6 py-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-fg">
            <Cpu className="h-4 w-4 text-acc" /> {copy.recent}
          </span>
          <span className="font-mono text-[11px] text-mute">GET /api/telemetry/recent</span>
        </div>
        {records.length === 0 ? (
          <p className="rounded-2xl bg-surface-2 px-4 py-4 text-[13px] leading-relaxed text-mute">{telemetryError ?? copy.empty}</p>
        ) : (
          <div className="scrollbar-thin max-h-64 overflow-auto rounded-2xl ring-1 ring-line">
            <table className="w-full text-left text-[12.5px] tnum">
              <thead className="sticky top-0 bg-surface-2 text-[10.5px] uppercase tracking-[0.1em] text-mute">
                <tr>
                  <th className="px-3 py-2 font-semibold">{copy.seq}</th>
                  <th className="px-3 py-2 font-semibold">{copy.raw}</th>
                  <th className="px-3 py-2 font-semibold">{copy.gps}</th>
                  <th className="px-3 py-2 font-semibold">{copy.time}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono text-mute">{r.sequence}</td>
                    <td className="px-3 py-2 font-semibold text-fg">{fmt(r.raw_signal, 1)}</td>
                    <td className="px-3 py-2 text-mute">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {fmt(r.lat, 4)}, {fmt(r.lon, 4)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-mute">{fmtDate(r.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
