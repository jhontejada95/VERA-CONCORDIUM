import { ArrowLeft, ArrowUpRight, BadgeCheck, ChevronDown, House, Moon, ScanSearch, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { LangToggle } from '@/components/shared/LangToggle';
import { VeraMark } from '@/components/shared/VeraMark';
import { ViewSwitch } from '@/components/shared/ViewSwitch';
import type { ViewMode } from '@/hooks/useViewMode';
import { cn } from '@/lib/utils';
import { contractLabel, contractUrl } from '@/lib/format';
import type { AgentStatusResponse } from '@/types/vera';
import type { HomeCopy } from './copy';

interface HomeHeaderProps {
  readonly copy: HomeCopy['header'];
  readonly status: AgentStatusResponse | null;
  readonly dark: boolean;
  readonly onToggleDark: () => void;
  readonly onOpenAgentCard: () => void;
  readonly view: ViewMode;
  readonly viewCopy: HomeCopy['view'];
  readonly onViewChange: (next: ViewMode) => void;
}

const CONTRACTS = [
  ['cis8004', 'CIS-8004 registry'],
  ['cis8', 'CIS-8 keys'],
  ['evidence_registry', 'evidence_registry'],
  ['reward_pool', 'reward_pool'],
] as const;

export function HomeHeader({ copy, status, dark, onToggleDark, onOpenAgentCard, view, viewCopy, onViewChange }: HomeHeaderProps) {
  const audit = view === 'audit';
  const switcher = (id: string, className?: string) => (
    <ViewSwitch
      id={id}
      value={view}
      onChange={onViewChange}
      ariaLabel={viewCopy.label}
      options={[
        { value: 'product', label: viewCopy.home, icon: House },
        { value: 'audit', label: viewCopy.audit, icon: ScanSearch },
      ]}
      className={cn('rounded-full bg-surface-2 p-1 ring-1 ring-line', className)}
      itemClassName="rounded-full px-3.5 py-1.5 text-[13px] font-semibold"
      pillClassName="rounded-full bg-fg shadow-sm"
      activeTextClassName="text-bg"
    />
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-medium text-mute transition-colors hover:bg-surface hover:text-fg"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">{copy.back}</span>
        </Link>
        <div className="flex items-center gap-2.5">
          <span className="hidden h-9 w-9 items-center justify-center rounded-2xl bg-fg text-bg sm:flex">
            <VeraMark className="h-5 w-5" />
          </span>
          <span className="whitespace-nowrap font-display text-lg font-semibold tracking-tight sm:text-xl">
            VERA <span className="font-normal italic text-acc">Home</span>
          </span>
        </div>

        {switcher('home-desktop', 'mx-auto hidden md:inline-flex')}

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 md:ml-0">
          {audit && (
          <button
            type="button"
            onClick={onOpenAgentCard}
            className="hidden items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-acc shadow-sm ring-1 ring-line transition hover:ring-acc md:inline-flex"
          >
            <BadgeCheck className="h-4 w-4" /> {copy.verified}
          </button>
          )}

          {audit && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-mute ring-1 ring-line transition hover:text-fg"
            >
              {copy.contracts} <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-11 w-72 overflow-hidden rounded-2xl bg-surface p-1.5 shadow-xl ring-1 ring-line">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAgentCard();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-acc hover:bg-surface-2 md:hidden"
                >
                  <BadgeCheck className="h-4 w-4" /> Agent Card (CIS-8004)
                </button>
                {CONTRACTS.map(([key, label]) => (
                  <a
                    key={key}
                    href={contractUrl(status?.contracts[key])}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] text-fg hover:bg-surface-2"
                  >
                    <span>{label}</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-mute">
                      {contractLabel(status?.contracts[key])} <ArrowUpRight className="h-3 w-3" />
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>
          )}

          <LangToggle className="rounded-full p-0.5 ring-1 ring-line" itemClassName="rounded-full" activeClassName="bg-fg text-bg" />

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={dark ? copy.light : copy.dark}
            title={dark ? copy.light : copy.dark}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-mute ring-1 ring-line transition hover:text-fg"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <Link
            to="/business"
            className="hidden items-center gap-1 rounded-full bg-fg px-3.5 py-1.5 text-[13px] font-semibold text-bg transition hover:opacity-90 lg:inline-flex"
          >
            {copy.business} <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
      <div className="border-t border-line/70 px-4 py-2 md:hidden">{switcher('home-mobile', 'flex w-full')}</div>
    </header>
  );
}
