import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import type { ViewMode } from '@/hooks/useViewMode';
import { cn } from '@/lib/utils';

interface ViewSwitchOption {
  readonly value: ViewMode;
  readonly label: string;
  readonly icon: LucideIcon;
}

interface ViewSwitchProps {
  readonly id: string;
  readonly value: ViewMode;
  readonly options: readonly [ViewSwitchOption, ViewSwitchOption];
  readonly onChange: (next: ViewMode) => void;
  readonly ariaLabel: string;
  readonly className?: string;
  readonly itemClassName?: string;
  readonly pillClassName?: string;
  readonly activeTextClassName?: string;
}

/** Two-layer switch: customer view vs Audit / Judge Mode. The pill glides between the options. */
export function ViewSwitch({ id, value, options, onChange, ariaLabel, className, itemClassName, pillClassName, activeTextClassName }: ViewSwitchProps) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn('relative inline-flex items-center', className)}>
      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative z-0 inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap transition-colors',
              itemClassName,
              active ? activeTextClassName : 'text-mute hover:text-fg'
            )}
          >
            {active && (
              <motion.span
                layoutId={`view-switch-${id}`}
                className={cn('absolute inset-0 -z-10', pillClassName)}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
