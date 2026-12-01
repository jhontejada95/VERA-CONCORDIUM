import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export interface AgentCardModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly badgeText?: string;
  readonly content: string;
  readonly onClose: () => void;
}

export function AgentCardModal({
  open,
  title,
  subtitle,
  badgeText,
  content,
  onClose,
}: AgentCardModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-foreground">{title}</h2>
              {badgeText && <Badge variant="success">{badgeText}</Badge>}
            </div>
            {subtitle && (
              <p className="break-all text-xs text-muted-foreground">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
              {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar modal">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="overflow-auto p-5">
          <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-4 text-xs leading-relaxed text-foreground">
            {content}
          </pre>
        </div>
      </div>
    </div>
  );
}
