import { ArrowUpRight, Loader2, Play, RotateCcw, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CopyHash } from '@/components/shared/CopyHash';
import { statusTone, TONE_BG, TONE_BORDER, TONE_TEXT } from '@/data/status';
import { reasonLabel, STATUS_COPY } from '@/data/vocabulary';
import type { SettlementAttempt } from '@/hooks/useVera';
import { microToCcd, txUrl } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, ScenarioResponse } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface VerdictBarProps {
  readonly copy: BusinessCopy['verdict'];
  readonly data: ScenarioResponse | null;
  readonly loading: boolean;
  readonly status: AgentStatusResponse | null;
  readonly settling: 'settle' | 'replay' | null;
  readonly attempts: readonly SettlementAttempt[];
  readonly settledAttempt: SettlementAttempt | null;
  readonly canReplay: boolean;
  readonly onSettle: () => void;
  readonly onReplay: () => void;
}

export function VerdictBar({ copy, data, loading, status, settling, attempts, settledAttempt, canReplay, onSettle, onReplay }: VerdictBarProps) {
  const { lang } = useI18n();
  const ev = data?.evaluation;
  const tone = statusTone(ev?.status);
  const latest = attempts[0]?.result;
  const settled = settledAttempt?.result;

  const fields = [
    { label: copy.fields.tx, value: settled?.tx_hash ?? null },
    ...(settled?.evidence_tx_hash ? [{ label: copy.fields.evidenceTx, value: settled.evidence_tx_hash }] : []),
    { label: copy.fields.evidence, value: latest?.evidence_id ?? data?.idempotency_key ?? null },
    { label: copy.fields.policy, value: ev?.policy_hash ?? null },
    { label: copy.fields.root, value: ev?.evidence_root ?? null },
  ];

  return (
    <section className="border border-line bg-surface">
      <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className={cn('relative border-b border-line p-5 sm:p-6 lg:border-b-0 lg:border-r', loading && 'opacity-60')}>
          <span className={cn('absolute bottom-0 left-0 top-0 w-1', TONE_BG[tone])} aria-hidden />
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-mute">{copy.label}</span>
            <span className="inline-flex items-center gap-1.5 border border-warn/50 bg-[color-mix(in_oklab,var(--warn)_10%,transparent)] px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.08em] text-warn">
              <TriangleAlert className="h-3 w-3" /> {copy.synthetic}
            </span>
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={ev ? `${ev.status}-${ev.evidence_root}` : 'none'}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-2"
            >
              <span className={cn('font-mono text-[clamp(2rem,4.4vw,3.4rem)] font-medium leading-none tracking-tight', TONE_TEXT[tone])}>
                {ev?.status ?? '········'}
              </span>
              {ev && <span className="text-[15px] text-fg">{STATUS_COPY[ev.status].gist[lang]}</span>}
            </motion.div>
          </AnimatePresence>
          {ev && <p className="mt-3 max-w-3xl border-l border-line-strong pl-3 text-[13px] leading-relaxed text-mute">{reasonLabel(ev.reason, lang)}</p>}
          <p className="mt-4 text-[12px] leading-relaxed text-faint">{copy.syntheticNote}</p>
        </div>

        <div className="flex flex-col gap-3 p-5 sm:p-6">
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={onSettle}
              disabled={!data || loading || settling !== null}
              className="inline-flex items-center justify-center gap-2 bg-acc px-4 py-3 text-[13px] font-semibold text-acc-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {settling === 'settle' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {settling === 'settle' ? copy.settling : copy.settle}
            </button>
            <button
              type="button"
              onClick={onReplay}
              disabled={!canReplay || settling !== null}
              title={canReplay ? undefined : copy.replayLocked}
              className="inline-flex items-center justify-center gap-2 border border-bad/50 px-4 py-3 text-[13px] font-semibold text-bad transition-colors hover:bg-[color-mix(in_oklab,var(--bad)_8%,transparent)] disabled:border-line disabled:text-faint"
            >
              {settling === 'replay' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              {settling === 'replay' ? copy.replaying : copy.replay}
            </button>
          </div>
          <dl className="grid gap-px border border-line bg-line">
            {fields.map((f) => (
              <div key={f.label} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 bg-bg-2 px-3 py-2">
                <dt className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">{f.label}</dt>
                <dd className="min-w-0">
                  <CopyHash value={f.value} className={f.label === copy.fields.tx && f.value ? 'text-ok' : 'text-fg'} head={14} tail={8} />
                </dd>
              </div>
            ))}
          </dl>
          {settled && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <a href={txUrl(settled.tx_hash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-acc hover:underline">
                {copy.explorer} <ArrowUpRight className="h-3 w-3" />
              </a>
              {(settled.mode ?? status?.mode) === 'testnet_simulated' && <span className="font-mono text-faint">{copy.simulated}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-line">
        <div className="flex items-center justify-between px-5 py-2.5 sm:px-6">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-mute">{copy.ledger}</span>
          <span className="font-mono text-[10.5px] text-faint">POST /api/settle</span>
        </div>
        {attempts.length === 0 ? (
          <p className="border-t border-line px-5 py-4 text-[12.5px] text-faint sm:px-6">{copy.empty}</p>
        ) : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[760px] border-t border-line text-left text-[12px] tnum">
              <thead className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
                <tr className="border-b border-line">
                  <th className="px-5 py-2 font-normal sm:px-6">{copy.cols.time}</th>
                  <th className="px-3 py-2 font-normal">{copy.cols.action}</th>
                  <th className="px-3 py-2 font-normal">{copy.cols.result}</th>
                  <th className="px-3 py-2 font-normal">{copy.cols.amount}</th>
                  <th className="px-3 py-2 font-normal">{copy.cols.tx}</th>
                  <th className="px-3 py-2 font-normal">{copy.cols.reason}</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {attempts.map((a) => (
                    <motion.tr
                      key={a.at}
                      initial={{ opacity: 0, backgroundColor: 'color-mix(in oklab, var(--acc) 18%, transparent)' }}
                      animate={{ opacity: 1, backgroundColor: 'color-mix(in oklab, var(--acc) 0%, transparent)' }}
                      transition={{ duration: 1.2 }}
                      className="border-b border-line last:border-0"
                    >
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-mute sm:px-6">{new Date(a.at).toISOString().slice(11, 19)}Z</td>
                      <td className="px-3 py-2.5 font-mono text-fg">{a.kind === 'settle' ? copy.settleAction : copy.replayAction}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            'inline-block border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold',
                            a.result.settled ? 'border-ok/50 text-ok' : cn(TONE_BORDER.bad, 'text-bad')
                          )}
                        >
                          {a.result.settled ? copy.paid : copy.refused}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-fg">{a.result.settled ? `${microToCcd(a.result.amount_micro_ccd)} CCD` : '—'}</td>
                      <td className="px-3 py-2.5">{a.result.tx_hash ? <CopyHash value={a.result.tx_hash} className="text-ok" head={8} tail={6} /> : <span className="text-faint">—</span>}</td>
                      <td className="max-w-[28rem] px-3 py-2.5 text-mute">{reasonLabel(a.result.reason, lang)}</td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
