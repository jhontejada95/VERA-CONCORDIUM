import { BadgeCheck, Loader2 } from 'lucide-react';
import { CopyHash } from '@/components/shared/CopyHash';
import { Dialog } from '@/components/shared/Dialog';
import { JsonView } from '@/components/shared/JsonView';
import { API_PATHS } from '@/lib/api';
import { useCopy } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AgentCardState } from '@/types/vera';

interface AgentCardDialogProps {
  readonly open: boolean;
  readonly loading: boolean;
  readonly error: string | null;
  readonly card: AgentCardState | null;
  readonly onClose: () => void;
  readonly className?: string;
}

const COPY = {
  en: {
    eyebrow: 'CIS-8004 · Public agent identity',
    title: 'VERA Agent Card',
    hash: 'X-Agent-Card-Hash',
    status: 'X-Agent-Status',
    loading: 'Fetching agent card…',
    note: 'Served live from',
  },
  es: {
    eyebrow: 'CIS-8004 · Identidad pública del agente',
    title: 'Agent Card de VERA',
    hash: 'X-Agent-Card-Hash',
    status: 'X-Agent-Status',
    loading: 'Consultando agent card…',
    note: 'Servida en vivo desde',
  },
};

export function AgentCardDialog({ open, loading, error, card, onClose, className }: AgentCardDialogProps) {
  const c = useCopy(COPY);
  const active = card?.agentStatus === 'Active';
  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow={c.eyebrow}
      title={c.title}
      className={className}
      footer={
        <p className="font-mono text-[11px] text-mute">
          {c.note} <span className="text-fg">GET {API_PATHS.agentCard}</span>
        </p>
      }
    >
      {loading && (
        <div className="flex items-center gap-2 py-10 text-sm text-mute">
          <Loader2 className="h-4 w-4 animate-spin" /> {c.loading}
        </div>
      )}
      {error && !loading && <p className="py-6 text-sm text-bad">{error}</p>}
      {card && !loading && (
        <div className="space-y-4">
          <div className="grid gap-px overflow-hidden border border-line bg-line sm:grid-cols-[1fr_auto]">
            <div className="bg-surface-2 px-3 py-2.5">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-mute">{c.hash}</div>
              <CopyHash value={card.cardHash} full className="text-info" />
            </div>
            <div className="flex flex-col justify-center bg-surface-2 px-3 py-2.5">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-mute">{c.status}</div>
              <span className={cn('inline-flex items-center gap-1.5 text-sm font-semibold', active ? 'text-ok' : 'text-warn')}>
                <BadgeCheck className="h-4 w-4" /> {card.agentStatus}
              </span>
            </div>
          </div>
          <JsonView value={card.card} className="max-h-[52vh] border border-line bg-bg p-3" />
        </div>
      )}
    </Dialog>
  );
}
