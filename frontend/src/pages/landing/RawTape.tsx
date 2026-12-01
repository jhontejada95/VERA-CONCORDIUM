import type { HomeAirReading, ScenarioResponse } from '@/types/vera';

interface RawTapeProps {
  readonly sample: ScenarioResponse | null;
  readonly label: string;
}

/** Ticker of the real 48 raw ADC readings: the material every proof starts from. */
export function RawTape({ sample, label }: RawTapeProps) {
  const readings = (sample?.readings ?? []) as readonly HomeAirReading[];
  const items = readings.length
    ? readings.map((r) => ({ seq: r.seq, v: r.raw_signal, phase: r.phase }))
    : Array.from({ length: 24 }, (_, i) => ({ seq: i + 1, v: 0, phase: 'baseline' }));
  const row = (
    <div className="flex shrink-0 items-center gap-8 pr-8">
      <span className="text-warn">{label}</span>
      {items.map((it) => (
        <span key={it.seq} className="flex items-center gap-2">
          <span className="text-faint">#{String(it.seq).padStart(2, '0')}</span>
          <span className={it.phase === 'anomaly_peak' ? 'text-warn' : it.phase === 'recovery' ? 'text-acc' : 'text-mute'}>
            {it.v ? it.v.toFixed(2) : '···'}
          </span>
        </span>
      ))}
    </div>
  );
  return (
    <div className="relative overflow-hidden border-y border-line bg-bg-2 py-3 font-mono text-[11.5px] tnum" aria-hidden>
      <div className="animate-marquee flex w-max">
        {row}
        {row}
      </div>
    </div>
  );
}
