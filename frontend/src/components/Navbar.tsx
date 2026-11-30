import { FileJson, RefreshCw, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { BRAND_TEXT } from '@/data/mockData';
import type { AgentStatusResponse } from '@/types/vera';

export interface NavbarProps {
  readonly agentStatus: AgentStatusResponse | null;
  readonly loading: boolean;
  readonly onOpenAgentCard: () => void;
  readonly onRefresh: () => void;
}

export function Navbar({
  agentStatus,
  loading,
  onOpenAgentCard,
  onRefresh,
}: NavbarProps) {
  const isActive = agentStatus?.agent_active ?? true;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/40 bg-primary/15 text-primary font-bold">
            V
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-foreground">
                {BRAND_TEXT.shortName}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                | {BRAND_TEXT.subtitle}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{BRAND_TEXT.fullTitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isActive ? 'success' : 'warning'}>
            <ShieldCheck className="h-3.5 w-3.5" />
            {BRAND_TEXT.verifiedBadge}
          </Badge>

          <Button variant="outline" size="sm" onClick={onOpenAgentCard}>
            <FileJson className="h-3.5 w-3.5 text-info" />
            {BRAND_TEXT.agentCardButton}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Actualizar datos"
            title="Actualizar datos"
          >
            <RefreshCw className={loading ? 'h-4 w-4 animate-spin text-primary' : 'h-4 w-4'} />
          </Button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
