import { ArrowUpRight, Leaf, Loader2, RotateCcw, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CopyHash } from '@/components/shared/CopyHash';
import { reasonLabel, STATUS_COPY } from '@/data/vocabulary';
import { statusTone, TONE_BG, TONE_TEXT } from '@/data/status';
import type { SettlementAttempt } from '@/hooks/useVera';
import { microToCcd, shortHash, txUrl } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, ScenarioResponse } from '@/types/vera';
import type { HomeCopy } from './copy';

interface VerdictPanelProps {
  readonly copy: HomeCopy['verdict'];
  readonly data: ScenarioResponse | null;
  readonly loading: boolean;
  readonly status: AgentStatusResponse | null;
  readonly settling: 'settle' | 'replay' | null;
  readonly attempts: readonly SettlementAttempt[];
  readonly canReplay: boolean;
  readonly onSettle: () => void;
  readonly onReplay: () => void;
}

export function VerdictPanel({ copy, data, loading, status, settling, attempts, canReplay, onSettle, onReplay }: VerdictPanelProps) {
  const { lang } = useI18n();
  const ev = data?.evaluation;
  const tone = statusTone(ev?.status);
  const statusCopy = ev ? STATUS_COPY[ev.status] : null;
  const simulated = status?.mode === 'testnet_simulated';

  return (
    <section className="grid overflow-hidden rounded-[32px] bg-surface ring-1 ring-line lg:grid-cols-[1.15fr_1fr]">
      {/* ── Verdict ── */}
      <div className="relative p-6 sm:p-9">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-mute">{copy.title}</span>
          {ev && (
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold text-white', TONE_BG[tone])}>
              {ev.status}
            </span>
          )}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={ev ? `${ev.status}-${ev.evidence_root}` : 'loading'}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className={cn('mt-4 font-display text-[clamp(3rem,7vw,5.2rem)] font-medium leading-[0.95] tracking-[-0.03em]', loading && !ev ? 'text-faint' : TONE_TEXT[tone])}>
              {statusCopy ? statusCopy.word[lang] : '···'}
            </div>
            {statusCopy && <p className="mt-3 max-w-md text-[16px] font-medium leading-snug text-fg">{statusCopy.gist[lang]}</p>}
            {ev && (
              <div className="mt-5 rounded-2xl bg-surface-2 p-4">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{copy.agentNote}</div>
                <p className="text-[14px] leading-relaxed text-mute">{reasonLabel(ev.reason, lang)}</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-[color-mix(in_oklab,var(--warn)_13%,transparent)] px-3 py-1.5 text-[12px] font-semibold text-warn ring-1 ring-[color-mix(in_oklab,var(--warn)_30%,transparent)]">
          <TriangleAlert className="h-3.5 w-3.5" />
          {copy.honest}
        </div>

        <div className="mt-6 flex flex-col gap-2">
          <CopyHash label={copy.policy} value={ev?.policy_hash} className="w-fit rounded-xl bg-bg-2 px-3 py-2 text-fg" />
          <CopyHash label={copy.root} value={ev?.evidence_root} className="w-fit rounded-xl bg-bg-2 px-3 py-2 text-fg" />
        </div>
      </div>

      {/* ── Settlement ── */}
      <div className="flex flex-col gap-4 border-t border-line bg-bg-2 p-6 sm:p-9 lg:border-l lg:border-t-0">
        <button
          type="button"
          onClick={onSettle}
          disabled={!data || loading || settling !== null}
          className="group inline-flex items-center justify-between gap-3 rounded-2xl bg-fg px-5 py-4 text-left text-[15px] font-semibold text-bg shadow-[0_14px_30px_-14px_rgba(23,36,30,0.6)] transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50"
        >
          <span className="inline-flex items-center gap-2.5">
            {settling === 'settle' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Leaf className="h-4 w-4 text-acc" />}
            {settling === 'settle' ? copy.settling : copy.settle}
          </span>
          <span className="rounded-full bg-bg/15 px-2 py-0.5 font-mono text-[11px]">POST /api/settle</span>
        </button>

        <div>
          <button
            type="button"
            onClick={onReplay}
            disabled={!canReplay || settling !== null}
            className="inline-flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-left text-[14px] font-semibold text-fg ring-1 ring-line-strong transition hover:bg-surface disabled:opacity-45"
          >
            <span className="inline-flex items-center gap-2.5">
              {settling === 'replay' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4 text-bad" />}
              {settling === 'replay' ? copy.replaying : copy.replay}
            </span>
          </button>
          <p className="mt-2 px-1 text-[12.5px] leading-snug text-mute">{canReplay ? copy.replayHint : copy.replayLocked}</p>
        </div>

        <div className="min-h-0 flex-1">
          {attempts.length > 0 && (
            <div className="mb-2 mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mute">{copy.history}</div>
          )}
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {attempts.map((attempt) => {
                const r = attempt.result;
                const isReplayBlock = !r.settled && r.evaluation.checks.some((c) => c.name === 'anti_replay_protection' && !c.passed);
                return (
                  <motion.li
                    key={attempt.at}
                    layout
                    initial={{ opacity: 0, y: -12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="relative rounded-2xl bg-surface p-4 ring-1 ring-line"
                  >
                    <span className="absolute -top-px left-5 right-5 border-t-2 border-dashed border-line-strong" aria-hidden />
                    <div className="flex items-center justify-between gap-3">
                      <span className={cn('inline-flex items-center gap-2 text-[14px] font-semibold', r.settled ? 'text-ok' : 'text-bad')}>
                        {r.settled ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                        {r.settled ? copy.receiptTitle : isReplayBlock ? copy.replayBlocked : copy.refusedTitle}
                      </span>
                      <span className="font-mono text-[11px] text-mute">{r.status}</span>
                    </div>
                    {r.settled ? (
                      <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
                        <dt className="text-mute">{copy.amount}</dt>
                        <dd className="font-display text-lg font-semibold leading-none text-fg tnum">{microToCcd(r.amount_micro_ccd)} CCD</dd>
                        <dt className="text-mute">{copy.recipient}</dt>
                        <dd className="truncate font-mono text-[11.5px] text-fg" title={r.recipient}>
                          {shortHash(r.recipient, 10, 6)}
                        </dd>
                        <dt className="text-mute">{copy.tx}</dt>
                        <dd className="min-w-0">
                          <CopyHash value={r.tx_hash} className="text-fg" head={8} tail={6} />
                        </dd>
                        {r.evidence_tx_hash && (
                          <>
                            <dt className="text-mute">{copy.evidenceTx}</dt>
                            <dd className="min-w-0">
                              <CopyHash value={r.evidence_tx_hash} className="text-fg" head={8} tail={6} />
                            </dd>
                          </>
                        )}
                        <dt className="text-mute">{copy.evidenceId}</dt>
                        <dd className="truncate font-mono text-[11.5px] text-mute" title={r.evidence_id}>
                          {r.evidence_id}
                        </dd>
                      </dl>
                    ) : (
                      <p className="mt-2 text-[13px] leading-relaxed text-mute">{reasonLabel(r.reason, lang)}</p>
                    )}
                    {r.settled && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                        <a href={txUrl(r.tx_hash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-acc hover:underline">
                          {copy.explorer} <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                        {(r.mode ? r.mode === 'testnet_simulated' : simulated) && <span className="text-[11px] leading-snug text-mute">{copy.simulated}</span>}
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </div>
      </div>
    </section>
  );
}
