import { GitBranch, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { CopyHash } from '@/components/shared/CopyHash';
import { JsonView } from '@/components/shared/JsonView';
import { ancestorsOf, implicatedNodeIds } from '@/data/status';
import { LEVEL_NAMES } from '@/data/vocabulary';
import { fmtDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AttestationNode, PolicyEvaluation } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface LineageInspectorProps {
  readonly copy: BusinessCopy['lineage'];
  readonly lineage: readonly AttestationNode[];
  readonly evaluation: PolicyEvaluation | undefined;
}

const ROW_H = 68;
const RAIL_X = 30;

export function LineageInspector({ copy, lineage, evaluation }: LineageInspectorProps) {
  const { lang } = useI18n();
  const nodes = useMemo(() => [...lineage].sort((a, b) => a.level - b.level), [lineage]);
  const index = useMemo(() => new Map(nodes.map((n, i) => [n.node_id, i])), [nodes]);
  const implicated = useMemo(() => implicatedNodeIds(evaluation, lineage), [evaluation, lineage]);
  const [selected, setSelected] = useState<string | null>(null);
  const [traceFrom, setTraceFrom] = useState<string | null>(null);

  useEffect(() => {
    const settlement = nodes[nodes.length - 1]?.node_id ?? null;
    const firstImplicated = nodes.find((n) => implicated.has(n.node_id))?.node_id;
    setSelected(firstImplicated ?? settlement);
    setTraceFrom(settlement);
  }, [nodes, implicated]);

  const traced = useMemo(() => (traceFrom ? ancestorsOf(traceFrom, nodes) : new Set<string>()), [traceFrom, nodes]);
  const node = nodes.find((n) => n.node_id === selected) ?? null;

  const edges = nodes.flatMap((child) =>
    child.parent_ids
      .filter((p) => index.has(p))
      .map((p) => ({ from: index.get(p)!, to: index.get(child.node_id)!, parent: p, child: child.node_id }))
  );
  const height = nodes.length * ROW_H;

  return (
    <section className="border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">{copy.title}</h2>
          <p className="text-[12px] text-mute">{copy.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {traceFrom && (
            <span className="hidden items-center gap-1.5 font-mono text-[10.5px] text-mute sm:inline-flex">
              {copy.tracing} <span className="text-acc">{traceFrom}</span>
              <button type="button" onClick={() => setTraceFrom(null)} aria-label={copy.clear} className="text-faint hover:text-fg">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            disabled={!selected}
            onClick={() => setTraceFrom(selected)}
            className="inline-flex items-center gap-1.5 border border-acc/50 px-2.5 py-1.5 text-[12px] font-medium text-acc transition-colors hover:bg-[color-mix(in_oklab,var(--acc)_10%,transparent)] disabled:opacity-40"
          >
            <GitBranch className="h-3.5 w-3.5" /> {copy.trace}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* graph */}
        <div className="relative border-b border-line lg:border-b-0 lg:border-r">
          <svg className="pointer-events-none absolute left-0 top-0" width={RAIL_X + 40} height={height} aria-hidden>
            {edges.map((e) => {
              const y1 = e.from * ROW_H + ROW_H / 2;
              const y2 = e.to * ROW_H + ROW_H / 2;
              const span = e.to - e.from;
              const lit = traced.has(e.parent) && traced.has(e.child);
              const d =
                span <= 1
                  ? `M${RAIL_X},${y1 + 9} L${RAIL_X},${y2 - 9}`
                  : `M${RAIL_X - 8},${y1 + 4} C${RAIL_X - 8 - span * 9},${y1 + 20} ${RAIL_X - 8 - span * 9},${y2 - 20} ${RAIL_X - 8},${y2 - 4}`;
              return (
                <path
                  key={`${e.parent}-${e.child}`}
                  d={d}
                  fill="none"
                  stroke={lit ? 'var(--acc)' : 'var(--line-strong)'}
                  strokeWidth={lit ? 1.6 : 1}
                  strokeDasharray={span > 1 ? '3 3' : undefined}
                />
              );
            })}
          </svg>
          <ol>
            {nodes.map((n) => {
              const active = n.node_id === selected;
              const lit = traced.has(n.node_id);
              const broken = implicated.has(n.node_id);
              return (
                <li key={n.node_id} style={{ height: ROW_H }}>
                  <button
                    type="button"
                    onClick={() => setSelected(n.node_id)}
                    aria-pressed={active}
                    className={cn(
                      'grid h-full w-full grid-cols-[60px_minmax(0,1fr)_auto] items-center border-b border-line text-left transition-colors last:border-b-0',
                      active ? 'bg-bg-2' : 'hover:bg-bg-2/60'
                    )}
                  >
                    <span className="relative flex justify-center" style={{ width: RAIL_X * 2 }}>
                      <span
                        className={cn(
                          'relative z-10 flex h-[18px] w-[18px] items-center justify-center border font-mono text-[9.5px]',
                          broken
                            ? 'border-bad bg-bad text-white'
                            : lit
                              ? 'border-acc bg-acc text-acc-ink'
                              : 'border-line-strong bg-surface text-mute'
                        )}
                      >
                        {n.level}
                      </span>
                    </span>
                    <span className="min-w-0 pr-3">
                      <span className={cn('block truncate text-[13px] font-medium', active ? 'text-fg' : 'text-mute')}>
                        {LEVEL_NAMES[n.level]?.[lang] ?? n.level_name}
                      </span>
                      <span className="block truncate font-mono text-[10.5px] text-faint">{n.node_id}</span>
                    </span>
                    <span className={cn('pr-4 font-mono text-[11px]', broken ? 'text-bad' : 'text-mute')}>{n.content_hash.slice(0, 10)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {/* inspector */}
        <div className="min-w-0 p-5">
          <AnimatePresence mode="wait">
            {node && (
              <motion.div key={node.node_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-line-strong px-1.5 py-0.5 font-mono text-[10.5px] text-mute">L{node.level}</span>
                  <span className="text-[15px] font-semibold">{LEVEL_NAMES[node.level]?.[lang] ?? node.level_name}</span>
                  {implicated.has(node.node_id) && (
                    <span className="border border-bad bg-[color-mix(in_oklab,var(--bad)_12%,transparent)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-bad">
                      {copy.implicated}
                    </span>
                  )}
                </div>
                <dl className="mt-4 grid gap-px border border-line bg-line text-[12px]">
                  <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3 bg-bg-2 px-3 py-2">
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">{copy.hash}</dt>
                    <dd className="min-w-0">
                      <CopyHash value={node.content_hash} full className="text-info" />
                    </dd>
                  </div>
                  <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3 bg-bg-2 px-3 py-2">
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">{copy.parents}</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {node.parent_ids.length === 0 && <span className="font-mono text-[11px] text-mute">— {copy.root}</span>}
                      {node.parent_ids.map((p) => (
                        <button key={p} type="button" onClick={() => setSelected(p)} className="font-mono text-[11px] text-acc underline-offset-2 hover:underline">
                          {p}
                        </button>
                      ))}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3 bg-bg-2 px-3 py-2">
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">{copy.timestamp}</dt>
                    <dd className="font-mono text-[11.5px] text-fg">{fmtDate(node.timestamp)}</dd>
                  </div>
                  <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-3 bg-bg-2 px-3 py-2">
                    <dt className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">{copy.source}</dt>
                    <dd className="font-mono text-[11.5px] text-warn">{node.source_classification}</dd>
                  </div>
                </dl>
                <div className="mb-2 mt-4 font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">{copy.payload}</div>
                <JsonView value={node.payload} className="max-h-[300px] border border-line bg-bg p-3" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
