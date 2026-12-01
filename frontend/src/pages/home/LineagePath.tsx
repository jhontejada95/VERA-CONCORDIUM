import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { CopyHash } from '@/components/shared/CopyHash';
import { JsonView } from '@/components/shared/JsonView';
import { implicatedNodeIds } from '@/data/status';
import { LEVEL_NAMES } from '@/data/vocabulary';
import { fmtDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AttestationNode, PolicyEvaluation } from '@/types/vera';
import type { HomeCopy } from './copy';

interface LineagePathProps {
  readonly copy: HomeCopy['lineage'];
  readonly lineage: readonly AttestationNode[];
  readonly evaluation: PolicyEvaluation | undefined;
}

function compactPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const readings = payload.readings;
  if (Array.isArray(readings) && readings.length > 4) {
    return { ...payload, readings: [...readings.slice(0, 3), `… ${readings.length - 3} more readings`] };
  }
  return payload;
}

export function LineagePath({ copy, lineage, evaluation }: LineagePathProps) {
  const { lang } = useI18n();
  const sorted = useMemo(() => [...lineage].sort((a, b) => a.level - b.level), [lineage]);
  const implicated = useMemo(() => implicatedNodeIds(evaluation, lineage), [evaluation, lineage]);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const firstImplicated = sorted.find((n) => implicated.has(n.node_id));
    setSelected((firstImplicated ?? sorted[sorted.length - 1])?.node_id ?? null);
  }, [sorted, implicated]);

  const node = sorted.find((n) => n.node_id === selected) ?? null;

  return (
    <section className="rounded-[32px] bg-surface p-6 ring-1 ring-line sm:p-9">
      <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight">{copy.title}</h2>
      <p className="mt-1 max-w-xl text-[14px] text-mute">{copy.subtitle}</p>

      <div className="scrollbar-thin -mx-2 mt-8 overflow-x-auto px-2 pb-2">
        <ol className="relative flex min-w-[720px] items-start justify-between">
          <span className="absolute left-[28px] right-[28px] top-[27px] h-[3px] rounded-full bg-sage" aria-hidden />
          {sorted.map((n, i) => {
            const active = n.node_id === selected;
            const broken = implicated.has(n.node_id);
            return (
              <li key={n.node_id} className="relative z-10 flex w-[14.28%] flex-col items-center text-center">
                <button
                  type="button"
                  onClick={() => setSelected(n.node_id)}
                  aria-pressed={active}
                  className={cn(
                    'flex h-14 w-14 items-center justify-center rounded-full font-display text-lg font-semibold transition-all duration-300',
                    broken
                      ? 'bg-bad text-white ring-4 ring-[color-mix(in_oklab,var(--bad)_25%,transparent)]'
                      : active
                        ? 'bg-acc text-acc-ink ring-4 ring-[color-mix(in_oklab,var(--acc)_25%,transparent)]'
                        : 'bg-surface text-fg ring-1 ring-line-strong hover:ring-acc'
                  )}
                >
                  {i + 1}
                </button>
                <span className={cn('mt-3 text-[13px] font-semibold leading-tight', active ? 'text-fg' : 'text-mute')}>
                  {LEVEL_NAMES[n.level]?.[lang] ?? n.level_name}
                </span>
                <span className="mt-1 font-mono text-[10.5px] text-faint">{n.content_hash.slice(0, 8)}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <AnimatePresence mode="wait">
        {node && (
          <motion.div
            key={node.node_id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-6 grid gap-4 rounded-3xl bg-surface-2 p-5 ring-1 ring-line lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:p-6"
          >
            <dl className="space-y-4 text-[13px]">
              {implicated.has(node.node_id) && (
                <div className="rounded-xl bg-[color-mix(in_oklab,var(--bad)_12%,transparent)] px-3 py-2 text-[12.5px] font-semibold text-bad">
                  {copy.implicated}
                </div>
              )}
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-mute">node_id</dt>
                <dd className="mt-1 break-all font-mono text-[12px] text-fg">{node.node_id}</dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-mute">{copy.hash}</dt>
                <dd className="mt-1">
                  <CopyHash value={node.content_hash} full className="text-fg" />
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-mute">{copy.parents}</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {node.parent_ids.length === 0 && <span className="text-mute">{copy.none}</span>}
                  {node.parent_ids.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setSelected(p)}
                      className="rounded-full bg-surface px-2.5 py-1 font-mono text-[11px] text-acc ring-1 ring-line hover:ring-acc"
                    >
                      {p}
                    </button>
                  ))}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-mute">{copy.timestamp}</dt>
                  <dd className="mt-1 text-fg">{fmtDate(node.timestamp)}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-mute">{copy.source}</dt>
                  <dd className="mt-1 font-mono text-[12px] text-warn">{node.source_classification}</dd>
                </div>
              </div>
            </dl>
            <div className="min-w-0">
              <div className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-mute">{copy.payload}</div>
              <JsonView value={compactPayload(node.payload)} className="max-h-72 rounded-2xl bg-surface p-4 ring-1 ring-line" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
