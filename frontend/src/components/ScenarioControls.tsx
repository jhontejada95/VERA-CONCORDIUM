import { Building2, Coins, Home, Loader2, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { JURY_CASES, SCENARIO_TABS } from '@/data/mockData';
import { cn } from '@/lib/utils';
import type { JuryCaseKind, ScenarioKind } from '@/types/vera';

export interface ScenarioControlsProps {
  readonly scenario: ScenarioKind;
  readonly juryCase: JuryCaseKind;
  readonly loading: boolean;
  readonly settling: boolean;
  readonly canTestReplay: boolean;
  readonly onSelectScenario: (scenario: ScenarioKind) => void;
  readonly onSelectJuryCase: (juryCase: JuryCaseKind) => void;
  readonly onSettle: (forceReplay?: boolean) => void;
}

export function ScenarioControls({
  scenario,
  juryCase,
  loading,
  settling,
  canTestReplay,
  onSelectScenario,
  onSelectJuryCase,
  onSettle,
}: ScenarioControlsProps) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {SCENARIO_TABS.map((tab) => {
            const isSelected = tab.id === scenario;
            const Icon = tab.id === 'home_air' ? Home : Building2;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectScenario(tab.id)}
                disabled={loading}
                className={cn(
                  'flex items-center gap-3 rounded-lg border px-4 py-2.5 text-left transition-all cursor-pointer',
                  isSelected
                    ? 'border-primary bg-primary/15 text-foreground shadow-sm'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                )}
              >
                <Icon className={cn('h-4 w-4', isSelected ? 'text-primary' : 'text-muted-foreground')} />
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {tab.label}
                    <Badge variant={isSelected ? 'success' : 'secondary'}>{tab.sourceLabel}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{tab.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="default"
            onClick={() => onSettle(false)}
            disabled={loading || settling}
          >
            {settling ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Coins className="h-4 w-4" />
            )}
            Liquidar en Concordium Testnet
          </Button>

          {canTestReplay && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => onSettle(true)}
              disabled={loading || settling}
              title="Reenvía el mismo idempotency_key para demostrar protección anti-replay"
            >
              <ShieldAlert className="h-4 w-4" />
              Probar Replay (Doble Cobro)
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <span className="mr-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Casos para el Jurado:
        </span>
        {JURY_CASES.map((item) => {
          const isSelected = item.id === juryCase;
          const variant =
            item.id === 'eligible'
              ? isSelected
                ? 'success'
                : 'outline'
              : item.id === 'blocked'
                ? isSelected
                  ? 'destructive'
                  : 'outline'
                : item.id === 'tampered'
                  ? isSelected
                    ? 'destructive'
                    : 'outline'
                  : isSelected
                    ? 'secondary'
                    : 'outline';

          return (
            <Button
              key={item.id}
              variant={variant}
              size="sm"
              onClick={() => onSelectJuryCase(item.id)}
              disabled={loading}
              title={item.description}
            >
              <span>{item.label}</span>
              <span className="rounded bg-background/40 px-1.5 py-0.5 text-[10px] font-bold">
                {item.badgeText}
              </span>
            </Button>
          );
        })}
      </div>
    </section>
  );
}
