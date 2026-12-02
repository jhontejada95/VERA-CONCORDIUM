import { ArrowUpRight } from 'lucide-react';
import { CopyHash } from '@/components/shared/CopyHash';
import { Reveal } from '@/components/shared/Reveal';
import { accountUrl, contractLabel, contractUrl } from '@/lib/format';
import type { AgentStatusResponse } from '@/types/vera';
import type { LandingCopy } from './copy';

interface ConcordiumStackProps {
  readonly copy: LandingCopy['stack'];
  readonly status: AgentStatusResponse | null;
}

type ContractKey = keyof AgentStatusResponse['contracts'];

function isContractKey(key: string): key is ContractKey {
  return (
    key === 'cis8004' ||
    key === 'cis8' ||
    key === 'evidence_registry' ||
    key === 'reward_pool' ||
    key === 'impact_treasury'
  );
}

export function ConcordiumStack({ copy, status }: ConcordiumStackProps) {
  return (
    <section id="concordium" className="relative overflow-hidden border-t border-line bg-bg">
      <div className="bg-blueprint absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" aria-hidden />
      <div className="relative mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="max-w-3xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-acc">{copy.kicker}</div>
          <h2 className="mt-5 font-display text-[clamp(2.2rem,4.6vw,4rem)] font-medium leading-[0.98] tracking-[-0.035em] text-balance">
            {copy.title}
          </h2>
        </div>

        <div className="relative mt-16">
          {/* vertical bus */}
          <div className="absolute bottom-6 left-[11px] top-6 w-px bg-gradient-to-b from-info via-acc to-acc sm:left-[15px]" aria-hidden />
          <ol className="space-y-3">
            {copy.rows.map((row, i) => {
              const ref = isContractKey(row.key) ? status?.contracts[row.key] : undefined;
              return (
                <Reveal as="li" key={`${row.key}-${i}`} delay={i * 0.06} className="relative pl-10 sm:pl-14">
                  <span className="absolute left-[5px] top-8 h-[13px] w-[13px] rotate-45 border border-acc bg-bg sm:left-[9px]" aria-hidden />
                  <div className="group grid gap-4 border border-line bg-surface/80 p-5 backdrop-blur transition-colors hover:border-line-strong sm:p-7 lg:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1.4fr)_auto] lg:items-center lg:gap-8">
                    <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-faint">
                      L{i + 1} · {row.layer}
                    </div>
                    <div className="font-display text-2xl font-medium tracking-tight text-fg sm:text-[28px]">{row.name}</div>
                    <p className="text-[14.5px] leading-relaxed text-mute">{row.body}</p>
                    <a
                      href={contractUrl(ref)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-between gap-4 border border-line-strong px-3.5 py-2.5 font-mono text-[12px] text-info transition-colors hover:border-info lg:min-w-[10.5rem]"
                    >
                      <span className="tnum">{contractLabel(ref)}</span>
                      <span className="inline-flex items-center gap-1 text-mute group-hover:text-fg">
                        {copy.explorer} <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </a>
                  </div>
                </Reveal>
              );
            })}
          </ol>
        </div>

        <div className="mt-10 grid gap-px overflow-hidden border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-bg-2 p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{copy.account}</div>
            <a
              href={accountUrl(status?.concordium_agent_account)}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block truncate font-mono text-[12px] text-fg hover:text-info"
              title={status?.concordium_agent_account}
            >
              {status?.concordium_agent_account ?? '—'}
            </a>
          </div>
          <div className="bg-bg-2 p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{copy.cardHash}</div>
            <CopyHash value={status?.agent_card_hash} className="mt-2 text-info" />
          </div>
          <div className="bg-bg-2 p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{copy.network}</div>
            <div className="mt-2 font-mono text-[12px] text-fg">ccd:{status?.concordium_network ?? 'testnet'}</div>
          </div>
          <div className="bg-bg-2 p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{copy.mode}</div>
            <div className="mt-2 font-mono text-[12px] text-warn">{status?.mode ?? '—'}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
