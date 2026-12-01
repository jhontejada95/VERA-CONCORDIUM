import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router';
import { VeraMark } from '@/components/shared/VeraMark';
import { API_PATHS } from '@/lib/api';
import { buildApiUrl, frontendEnv } from '@/lib/env';
import { GITHUB_REPO_URL } from '@/lib/format';
import type { LandingCopy } from './copy';

interface FinalCtaProps {
  readonly copy: LandingCopy['final'];
  readonly footer: LandingCopy['footer'];
}

export function FinalCta({ copy, footer }: FinalCtaProps) {
  const links = [
    { label: footer.github, href: GITHUB_REPO_URL },
    { label: footer.card, href: buildApiUrl(API_PATHS.agentCard) },
    { label: footer.api, href: buildApiUrl('/docs') },
    { label: footer.explorer, href: frontendEnv.explorerBaseUrl },
  ];
  return (
    <>
      <section className="relative overflow-hidden border-t border-line bg-bg">
        <div className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
          <h2 className="font-display text-[clamp(3rem,10vw,9.5rem)] font-medium leading-[0.85] tracking-[-0.05em]">
            {copy.title}
          </h2>
          <div className="mt-10 grid gap-10 lg:grid-cols-12">
            <p className="max-w-md text-[17px] leading-relaxed text-mute lg:col-span-5">{copy.body}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              <Link
                to="/home"
                className="group flex items-center justify-between bg-[var(--home-cream)] px-6 py-6 text-lg font-semibold text-[var(--home-ink)] transition-transform hover:-translate-y-1"
              >
                {copy.home}
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/business"
                className="group flex items-center justify-between border border-info/45 bg-[var(--biz-navy)] px-6 py-6 text-lg font-semibold text-fg transition-transform hover:-translate-y-1 hover:border-info"
              >
                {copy.business}
                <ArrowRight className="h-5 w-5 text-info transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </div>
      </section>
      <footer className="border-t border-line bg-bg">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-5 py-10 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <VeraMark className="h-8 w-8 text-fg" />
            <div>
              <div className="font-display text-sm font-semibold tracking-[0.18em]">VERA</div>
              <div className="text-[12px] text-mute">{footer.tagline}</div>
            </div>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[13px] text-mute transition-colors hover:text-fg"
              >
                {l.label} <ArrowUpRight className="h-3 w-3" />
              </a>
            ))}
          </nav>
          <div className="font-mono text-[11px] text-faint">{footer.built}</div>
        </div>
      </footer>
    </>
  );
}
