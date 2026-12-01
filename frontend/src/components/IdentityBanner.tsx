import { Bot, ExternalLink, KeyRound, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { BRAND_TEXT } from '@/data/mockData';
import { frontendEnv } from '@/lib/env';
import type { AgentStatusResponse, ScenarioKind } from '@/types/vera';

export interface IdentityBannerProps {
  readonly agentStatus: AgentStatusResponse | null;
  readonly activeScenario: ScenarioKind;
}

export function IdentityBanner({ agentStatus, activeScenario }: IdentityBannerProps) {
  const explorerBase = (agentStatus?.explorer_base_url || frontendEnv.explorerBaseUrl).replace(
    /\/+$/,
    ''
  );
  const contracts = agentStatus?.contracts;
  const activePolicyHash =
    activeScenario === 'home_air'
      ? agentStatus?.policy_hashes.home_air
      : agentStatus?.policy_hashes.business;

  const contractItems = [
    { label: 'CIS-8004', ref: contracts?.cis8004 },
    { label: 'CIS-8', ref: contracts?.cis8 },
    { label: 'Evidence Registry', ref: contracts?.evidence_registry },
    { label: 'Reward Pool', ref: contracts?.reward_pool },
  ];

  return (
    <Card className="border-primary/30 bg-card">
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Bot className="h-5 w-5 text-primary" />
              <h1 className="text-lg font-bold text-foreground sm:text-xl">
                {agentStatus?.agent_display_name ?? BRAND_TEXT.heroTitle}
              </h1>
              <Badge variant={agentStatus?.mode === 'testnet_live' ? 'success' : 'info'}>
                {agentStatus?.mode === 'testnet_live'
                  ? 'Concordium Testnet Live'
                  : 'Concordium Testnet (Simulación)'}
              </Badge>
            </div>
            <p className="max-w-3xl text-sm text-muted-foreground">{BRAND_TEXT.heroDescription}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <KeyRound className="h-3.5 w-3.5 text-info" />
                Cuenta Agente:{' '}
                <code className="rounded bg-secondary px-1.5 py-0.5 text-foreground">
                  {agentStatus?.concordium_agent_account ?? 'Cargando...'}
                </code>
              </span>
              {activePolicyHash && (
                <span className="inline-flex items-center gap-1">
                  <Shield className="h-3.5 w-3.5 text-primary" />
                  Policy Hash:{' '}
                  <code className="rounded bg-secondary px-1.5 py-0.5 text-info">
                    {activePolicyHash.slice(0, 14)}...
                  </code>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:min-w-[420px]">
            {contractItems.map((item) => {
              const addr = item.ref ? `${item.ref.index}.${item.ref.subindex}` : '—';
              const href = item.ref
                ? `${explorerBase}/?dcount=1&dentity=contract&dindex=${item.ref.index}&dsubindex=${item.ref.subindex}`
                : explorerBase;
              return (
                <a
                  key={item.label}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex flex-col justify-between rounded-lg border border-border bg-secondary/50 p-2.5 transition-colors hover:border-primary/50 hover:bg-secondary"
                >
                  <span className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                    {item.label}
                    <ExternalLink className="h-3 w-3 opacity-60 group-hover:text-primary group-hover:opacity-100" />
                  </span>
                  <code className="mt-1 text-xs font-semibold text-info">{addr}</code>
                </a>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
