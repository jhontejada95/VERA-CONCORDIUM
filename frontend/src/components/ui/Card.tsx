import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends Readonly<HTMLAttributes<HTMLDivElement>> {}

export interface CardHeaderProps extends Readonly<HTMLAttributes<HTMLDivElement>> {}

export interface CardTitleProps extends Readonly<HTMLAttributes<HTMLHeadingElement>> {}

export interface CardDescriptionProps extends Readonly<HTMLAttributes<HTMLParagraphElement>> {}

export interface CardContentProps extends Readonly<HTMLAttributes<HTMLDivElement>> {}

export function Card({ className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card text-card-foreground shadow-lg shadow-black/10',
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: CardHeaderProps) {
  return <div className={cn('flex flex-col space-y-1.5 p-5 pb-3', className)} {...props} />;
}

export function CardTitle({ className, ...props }: CardTitleProps) {
  return (
    <h3 className={cn('text-base font-semibold leading-none tracking-tight', className)} {...props} />
  );
}

export function CardDescription({ className, ...props }: CardDescriptionProps) {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: CardContentProps) {
  return <div className={cn('p-5 pt-2', className)} {...props} />;
}
