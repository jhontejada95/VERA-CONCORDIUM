import { CircleCheck, CircleDashed, FileWarning, TimerOff } from 'lucide-react';
import { motion } from 'motion/react';
import { JURY_ORDER } from '@/data/vocabulary';
import { cn } from '@/lib/utils';
import type { JuryCaseKind } from '@/types/vera';
import type { HomeCopy } from './copy';

interface ScenarioPickerProps {
  readonly copy: HomeCopy['hero'];
  readonly value: JuryCaseKind;
  readonly disabled: boolean;
  readonly onChange: (value: JuryCaseKind) => void;
}

const ICONS = {
  eligible: CircleCheck,
  blocked: TimerOff,
  incomplete: CircleDashed,
  tampered: FileWarning,
} as const;

export function ScenarioPicker({ copy, value, disabled, onChange }: ScenarioPickerProps) {
  return (
    <div>
      <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-mute">{copy.tryLabel}</div>
      <div role="radiogroup" aria-label={copy.tryLabel} className="grid grid-cols-2 gap-1.5 rounded-[22px] bg-bg-2 p-1.5 ring-1 ring-line sm:grid-cols-4">
        {JURY_ORDER.map((kind) => {
          const Icon = ICONS[kind];
          const active = value === kind;
          return (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled && !active}
              onClick={() => onChange(kind)}
              className={cn(
                'relative flex flex-col items-start gap-1 rounded-2xl px-3.5 py-3 text-left transition-colors',
                active ? 'text-fg' : 'text-mute hover:text-fg'
              )}
            >
              {active && (
                <motion.span
                  layoutId="home-case-pill"
                  className="absolute inset-0 rounded-2xl bg-surface shadow-[0_6px_20px_-8px_rgba(23,36,30,0.28)] ring-1 ring-line"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Icon className={cn('relative h-4 w-4', active ? 'text-acc' : '')} />
              <span className="relative text-[13.5px] font-semibold leading-tight">{copy.cases[kind].label}</span>
              <span className="relative font-mono text-[10.5px] uppercase tracking-[0.1em] opacity-70">{copy.cases[kind].hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
