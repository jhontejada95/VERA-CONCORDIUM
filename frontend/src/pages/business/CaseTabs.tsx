import { JURY_ORDER } from '@/data/vocabulary';
import { cn } from '@/lib/utils';
import type { JuryCaseKind } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface CaseTabsProps {
  readonly copy: BusinessCopy['cases'];
  readonly value: JuryCaseKind;
  readonly disabled: boolean;
  readonly onChange: (value: JuryCaseKind) => void;
}

const BAR: Record<JuryCaseKind, string> = {
  eligible: 'bg-ok',
  blocked: 'bg-bad',
  incomplete: 'bg-warn',
  tampered: 'bg-bad',
};

export function CaseTabs({ copy, value, disabled, onChange }: CaseTabsProps) {
  return (
    <div>
      <div className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-mute">{copy.label}</div>
      <div role="tablist" aria-label={copy.label} className="grid grid-cols-2 border-l border-t border-line md:grid-cols-4">
        {JURY_ORDER.map((kind) => {
          const item = copy.items[kind];
          const active = value === kind;
          return (
            <button
              key={kind}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={disabled && !active}
              onClick={() => onChange(kind)}
              className={cn(
                'relative flex items-center gap-3 border-b border-r border-line px-4 py-3.5 text-left transition-colors',
                active ? 'bg-surface' : 'bg-bg hover:bg-surface/60'
              )}
            >
              <span className={cn('absolute inset-x-0 top-0 h-0.5 transition-opacity', BAR[kind], active ? 'opacity-100' : 'opacity-0')} />
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center border font-mono text-[13px]',
                  active ? 'border-fg text-fg' : 'border-line-strong text-mute'
                )}
              >
                {item.code}
              </span>
              <span className="min-w-0">
                <span className={cn('block text-[13.5px] font-medium leading-tight', active ? 'text-fg' : 'text-mute')}>{item.title}</span>
                <span className="block font-mono text-[10.5px] tracking-[0.08em] text-faint">{item.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
