import { ArrowRight, BadgeCheck, Check, Gift, ImageDown, Info, Lightbulb, Loader2, MapPin, Radio, Wifi, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { SettlementAttempt } from '@/hooks/useVera';
import { buildApiUrl } from '@/lib/env';
import { fmt, fmtDate, num } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { downloadHomeStoryImage } from '@/lib/storyCard';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, ScenarioResponse, TelemetryRecentResponse } from '@/types/vera';
import type { HomeCopy } from './copy';

type Simple = HomeCopy['simple'];

/* ───────── Hero: plain-language status + claim ───────── */

interface HomeHeroProps {
  readonly copy: Simple;
  readonly data: ScenarioResponse | null;
  readonly status: AgentStatusResponse | null;
  readonly settling: 'settle' | 'replay' | null;
  readonly attempts: readonly SettlementAttempt[];
  readonly settledAttempt: SettlementAttempt | null;
  readonly onClaim: () => void;
  readonly onInspect: () => void;
}

export function HomeHero({ copy, data, status, settling, attempts, settledAttempt, onClaim, onInspect }: HomeHeroProps) {
  const { lang } = useI18n();
  const ev = data?.evaluation;
  const headline = ev ? copy.headlines[ev.status] : copy.loading;
  const subline = ev ? copy.sublines[ev.status] : '';
  const eligible = Boolean(ev?.payout_eligible);
  const claimed = Boolean(settledAttempt);
  const refused = !claimed && attempts.length > 0;

  return (
    <div className="flex h-full flex-col justify-between gap-10 rounded-[32px] bg-surface p-6 ring-1 ring-line sm:p-9">
      <div>
        <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-acc">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping-soft absolute inset-0 rounded-full bg-acc" />
            <span className="relative h-2 w-2 rounded-full bg-acc" />
          </span>
          {copy.eyebrow}
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={headline}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <h1 className="mt-5 max-w-[16ch] font-display text-[clamp(2.4rem,5.2vw,4.3rem)] font-medium leading-[1.02] tracking-[-0.025em] text-balance">
              {headline}
            </h1>
            {subline && <p className="mt-4 max-w-[36rem] text-[17px] leading-relaxed text-mute">{subline}</p>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex flex-col gap-4">
        <AnimatePresence mode="wait" initial={false}>
          {claimed ? (
            <motion.div
              key="claimed"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-4 rounded-3xl bg-[color-mix(in_oklab,var(--ok)_12%,transparent)] px-5 py-4 ring-1 ring-[color-mix(in_oklab,var(--ok)_30%,transparent)]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ok text-white">
                <Check className="h-5 w-5" />
              </span>
              <div>
                <div className="font-display text-xl font-semibold text-fg">{copy.claimed}</div>
                <div className="text-[14px] text-mute">{copy.claimedBody}</div>
              </div>
            </motion.div>
          ) : (
            <motion.div key="claim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onClaim}
                disabled={!eligible || settling !== null}
                className="group inline-flex items-center justify-center gap-3 rounded-full bg-fg px-7 py-4 text-[16px] font-semibold text-bg shadow-[0_18px_36px_-16px_rgba(23,36,30,0.55)] transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-45 disabled:shadow-none"
              >
                {settling ? <Loader2 className="h-5 w-5 animate-spin" /> : <Gift className="h-5 w-5 text-acc" />}
                {settling ? copy.claiming : copy.claim}
              </button>
              <p className="max-w-xs text-[13.5px] leading-snug text-mute">
                {refused ? copy.refused : eligible ? copy.ready : ev ? copy.locked[ev.status] : ''}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onInspect}
            className="group inline-flex w-fit flex-wrap items-center gap-2 rounded-full px-1 py-1 text-left text-[13px] font-medium text-mute transition-colors hover:text-fg"
          >
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-sage px-2.5 py-1 font-semibold text-acc">
              <BadgeCheck className="h-3.5 w-3.5" /> {copy.seal} ✓
            </span>
            <span className="underline decoration-line-strong underline-offset-4 group-hover:decoration-acc">{copy.inspect}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadHomeStoryImage(data, lang, status)}
            className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-[13px] font-semibold text-fg ring-1 ring-line-strong transition hover:bg-sage hover:text-acc disabled:opacity-45"
          >
            <ImageDown className="h-4 w-4 text-acc" />
            {lang === 'en' ? 'Download Story (9:16)' : 'Descargar Historia (9:16)'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ───────── Practical tips ───────── */

export function HomeTips({ copy, data }: { readonly copy: Simple; readonly data: ScenarioResponse | null }) {
  const tips = copy.tips[data?.evaluation.status ?? 'ELIGIBLE'];
  return (
    <section className="h-full rounded-[32px] bg-surface p-6 ring-1 ring-line sm:p-9">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage text-acc">
          <Lightbulb className="h-5 w-5" />
        </span>
        <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight">{copy.tipsTitle}</h2>
      </div>
      <ol className="mt-7 space-y-3">
        {tips.map((tip, i) => (
          <li key={tip} className="flex gap-4 rounded-3xl bg-bg-2 px-5 py-4 text-[15px] leading-relaxed text-fg">
            <span className="font-display text-2xl font-semibold leading-7 text-acc">{i + 1}</span>
            {tip}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ───────── Sensor status ───────── */

interface SensorCardProps {
  readonly copy: Simple;
  readonly data: ScenarioResponse | null;
  readonly telemetry: TelemetryRecentResponse | null;
}

export function SensorCard({ copy, data, telemetry }: SensorCardProps) {
  const { lang } = useI18n();
  const meta = data?.metadata ?? {};
  const latest = telemetry?.records[0];
  const calibrationOk = !meta.expired_calibration;
  const count = num(data?.evaluation.metrics.reading_count) ?? (data?.readings.length || null);

  const rows = [
    {
      label: copy.lastReading,
      value: latest ? fmtDate(latest.timestamp) : copy.waiting,
      tone: latest ? 'text-fg' : 'text-mute',
    },
    {
      label: copy.calibration,
      value: `${calibrationOk ? copy.calOk : copy.calBad}`,
      sub: `${copy.until} ${fmtDate(String(meta.calibration_expires_at ?? ''), false)}`,
      tone: calibrationOk ? 'text-ok' : 'text-bad',
    },
    {
      label: copy.coverage,
      value: count === null ? '—' : `${fmt(count, 0)} ${copy.of} 48`,
      tone: count !== null && count < 41 ? 'text-warn' : 'text-fg',
    },
  ];

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-[32px] bg-surface ring-1 ring-line">
      <div className="relative aspect-[16/10] overflow-hidden">
        <img
          src={buildApiUrl('/img/sensor.jpg')}
          alt={lang === 'es' ? 'El sensor VERA Home junto a una ventana' : 'The VERA Home sensor by a window'}
          loading="lazy"
          className="h-full w-full object-cover object-[50%_42%]"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent p-5 pt-14 text-white">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4" />
            <span className="font-display text-2xl font-medium">{copy.sensorTitle}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] opacity-85">
            <MapPin className="h-3.5 w-3.5" /> {copy.place}
          </div>
        </div>
        <span
          className={cn(
            'absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold shadow-sm backdrop-blur',
            latest ? 'bg-white/85 text-[#1d6b4a]' : 'bg-white/75 text-[#8a5a14]'
          )}
        >
          {latest ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {latest ? copy.online : copy.waiting}
        </span>
      </div>
      <dl className="grid flex-1 gap-px bg-line">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4 bg-surface px-6 py-4">
            <dt className="text-[13px] font-medium text-mute">{r.label}</dt>
            <dd className="text-right">
              <div className={cn('text-[15px] font-semibold', r.tone)}>{r.value}</div>
              {r.sub && <div className="text-[12px] text-mute">{r.sub}</div>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ───────── Honest scope, friendly ───────── */

export function HonestNote({ copy }: { readonly copy: Simple }) {
  return (
    <div className="flex gap-4 rounded-[28px] bg-clay/60 p-6 sm:p-7">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-surface text-warn">
        <Info className="h-5 w-5" />
      </span>
      <div>
        <div className="text-[13px] font-semibold uppercase tracking-[0.12em] text-warn">{copy.honestTitle}</div>
        <p className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-fg">{copy.honest}</p>
      </div>
    </div>
  );
}
