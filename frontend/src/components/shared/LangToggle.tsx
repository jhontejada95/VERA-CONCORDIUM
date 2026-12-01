import { useI18n, type Lang } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface LangToggleProps {
  readonly className?: string;
  readonly itemClassName?: string;
  readonly activeClassName?: string;
}

const LANGS: readonly Lang[] = ['en', 'es'];

export function LangToggle({ className, itemClassName, activeClassName }: LangToggleProps) {
  const { lang, setLang } = useI18n();
  return (
    <div role="group" aria-label="Language" className={cn('inline-flex items-center', className)}>
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={cn(
            'px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors',
            itemClassName,
            lang === code ? activeClassName : 'text-mute hover:text-fg'
          )}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
