import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface JsonViewProps {
  readonly value: unknown;
  readonly className?: string;
}

/** Lightweight syntax-coloured JSON (keys / strings / numbers / literals). */
export function JsonView({ value, className }: JsonViewProps) {
  const text = JSON.stringify(value, null, 2) ?? 'null';
  const tokens = text.split(/("(?:\\.|[^"\\])*"(?:\s*:)?|\b-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\btrue\b|\bfalse\b|\bnull\b)/g);
  const nodes: ReactNode[] = tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('"')) {
      const isKey = /:\s*$/.test(tok);
      return (
        <span key={i} className={isKey ? 'text-fg' : 'text-ok'}>
          {tok}
        </span>
      );
    }
    if (/^-?\d/.test(tok)) {
      return (
        <span key={i} className="text-warn">
          {tok}
        </span>
      );
    }
    if (tok === 'true' || tok === 'false' || tok === 'null') {
      return (
        <span key={i} className="text-info">
          {tok}
        </span>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
  return (
    <pre className={cn('scrollbar-thin overflow-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-[1.65] text-mute', className)}>
      {nodes}
    </pre>
  );
}
