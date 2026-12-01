import { ArrowDown, ArrowUpRight, ScanLine } from 'lucide-react';
import { CopyHash } from '@/components/shared/CopyHash';
import { Reveal } from '@/components/shared/Reveal';
import { contractLabel, contractUrl } from '@/lib/format';
import type { AgentStatusResponse } from '@/types/vera';
import type { LandingCopy } from './copy';

interface UnderTheHoodProps {
  readonly copy: LandingCopy['hood'];
  readonly status: AgentStatusResponse | null;
  readonly onOpenAgentCard: () => void;
}

const CONTRACT_KEYS = ['cis8004', 'cis8', 'evidence_registry', 'reward_pool'] as const;

/** The hinge of the landing: commercial story above, auditor & developer depth below. */
export function UnderTheHood({ copy, status, onOpenAgentCard }: UnderTheHoodProps) {
  return (
    <section id="under-the-hood" className="relative overflow-hidden border-t border-line-strong bg-bg">
      <div className="bg-blueprint absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden />
      {/* cut-line: the page "opens" here */}
      <div className="relative flex items-center gap-4 overflow-hidden border-b border-line px-5 py-2 font-mono text-[10px] uppercase tracking-[0.3em] text-faint sm:px-8" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="flex shrink-0 items-center gap-4">
            <span className="h-px w-10 bg-line-strong" /> {copy.kicker}
          </span>
        ))}
      </div>

      <div className="relative mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-12">
          <Reveal className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 border border-info/40 px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.18em] text-info">
              <span className="h-1.5 w-1.5 rotate-45 bg-info" /> {copy.powered}
            </div>
            <h2 className="mt-6 font-display text-[clamp(2.6rem,6vw,5.4rem)] font-medium leading-[0.92] tracking-[-0.045em] text-balance">
              <span className="block font-mono text-[0.28em] font-normal uppercase tracking-[0.24em] text-acc">{copy.kicker}</span>
              {copy.title}
            </h2>
            <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-mute">{copy.lede}</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onOpenAgentCard}
                className="group inline-flex items-center justify-between gap-6 bg-acc px-5 py-3.5 text-[14px] font-semibold text-acc-ink transition-transform hover:-translate-y-0.5"
              >
                <span className="inline-flex items-center gap-2">
                  <ScanLine className="h-4 w-4" /> {copy.agentCard}
                </span>
              </button>
              <a
                href={contractUrl(status?.contracts.cis8004)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between gap-6 border border-line-strong px-5 py-3.5 text-[14px] font-semibold text-fg transition-colors hover:border-info"
              >
                {copy.explorer} <ArrowUpRight className="h-4 w-4 text-info" />
              </a>
            </div>
          </Reveal>

          <Reveal delay={0.1} className="lg:col-span-5">
            <div className="border border-line bg-surface/80 backdrop-blur">
              <div className="border-b border-line px-5 py-3 font-mono text-[10px] uppercase tracking-[0.18em] text-faint">{copy.contracts}</div>
              <ul className="divide-y divide-line">
                {CONTRACT_KEYS.map((key) => (
                  <li key={key}>
                    <a
                      href={contractUrl(status?.contracts[key])}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-4 px-5 py-3.5 font-mono text-[12.5px] transition-colors hover:bg-bg-2"
                    >
                      <span className="text-fg">{key}</span>
                      <span className="inline-flex items-center gap-2 text-acc tnum">
                        {contractLabel(status?.contracts[key])} <ArrowUpRight className="h-3.5 w-3.5 text-mute" />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <div className="space-y-2 border-t border-line px-5 py-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">{copy.live}</div>
                <CopyHash label="home_air" value={status?.policy_hashes.home_air} className="text-info" />
                <CopyHash label="business" value={status?.policy_hashes.business} className="text-info" />
              </div>
            </div>
          </Reveal>
        </div>
        <div className="mt-16 flex justify-center text-faint" aria-hidden>
          <ArrowDown className="h-5 w-5 animate-bounce" />
        </div>
      </div>
    </section>
  );
}
