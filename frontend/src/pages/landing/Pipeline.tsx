import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { mitigationLabel } from '@/data/vocabulary';
import { contractLabel, fmt, shortHash } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, HomeAirReading, ScenarioResponse } from '@/types/vera';
import type { LandingCopy } from './copy';

interface PipelineProps {
  readonly copy: LandingCopy['pipeline'];
  readonly sample: ScenarioResponse | null;
  readonly status: AgentStatusResponse | null;
}

type Tone = 'cmd' | 'out' | 'ok' | 'bad' | 'dim' | 'hash' | 'warn';
interface TraceLine {
  readonly tone: Tone;
  readonly text: string;
}

/** Reference values captured from the agent; only shown when the backend is unreachable. */
const REFERENCE = {
  evidenceRoot: 'c5bd6faa5c931de7d80154cee733c4a414101d2269192e82edf71c25fea55615',
  policyHash: '1df4b9e42050d656fcc1ce83e60eea2051ef079bc93748611c0f4303bd170517',
  idempotencyKey: 'home_air-valid-c5bd6faa5c93',
};

function buildTrace(step: number, sample: ScenarioResponse | null, status: AgentStatusResponse | null): TraceLine[] {
  const ev = sample?.evaluation;
  const root = ev?.evidence_root ?? REFERENCE.evidenceRoot;
  const policy = ev?.policy_hash ?? status?.policy_hashes.home_air ?? REFERENCE.policyHash;
  const key = sample?.idempotency_key ?? REFERENCE.idempotencyKey;
  const reading = (sample?.readings[0] as HomeAirReading | undefined) ?? {
    seq: 1,
    timestamp: '2026-11-24T12:30:00+00:00',
    raw_signal: 325,
    phase: 'baseline',
    unit: 'adc_raw',
    is_certified_co2: false,
  };
  const reg = contractLabel(status?.contracts.evidence_registry);
  const pool = contractLabel(status?.contracts.reward_pool);
  const metrics = (ev?.metrics ?? {}) as Record<string, unknown>;

  switch (step) {
    case 0:
      return [
        { tone: 'cmd', text: 'POST /api/telemetry  Authorization: Bearer ••••••••' },
        { tone: 'dim', text: `device  ${String(sample?.metadata.device_id ?? 'esp32-mq135-demo-01')}` },
        { tone: 'out', text: `{ "seq": ${reading.seq}, "raw_signal": ${fmt(reading.raw_signal)},` },
        { tone: 'out', text: `  "unit": "${reading.unit ?? 'adc_raw'}", "phase": "${reading.phase}",` },
        { tone: 'warn', text: `  "is_certified_co2": ${String(reading.is_certified_co2 ?? false)} }` },
        { tone: 'ok', text: `source_classification → ${sample?.source_classification ?? 'physical'}` },
      ];
    case 1:
      return [
        { tone: 'cmd', text: 'canonical_json(batch, sort_keys=True, separators=(",",":"))' },
        { tone: 'dim', text: `${String(metrics.reading_count ?? 48)} readings → leaves → merkle tree` },
        { tone: 'hash', text: `evidence_root  ${root}` },
        { tone: 'cmd', text: 'concordium-bridge/canonical.ts  verify(test_vectors)' },
        { tone: 'ok', text: 'python ⇄ typescript  bit-for-bit parity ✓' },
      ];
    case 2:
      return [
        { tone: 'cmd', text: `evidence_registry${reg}.register(` },
        { tone: 'hash', text: `  root = ${shortHash(root, 16, 10)},` },
        { tone: 'out', text: `  calibration_expires_at = ${String(sample?.metadata.calibration_expires_at ?? '2026-12-23T12:00:00Z')},` },
        { tone: 'out', text: `  idempotency_key = "${key}" )` },
        { tone: 'ok', text: 'committed · revocable · replay-guarded' },
      ];
    case 3: {
      const checks = ev?.checks ?? [];
      const lines: TraceLine[] = [{ tone: 'cmd', text: `PolicyEngine.evaluate()  policy_hash=${shortHash(policy, 10, 6)}` }];
      (checks.length ? checks : []).slice(0, 6).forEach((c) => {
        lines.push({ tone: c.passed ? 'ok' : 'bad', text: `${c.passed ? '✓' : '✗'} ${c.name}` });
      });
      if (!checks.length) lines.push({ tone: 'dim', text: '✓ graph_hash_integrity  ✓ evidence_root_match  ✓ coverage …' });
      lines.push({ tone: ev?.status === 'ELIGIBLE' || !ev ? 'ok' : 'bad', text: `verdict → ${ev?.status ?? 'ELIGIBLE'}` });
      return lines;
    }
    case 4: {
      const rawAction = sample?.report.mitigation_actions[0];
      const action = rawAction
        ? mitigationLabel(rawAction, 'en')
        : 'Maintain the preventive ventilation routine after anomaly peak…';
      return [
        { tone: 'cmd', text: 'VeraAgent.generate_voluntary_report(result, graph)' },
        { tone: 'dim', text: `report_id ${sample?.report.report_id ?? 'VERA-RPT-home-air-valid'}` },
        { tone: 'out', text: `baseline ${fmt(metrics.baseline_value ?? 326.21)} → peak ${fmt(metrics.peak_value ?? 647.08)} → recovery ${fmt(metrics.recovery_value ?? 335.53)} adc` },
        { tone: 'out', text: `mitigation: ${action.length > 88 ? `${action.slice(0, 86)}…` : action}` },
        { tone: 'warn', text: 'authority: explain · recommend · never pay' },
      ];
    }
    default:
      return [
        { tone: 'cmd', text: `reward_pool${pool}.settle(evidence_id="${key}")` },
        { tone: 'dim', text: `  ↳ cross-check evidence_registry${reg}  ✓` },
        { tone: 'ok', text: '  ↳ transfer 1.000000 CCD → household account' },
        { tone: 'cmd', text: `reward_pool${pool}.settle(evidence_id="${key}")` },
        { tone: 'bad', text: '  ↳ BLOCKED · replay detected (already settled)' },
      ];
  }
}

const TONE_CLASS: Record<Tone, string> = {
  cmd: 'text-fg',
  out: 'text-mute',
  ok: 'text-acc',
  bad: 'text-bad',
  dim: 'text-faint',
  hash: 'text-info break-all',
  warn: 'text-warn',
};

export function Pipeline({ copy, sample, status }: PipelineProps) {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.step);
            if (!Number.isNaN(idx)) setActive(idx);
          }
        });
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    stepRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const trace = buildTrace(active, sample, status);
  const live = Boolean(sample);

  return (
    <section id="pipeline" className="relative border-t border-line bg-bg">
      <div className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-acc">{copy.kicker}</div>
            <h2 className="mt-5 max-w-[14ch] font-display text-[clamp(2.2rem,4.6vw,4rem)] font-medium leading-[0.95] tracking-[-0.035em] text-balance">
              {copy.title}
            </h2>
          </div>
          <p className="max-w-xl self-end text-[17px] leading-relaxed text-mute lg:col-span-6 lg:col-start-7">{copy.lede}</p>
        </div>

        <div className="mt-16 grid gap-10 lg:mt-24 lg:grid-cols-12">
          <ol className="min-w-0 lg:col-span-6">
            {copy.steps.map((step, i) => (
              <li
                key={step.title}
                ref={(el) => {
                  stepRefs.current[i] = el;
                }}
                data-step={i}
                className="group relative border-t border-line py-8 lg:min-h-[52vh] lg:py-12"
              >
                <button
                  type="button"
                  onClick={() => stepRefs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  className="grid w-full grid-cols-[3.5rem_1fr] gap-4 text-left sm:grid-cols-[5rem_1fr]"
                >
                  <span
                    className={cn(
                      'font-display text-4xl font-light leading-none tracking-tight transition-colors duration-500 tnum sm:text-5xl',
                      active === i ? 'text-acc' : 'text-faint'
                    )}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span>
                    <span
                      className={cn(
                        'block font-display text-2xl font-medium tracking-tight transition-colors duration-500 sm:text-[28px]',
                        active === i ? 'text-fg' : 'text-mute'
                      )}
                    >
                      {step.title}
                    </span>
                    <span className="mt-3 block max-w-md text-[15px] leading-relaxed text-mute">{step.body}</span>
                  </span>
                </button>
                <span
                  className={cn(
                    'absolute -top-px left-0 h-px bg-acc transition-all duration-700',
                    active === i ? 'w-full' : 'w-0'
                  )}
                />
                {/* mobile inline trace */}
                <div className="mt-6 border border-line bg-bg-2 p-4 lg:hidden">
                  <TraceBlock lines={buildTrace(i, sample, status)} />
                </div>
              </li>
            ))}
          </ol>

          <div className="hidden lg:col-span-6 lg:block">
            <div className="sticky top-28">
              <div className="border border-line-strong bg-bg-2/90 shadow-[0_40px_120px_-40px_rgba(16,185,129,0.25)] backdrop-blur">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-mute">
                    <span className="flex gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-line-strong" />
                      <span className="h-2 w-2 rounded-full bg-line-strong" />
                      <span className="h-2 w-2 rounded-full bg-line-strong" />
                    </span>
                    <span className="ml-2">vera-agent · trace</span>
                  </div>
                  <span className={cn('font-mono text-[10px] uppercase tracking-[0.16em]', live ? 'text-acc' : 'text-warn')}>
                    {live ? copy.live : copy.reference}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-px border-b border-line bg-line">
                  {copy.steps.map((s, i) => (
                    <div key={s.title} className="bg-bg-2 px-2 py-2">
                      <div className={cn('h-0.5 transition-colors duration-500', i <= active ? 'bg-acc' : 'bg-line-strong')} />
                      <div className={cn('mt-2 font-mono text-[10px] tnum', i === active ? 'text-fg' : 'text-faint')}>
                        {String(i + 1).padStart(2, '0')}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="relative min-h-[340px] p-6">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={active}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                    >
                      <div className="mb-5 font-display text-[64px] font-light leading-none tracking-tight text-line-strong tnum">
                        {String(active + 1).padStart(2, '0')}
                      </div>
                      <TraceBlock lines={trace} animated />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface TraceBlockProps {
  readonly lines: readonly TraceLine[];
  readonly animated?: boolean;
}

function TraceBlock({ lines, animated = false }: TraceBlockProps) {
  return (
    <div className="space-y-1.5 font-mono text-[12.5px] leading-relaxed">
      {lines.map((line, i) => (
        <motion.div
          key={`${i}-${line.text}`}
          initial={animated ? { opacity: 0, x: -6 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: animated ? i * 0.09 : 0, duration: 0.3 }}
          className={cn('flex gap-3', TONE_CLASS[line.tone])}
        >
          <span className="select-none text-faint">{line.tone === 'cmd' ? '$' : ' '}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{line.text}</span>
        </motion.div>
      ))}
      {animated && <span className="animate-blink ml-6 inline-block h-3.5 w-2 translate-y-0.5 bg-acc" />}
    </div>
  );
}
