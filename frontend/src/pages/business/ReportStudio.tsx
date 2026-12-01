import { Download, FileText, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { JsonView } from '@/components/shared/JsonView';
import { Markdown } from '@/components/shared/Markdown';
import { honestScopeLabel, mitigationLabel } from '@/data/vocabulary';
import { downloadText } from '@/lib/format';
import { useI18n, type Lang } from '@/lib/i18n';
import { buildLocalizedMarkdown, buildLocalizedReportJson, openPrintableBusinessPdf } from '@/lib/reportExport';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, ScenarioResponse } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface ReportStudioProps {
  readonly copy: BusinessCopy['report'];
  readonly data: ScenarioResponse | null;
  readonly status: AgentStatusResponse | null;
}

type Tab = 'preview' | 'raw' | 'json';

export function ReportStudio({ copy, data, status }: ReportStudioProps) {
  const { lang } = useI18n();
  const [reportLang, setReportLang] = useState<Lang>(lang);
  useEffect(() => setReportLang(lang), [lang]);
  const [tab, setTab] = useState<Tab>('preview');
  const id = data?.report.report_id ?? 'vera-esg-report';
  const markdownText = data ? buildLocalizedMarkdown(data, reportLang) : '';
  const localizedJson = data ? buildLocalizedReportJson(data, reportLang) : null;
  const tabs: { id: Tab; label: string }[] = [
    { id: 'preview', label: copy.preview },
    { id: 'raw', label: copy.raw },
    { id: 'json', label: copy.json },
  ];

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight">{copy.title}</h2>
            <div className="font-mono text-[10.5px] text-faint">{id}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex border border-line font-mono text-[11px]">
              {(['en', 'es'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setReportLang(l)}
                  className={cn('px-2.5 py-1.5 uppercase transition-colors', reportLang === l ? 'bg-acc font-semibold text-acc-ink' : 'text-mute hover:text-fg')}
                >
                  {l}
                </button>
              ))}
            </div>
            <div role="tablist" className="flex border border-line">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn('px-3 py-1.5 text-[12px] transition-colors', tab === t.id ? 'bg-fg text-bg' : 'text-mute hover:text-fg')}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="scrollbar-thin max-h-[560px] overflow-auto p-6">
          {!data && <p className="text-sm text-faint">···</p>}
          {data && tab === 'preview' && (
            <article className="mx-auto max-w-2xl border border-line bg-bg-2 p-6 shadow-[0_30px_60px_-40px_rgba(0,0,0,0.6)] sm:p-8">
              <Markdown source={markdownText} />
            </article>
          )}
          {data && tab === 'raw' && (
            <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-mute">{markdownText}</pre>
          )}
          {data && tab === 'json' && localizedJson && <JsonView value={localizedJson} />}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3">
          <button
            type="button"
            disabled={!data}
            onClick={() => data && openPrintableBusinessPdf(data, reportLang, status)}
            className="inline-flex items-center gap-2 bg-acc px-3.5 py-2 text-[12.5px] font-semibold text-acc-ink transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <FileText className="h-3.5 w-3.5" /> {lang === 'en' ? 'Download PDF' : 'Descargar PDF'} ({reportLang.toUpperCase()})
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadText(`${id}-${reportLang}.md`, markdownText, 'text/markdown')}
            className="inline-flex items-center gap-2 border border-line-strong px-3.5 py-2 text-[12.5px] font-semibold text-fg transition-colors hover:border-fg disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> {copy.md}
          </button>
          <button
            type="button"
            disabled={!data || !localizedJson}
            onClick={() => data && localizedJson && downloadText(`${id}-${reportLang}.json`, JSON.stringify(localizedJson, null, 2), 'application/json')}
            className="inline-flex items-center gap-2 border border-line-strong px-3.5 py-2 text-[12.5px] font-semibold text-fg transition-colors hover:border-fg disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> {copy.jsonDl}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div className="border border-warn/40 bg-[color-mix(in_oklab,var(--warn)_6%,var(--surface))] p-5">
          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-warn">
            <ShieldAlert className="h-4 w-4" /> {copy.scope}
          </div>
          <p className="mt-3 text-[13.5px] leading-relaxed text-fg">{honestScopeLabel('business', data?.report.honest_scope_notice_es, lang)}</p>
          <div className="mt-4 flex flex-wrap gap-1.5 font-mono text-[10.5px]">
            <span className="border border-warn/40 px-1.5 py-0.5 text-warn">is_synthetic: {String(data?.report.is_synthetic ?? true)}</span>
            <span className="border border-line-strong px-1.5 py-0.5 text-mute">{data?.report.source_classification ?? 'synthetic_declared'}</span>
          </div>
        </div>
        {data && data.report.mitigation_actions.length > 0 && (
          <div className="border border-line bg-surface p-5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-mute">{copy.mitigation}</div>
            <ol className="mt-3 space-y-2.5">
              {data.report.mitigation_actions.map((a, i) => (
                <li key={a} className="grid grid-cols-[1.5rem_1fr] gap-2 text-[13px] leading-relaxed text-fg">
                  <span className="font-mono text-[11px] text-acc tnum">{String(i + 1).padStart(2, '0')}</span>
                  {mitigationLabel(a, lang)}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
