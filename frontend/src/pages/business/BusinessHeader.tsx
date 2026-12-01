import { ArrowLeft, ArrowUpRight, FileText, LayoutDashboard, ScanSearch, ShieldCheck, TerminalSquare } from 'lucide-react';
import { Link } from 'react-router';
import { CopyHash } from '@/components/shared/CopyHash';
import { LangToggle } from '@/components/shared/LangToggle';
import { VeraMark } from '@/components/shared/VeraMark';
import { ViewSwitch } from '@/components/shared/ViewSwitch';
import type { ViewMode } from '@/hooks/useViewMode';
import { contractLabel, contractUrl } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface BusinessHeaderProps {
  readonly copy: BusinessCopy['header'];
  readonly status: AgentStatusResponse | null;
  readonly orgName: string | null;
  readonly orgId: string | null;
  readonly paper: boolean;
  readonly onTogglePaper: () => void;
  readonly onOpenAgentCard: () => void;
  readonly view: ViewMode;
  readonly viewCopy: BusinessCopy['view'];
  readonly onViewChange: (next: ViewMode) => void;
}

const KEYS = ['cis8004', 'cis8', 'evidence_registry', 'reward_pool'] as const;

export function BusinessHeader({ copy, status, orgName, orgId, paper, onTogglePaper, onOpenAgentCard, view, viewCopy, onViewChange }: BusinessHeaderProps) {
  const audit = view === 'audit';
  const switcher = (id: string, className?: string) => (
    <ViewSwitch
      id={id}
      value={view}
      onChange={onViewChange}
      ariaLabel={viewCopy.label}
      options={[
        { value: 'product', label: viewCopy.exec, icon: LayoutDashboard },
        { value: 'audit', label: viewCopy.audit, icon: ScanSearch },
      ]}
      className={cn('h-8 border border-line p-0.5', className)}
      itemClassName="h-full px-3 text-[12px] font-medium"
      pillClassName="bg-fg"
      activeTextClassName="text-bg"
    />
  );
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="inline-flex h-8 items-center gap-1.5 border border-line px-2.5 text-[12px] text-mute transition-colors hover:border-line-strong hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{copy.back}</span>
        </Link>
        <div className="flex items-center gap-2.5">
          <VeraMark className="h-6 w-6 text-fg" />
          <div className="leading-tight">
            <div className="text-[14px] font-semibold tracking-tight">{copy.product}</div>
            <div className="hidden text-[11px] text-mute sm:block">{copy.subtitle}</div>
          </div>
        </div>
        {orgName && audit && (
          <div className="ml-4 hidden border-l border-line pl-4 leading-tight xl:block">
            <div className="text-[12.5px] text-fg">{orgName}</div>
            <div className="font-mono text-[10.5px] text-mute">{orgId}</div>
          </div>
        )}
        {switcher('biz-desktop', 'mx-auto hidden md:inline-flex')}
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {audit && (
          <button
            type="button"
            onClick={onOpenAgentCard}
            className="hidden h-8 items-center gap-1.5 border border-ok/40 px-2.5 text-[12px] font-medium text-ok transition-colors hover:border-ok md:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> {copy.verified}
          </button>
          )}
          <LangToggle className="h-8 border border-line" itemClassName="h-full" activeClassName="bg-fg text-bg" />
          <button
            type="button"
            onClick={onTogglePaper}
            aria-label={paper ? copy.terminal : copy.paper}
            title={paper ? copy.terminal : copy.paper}
            className="inline-flex h-8 w-8 items-center justify-center border border-line text-mute transition-colors hover:text-fg"
          >
            {paper ? <TerminalSquare className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
          </button>
          <Link
            to="/home"
            className="hidden h-8 items-center gap-1 border border-line px-2.5 text-[12px] text-mute transition-colors hover:border-line-strong hover:text-fg lg:inline-flex"
          >
            {copy.home} <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
      <div className="border-t border-line px-4 py-1.5 md:hidden">{switcher('biz-mobile', 'flex w-full')}</div>
      {audit && (
      <div className="border-t border-line bg-bg-2">
        <div className="scrollbar-thin mx-auto flex max-w-[1440px] items-center gap-5 overflow-x-auto px-4 py-1.5 font-mono text-[11px] sm:px-6">
          <span className="flex shrink-0 items-center gap-2">
            <span className="text-faint">{copy.policy}</span>
            <CopyHash value={status?.policy_hashes.business} className="text-acc" head={12} tail={8} />
          </span>
          <span className="h-3 w-px shrink-0 bg-line-strong" />
          {KEYS.map((key) => (
            <a
              key={key}
              href={contractUrl(status?.contracts[key])}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 text-mute transition-colors hover:text-fg"
            >
              {copy.contracts[key]} <span className="text-fg tnum">{contractLabel(status?.contracts[key])}</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          ))}
          <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-4">
            <span className={cn('h-1.5 w-1.5', status?.agent_active ? 'bg-ok' : 'bg-warn')} />
            <span className="text-mute">ccd:{status?.concordium_network ?? '—'}</span>
            <span className="text-warn">{status?.mode ?? ''}</span>
          </span>
        </div>
      </div>
      )}
    </header>
  );
}
