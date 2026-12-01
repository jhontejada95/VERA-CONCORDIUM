import { ArrowUpRight, Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { LangToggle } from '@/components/shared/LangToggle';
import { VeraMark } from '@/components/shared/VeraMark';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse } from '@/types/vera';
import type { LandingCopy } from './copy';

interface LandingNavProps {
  readonly copy: LandingCopy['nav'];
  readonly status: AgentStatusResponse | null;
  readonly statusError: string | null;
}

const SECTIONS = ['products', 'how', 'under-the-hood', 'concordium', 'scope'] as const;

export function LandingNav({ copy, status, statusError }: LandingNavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const online = Boolean(status) && !statusError;
  const labels: Record<(typeof SECTIONS)[number], string> = {
    products: copy.products,
    how: copy.how,
    'under-the-hood': copy.hood,
    concordium: copy.concordium,
    scope: copy.scope,
  };

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500',
        scrolled ? 'border-b border-line bg-bg/70 backdrop-blur-xl' : 'border-b border-transparent'
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-5 sm:px-8">
        <a href="#top" className="flex items-center gap-2.5 text-fg">
          <VeraMark className="h-7 w-7" />
          <span className="font-display text-[17px] font-semibold tracking-[0.18em]">VERA</span>
        </a>

        <div
          className={cn(
            'hidden items-center gap-2 border px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em] md:inline-flex',
            online ? 'border-acc/30 text-acc' : 'border-warn/30 text-warn'
          )}
          title={status ? `${status.agent_id} · ${status.mode}` : (statusError ?? undefined)}
        >
          <span className="relative flex h-1.5 w-1.5">
            {online && <span className="animate-ping-soft absolute inset-0 rounded-full bg-acc" />}
            <span className={cn('relative h-1.5 w-1.5 rounded-full', online ? 'bg-acc' : 'bg-warn')} />
          </span>
          {online ? (
            <span>
              {copy.status} <span className="text-faint">•</span> {status?.concordium_network ?? 'testnet'}
            </span>
          ) : (
            <span>{copy.offline}</span>
          )}
        </div>

        <nav className="ml-auto hidden items-center gap-1 xl:flex" aria-label="Sections">
          {SECTIONS.map((id) => (
            <a
              key={id}
              href={`#${id}`}
              className="px-3 py-2 text-[13px] text-mute transition-colors hover:text-fg"
            >
              {labels[id]}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 xl:ml-4">
          <LangToggle className="border border-line" activeClassName="bg-fg text-bg" />
          <Link
            to="/home"
            className="hidden items-center gap-1.5 bg-[var(--home-cream)] px-3.5 py-2 text-[13px] font-semibold text-[var(--home-ink)] transition-transform hover:-translate-y-px sm:inline-flex"
          >
            {copy.home}
          </Link>
          <Link
            to="/business"
            className="hidden items-center gap-1.5 border border-info/40 bg-[var(--biz-navy)] px-3.5 py-2 text-[13px] font-semibold text-info transition-colors hover:border-info sm:inline-flex"
          >
            {copy.business}
          </Link>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center border border-line text-fg xl:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={copy.menu}
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-line bg-bg/95 backdrop-blur-xl xl:hidden"
            aria-label="Sections"
          >
            <div className="flex flex-col px-5 py-3">
              {SECTIONS.map((id, i) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={() => setOpen(false)}
                  className="flex items-baseline gap-3 border-b border-line py-3 text-lg text-fg last:border-0"
                >
                  <span className="font-mono text-[11px] text-faint">0{i + 1}</span>
                  {labels[id]}
                </a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
                <Link to="/home" className="bg-[var(--home-cream)] px-3 py-3 text-center text-sm font-semibold text-[var(--home-ink)]">
                  {copy.home}
                </Link>
                <Link to="/business" className="border border-info/40 bg-[var(--biz-navy)] px-3 py-3 text-center text-sm font-semibold text-info">
                  {copy.business} <ArrowUpRight className="inline h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
