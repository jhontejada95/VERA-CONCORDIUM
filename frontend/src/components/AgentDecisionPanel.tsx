import { CheckCircle2, FileText, MessageSquareText, Sparkles, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import type { ScenarioResponse, SettlementResponse } from '@/types/vera';

export interface AgentDecisionPanelProps {
  readonly data: ScenarioResponse | null;
  readonly settlement: SettlementResponse | null;
  readonly onOpenMarkdown: () => void;
}

export function AgentDecisionPanel({
  data,
  settlement,
  onOpenMarkdown,
}: AgentDecisionPanelProps) {
  if (!data) return null;

  const { evaluation, report } = data;
  const isEligible = evaluation.payout_eligible;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-info" />
            Decisión Determinista y Explicación de VERA
          </CardTitle>
          <CardDescription>
            Las reglas deterministas conservan el control; el agente explica y recomienda.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={onOpenMarkdown}>
          <FileText className="h-3.5 w-3.5 text-primary" />
          Reporte Voluntario (.md)
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {settlement && (
          <div
            className={
              settlement.settled
                ? 'rounded-lg border border-success/40 bg-success/10 p-3.5 text-xs'
                : 'rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <span className={settlement.settled ? 'text-success' : 'text-destructive'}>
                {settlement.settled
                  ? 'Liquidación Ejecutada en Concordium Testnet'
                  : `Liquidación Bloqueada (${settlement.status})`}
              </span>
              <Badge variant={settlement.settled ? 'success' : 'destructive'}>
                {settlement.status}
              </Badge>
            </div>
            <p className="mt-1 text-foreground">{settlement.reason}</p>
            {settlement.tx_hash && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-muted-foreground">
                <span>
                  Tx Hash: <code className="text-info">{settlement.tx_hash.slice(0, 22)}...</code>
                </span>
                <span>
                  Monto: <strong className="text-foreground">{settlement.amount_micro_ccd} uCCD</strong>
                </span>
              </div>
            )}
          </div>
        )}

        <div className="rounded-lg border border-border bg-secondary/35 p-4">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-info">
              <Sparkles className="h-3.5 w-3.5" />
              Resumen del Agente VERA
            </span>
            <Badge variant={isEligible ? 'success' : 'destructive'}>{evaluation.status}</Badge>
          </div>
          <p className="text-sm leading-relaxed text-foreground">{report.executive_summary_es}</p>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Verificaciones del Policy Engine ({evaluation.checks.length})
          </h4>
          <div className="space-y-1.5">
            {evaluation.checks.map((chk) => (
              <div
                key={chk.name}
                className="flex items-start justify-between gap-3 rounded-lg border border-border bg-secondary/25 px-3 py-2 text-xs"
              >
                <div className="flex items-start gap-2">
                  {chk.passed ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                  )}
                  <div>
                    <code className="font-semibold text-foreground">{chk.name}</code>
                    <p className="text-muted-foreground">{chk.detail}</p>
                  </div>
                </div>
                <Badge variant={chk.passed ? 'success' : 'destructive'}>
                  {chk.passed ? 'OK' : 'FALLO'}
                </Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Acciones de Mitigación Recomendadas
          </h4>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            {report.mitigation_actions.map((action, index) => (
              <li
                key={`${index}-${action.slice(0, 16)}`}
                className="rounded-md border border-border bg-card px-3 py-2 text-foreground"
              >
                {action}
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
