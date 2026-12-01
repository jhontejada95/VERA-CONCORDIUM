import { BookOpen, Check, Download, ImageDown, Sprout, X } from 'lucide-react';
import { checkDetailLabel, checkLabel, honestScopeLabel, mitigationLabel } from '@/data/vocabulary';
import { downloadText, stringifyValue } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { buildLocalizedMarkdown, buildLocalizedReportJson } from '@/lib/reportExport';
import { downloadHomeStoryImage } from '@/lib/storyCard';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, ScenarioResponse } from '@/types/vera';
import type { HomeCopy } from './copy';

interface AdvisorPanelProps {
  readonly copy: HomeCopy['advisor'];
  readonly data: ScenarioResponse | null;
  readonly status: AgentStatusResponse | null;
  readonly onReadReport: () => void;
}

function clip(value: unknown, max = 64): string {
  const text = stringifyValue(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function AdvisorPanel({ copy, data, status, onReadReport }: AdvisorPanelProps) {
  const { lang } = useI18n();
  const checks = data?.evaluation.checks ?? [];
  const actions = data?.report.mitigation_actions ?? [];
  const reportId = data?.report.report_id ?? 'vera-report';

  return (
    <section className="rounded-[32px] bg-surface p-6 ring-1 ring-line sm:p-9">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage text-acc">
          <Sprout className="h-5 w-5" />
        </span>
        <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight">{copy.title}</h2>
      </div>

      <h3 className="mt-7 text-[12px] font-semibold uppercase tracking-[0.14em] text-mute">{copy.rules}</h3>
      <ul className="mt-3 divide-y divide-line">
        {checks.map((c) => (
          <li key={c.name} className="flex items-start gap-3 py-3">
            <span
              className={cn(
                'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                c.passed ? 'bg-[color-mix(in_oklab,var(--ok)_14%,transparent)] text-ok' : 'bg-bad text-white'
              )}
            >
              {c.passed ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold text-fg">{checkLabel(c.name, lang)}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-mute">{checkDetailLabel(c, lang)}</div>
              <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5 font-mono text-[10.5px]">
                <span className="max-w-full truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-mute" title={stringifyValue(c.observed)}>
                  {copy.observed}: <span className="text-fg">{clip(c.observed)}</span>
                </span>
                <span className="max-w-full truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-mute" title={stringifyValue(c.expected)}>
                  {copy.expected}: <span className="text-fg">{clip(c.expected)}</span>
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {actions.length > 0 && (
        <>
          <h3 className="mt-7 text-[12px] font-semibold uppercase tracking-[0.14em] text-mute">{copy.steps}</h3>
          <ol className="mt-3 space-y-2">
            {actions.map((a, i) => (
              <li key={a} className="flex gap-3 rounded-2xl bg-sage/60 px-4 py-3 text-[14px] leading-relaxed text-fg">
                <span className="font-display text-lg font-semibold leading-6 text-acc">{i + 1}</span>
                {mitigationLabel(a, lang)}
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="mt-7 rounded-3xl bg-clay/60 p-5">
        <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-warn">{copy.scope}</div>
        <p className="mt-2 text-[13.5px] leading-relaxed text-fg">{honestScopeLabel('home_air', data?.report.honest_scope_notice_es, lang)}</p>
      </div>

      <div className="mt-6">
        <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-mute">{copy.report}</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!data}
            onClick={onReadReport}
            className="inline-flex items-center gap-2 rounded-full bg-fg px-4 py-2.5 text-[13px] font-semibold text-bg transition hover:opacity-90 disabled:opacity-50"
          >
            <BookOpen className="h-4 w-4" /> {copy.read}
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadHomeStoryImage(data, lang, status)}
            className="inline-flex items-center gap-2 rounded-full bg-sage px-4 py-2.5 text-[13px] font-semibold text-acc ring-1 ring-acc/30 transition hover:bg-acc hover:text-white disabled:opacity-50"
          >
            <ImageDown className="h-4 w-4" /> {lang === 'en' ? 'Story PNG (9:16)' : 'Historia PNG (9:16)'}
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadText(`${reportId}-${lang}.md`, buildLocalizedMarkdown(data, lang), 'text/markdown')}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold text-fg ring-1 ring-line-strong transition hover:bg-surface-2 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {copy.md}
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadText(`${reportId}-${lang}.json`, JSON.stringify(buildLocalizedReportJson(data, lang), null, 2), 'application/json')}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold text-fg ring-1 ring-line-strong transition hover:bg-surface-2 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {copy.json}
          </button>
        </div>
      </div>
    </section>
  );
}
