import { cn } from '@/lib/utils';

interface VeraMarkProps {
  readonly className?: string;
  readonly title?: string;
}

/**
 * VERA emblem: seven attestation layers that narrow into a "V",
 * terminating in a single anchor point (the on-chain commitment).
 */
export function VeraMark({ className, title = 'VERA' }: VeraMarkProps) {
  const layers = [0, 1, 2, 3, 4, 5, 6];
  return (
    <svg viewBox="0 0 32 32" className={cn('h-7 w-7', className)} role="img" aria-label={title}>
      <title>{title}</title>
      {layers.map((i) => {
        const y = 5 + i * 2.9;
        const half = 13 - i * 1.75;
        return (
          <line
            key={i}
            x1={16 - half}
            x2={16 + half}
            y1={y}
            y2={y}
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0.35 + i * 0.1}
          />
        );
      })}
      <circle cx={16} cy={28.6} r={1.9} fill="var(--acc)" />
    </svg>
  );
}
