import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        success: 'border-success/40 bg-success/15 text-success',
        destructive: 'border-destructive/40 bg-destructive/15 text-destructive',
        warning: 'border-warning/40 bg-warning/15 text-warning',
        info: 'border-info/40 bg-info/15 text-info',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends Readonly<HTMLAttributes<HTMLSpanElement>>,
    Readonly<VariantProps<typeof badgeVariants>> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
