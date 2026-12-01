import { motion } from 'motion/react';
import { recoveryLimit, statusTone } from '@/data/status';
import { fmt, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { PolicyEvaluation } from '@/types/vera';
import type { HomeCopy } from './copy';

interface AirOrbProps {
  readonly copy: Pick<HomeCopy['hero'], 'orbUnit' | 'orbNone' | 'peak' | 'recovered'>;
  readonly evaluation: PolicyEvaluation | undefined;
  /** Home View: show everyday moments ("stuffiest at 18:30") instead of raw index values. */
  readonly moments?: { readonly worstLabel: string; readonly worstAt: string; readonly freshLabel: string; readonly freshAt: string };
}

const TONE_VAR = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' } as const;

/** A breathing orb: its colour is the verdict, its number is the measured recovery. */
export function AirOrb({ copy, evaluation, moments }: AirOrbProps) {
  const tone = statusTone(evaluation?.status);
  const color = TONE_VAR[tone];
  const metrics = evaluation?.metrics ?? {};
  const improvement = num(metrics.improvement_pct);
  const peak = num(metrics.peak_value);
  const recovery = num(metrics.recovery_value);
  const limit = recoveryLimit(evaluation);

  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden rounded-[32px] bg-surface p-6 ring-1 ring-line">
      <div className="relative aspect-square w-full max-w-[280px]">
        <div
          className="animate-breathe absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${color} 22%, var(--surface)) 0%, color-mix(in oklab, ${color} 55%, var(--surface)) 55%, color-mix(in oklab, ${color} 85%, var(--fg)) 100%)`,
            boxShadow: `0 40px 80px -30px color-mix(in oklab, ${color} 60%, transparent), inset 0 -20px 60px color-mix(in oklab, ${color} 40%, transparent)`,
          }}
        />
        <div className="absolute inset-[14%] rounded-full border border-white/40" />
        <div className="absolute inset-[28%] rounded-full border border-white/25" />
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white">
          <motion.div
            key={`${evaluation?.status}-${improvement}`}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="font-display text-6xl font-medium tracking-tight tnum drop-shadow-sm"
          >
            {improvement === null ? '—' : `${fmt(improvement, 0)}%`}
          </motion.div>
          <div className="mt-1 max-w-[9rem] text-[12px] font-medium leading-tight opacity-90">{improvement === null ? copy.orbNone : copy.orbUnit}</div>
        </div>
      </div>
      {moments ? (
        <div className="mt-6 grid w-full grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-mute">{moments.worstLabel}</div>
            <div className="mt-0.5 font-display text-xl text-warn tnum">{moments.worstAt}</div>
          </div>
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-mute">{moments.freshLabel}</div>
            <div className="mt-0.5 font-display text-xl text-ok tnum">{moments.freshAt}</div>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid w-full grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">{copy.peak}</div>
            <div className="mt-0.5 font-display text-xl text-warn tnum">{peak === null ? '—' : fmt(peak, 1)}</div>
          </div>
          <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">{copy.recovered}</div>
            <div className={cn('mt-0.5 font-display text-xl tnum', recovery !== null && limit !== null && recovery <= limit ? 'text-ok' : 'text-fg')}>
              {recovery === null ? '—' : fmt(recovery, 1)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
