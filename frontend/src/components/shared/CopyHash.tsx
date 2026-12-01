import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { copyToClipboard, shortHash } from '@/lib/format';
import { cn } from '@/lib/utils';

interface CopyHashProps {
  readonly label?: string;
  readonly value: string | null | undefined;
  readonly full?: boolean;
  readonly className?: string;
  readonly head?: number;
  readonly tail?: number;
}

export function CopyHash({ label, value, full = false, className, head = 10, tail = 8 }: CopyHashProps) {
  const [copied, setCopied] = useState(false);
  const disabled = !value;

  const onCopy = async () => {
    if (!value) return;
    if (await copyToClipboard(value)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      disabled={disabled}
      title={value ?? undefined}
      aria-label={label ? `Copy ${label}` : 'Copy value'}
      className={cn(
        'group inline-flex max-w-full items-center gap-2 font-mono text-[11.5px] leading-none transition-colors',
        className
      )}
    >
      {label && <span className="shrink-0 text-[10px] uppercase tracking-[0.12em] opacity-60">{label}</span>}
      <span className={cn('min-w-0', full ? 'break-all text-left leading-snug' : 'truncate')}>
        {full ? (value ?? '—') : shortHash(value, head, tail)}
      </span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-90" aria-hidden />
      )}
    </button>
  );
}
