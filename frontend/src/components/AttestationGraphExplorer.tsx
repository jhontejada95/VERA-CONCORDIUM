import { useState } from 'react';
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ATTESTATION_LEVELS } from '@/data/mockData';
import type { AttestationNode } from '@/types/vera';

export interface AttestationGraphExplorerProps {
  readonly lineage: readonly AttestationNode[];
  readonly evidenceRoot: string;
}

export function AttestationGraphExplorer({
  lineage,
  evidenceRoot,
}: AttestationGraphExplorerProps) {
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);

  const byLevel = new Map<number, AttestationNode>();
  lineage.forEach((node) => byLevel.set(node.level, node));

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-primary" />
            Grafo de Attestations
          </CardTitle>
          <Badge variant="secondary">{lineage.length} / 7 niveles</Badge>
        </div>
        <CardDescription>
          Trazabilidad de punta a punta sin exponer datos privados en cadena.
        </CardDescription>
        {evidenceRoot && (
          <div className="pt-1 text-xs text-muted-foreground">
            Evidence Root:{' '}
            <code className="rounded bg-secondary px-1.5 py-0.5 text-info">
              {evidenceRoot.slice(0, 18)}...
            </code>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-2.5">
        {ATTESTATION_LEVELS.map((meta) => {
          const node = byLevel.get(meta.level);
          const isExpanded = Boolean(node && expandedNodeId === node.node_id);

          return (
            <div
              key={meta.level}
              className="rounded-lg border border-border bg-secondary/35 transition-colors hover:border-primary/40"
            >
              <button
                type="button"
                disabled={!node}
                onClick={() =>
                  node && setExpandedNodeId((prev) => (prev === node.node_id ? null : node.node_id))
                }
                className="flex w-full items-start justify-between gap-2 p-3 text-left cursor-pointer disabled:cursor-default disabled:opacity-55"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                    {meta.level}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      {node?.level_label_es || meta.title}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {node ? node.node_id : meta.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {node ? (
                    <>
                      <code className="hidden rounded bg-card px-1.5 py-0.5 text-[11px] text-info sm:inline">
                        {node.content_hash.slice(0, 10)}...
                      </code>
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                    </>
                  ) : (
                    <Badge variant="outline">Pendiente</Badge>
                  )}
                </div>
              </button>

              {node && isExpanded && (
                <div className="space-y-2 border-t border-border bg-card/70 p-3 text-xs">
                  <div className="grid grid-cols-1 gap-1 text-muted-foreground">
                    <span>
                      Hash:{' '}
                      <code className="break-all text-info">{node.content_hash}</code>
                    </span>
                    <span>
                      Padres:{' '}
                      <code className="text-foreground">
                        {node.parent_ids.length > 0 ? node.parent_ids.join(', ') : 'nodo raíz'}
                      </code>
                    </span>
                    <span>
                      Timestamp: <code className="text-foreground">{node.timestamp}</code>
                    </span>
                  </div>
                  <pre className="max-h-52 overflow-auto rounded-md border border-border bg-background p-2.5 text-[11px] text-foreground">
                    {JSON.stringify(node.payload, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
