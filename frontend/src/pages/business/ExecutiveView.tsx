import { ArrowRight, BadgeCheck, Check, Eye, FileText, Loader2, ShieldCheck, TriangleAlert, Wallet } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { statusTone, TONE_BG, TONE_TEXT } from '@/data/status';
import type { SettlementAttempt } from '@/hooks/useVera';
import { downloadText } from '@/lib/format';
import { useI18n, type Lang } from '@/lib/i18n';
import { buildLocalizedMarkdown, buildLocalizedReportJson, openPrintableBusinessPdf } from '@/lib/reportExport';
import { cn } from '@/lib/utils';
import type { AgentStatusResponse, ScenarioResponse } from '@/types/vera';
import type { BusinessCopy } from './copy';

type Exec = BusinessCopy['exec'];

/* ───────── Executive summary ───────── */

interface ExecutiveSummaryProps {
  readonly copy: Exec;
  readonly data: ScenarioResponse | null;
  readonly status: AgentStatusResponse | null;
  readonly orgName: string | null;
  readonly onPreview: () => void;
}

export function ExecutiveSummary({ copy, data, status, orgName, onPreview }: ExecutiveSummaryProps) {
  const { lang } = useI18n();
  const [reportLang, setReportLang] = useState<Lang>(lang);
  useEffect(() => setReportLang(lang), [lang]);

  const ev = data?.evaluation;
  const tone = statusTone(ev?.status);
  const st = ev ? copy.status[ev.status] : null;
  const id = data?.report.report_id ?? 'vera-esg-report';

  return (
    <div className="relative flex h-full flex-col justify-between gap-8 border border-line bg-surface p-6 sm:p-8">
      <span className={cn('absolute left-0 top-0 h-full w-1', ev ? TONE_BG[tone] : 'bg-line')} aria-hidden />
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-mute">
          <span className="font-medium uppercase tracking-[0.14em]">{copy.eyebrow}</span>
          {orgName && (
            <>
              <span className="h-3 w-px bg-line-strong" />
              <span className="text-fg">{orgName}</span>
            </>
          )}
        </div>
        <h1 className="mt-4 text-[clamp(1.8rem,3.4vw,2.7rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-balance">{copy.title}</h1>

        <AnimatePresence mode="wait">
          <motion.div
            key={ev?.status ?? 'loading'}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5"
          >
            <span className={cn('inline-flex w-fit shrink-0 items-center gap-2 border px-3 py-1.5 text-[14px] font-semibold', st ? cn(TONE_TEXT[tone], 'border-current') : 'border-line text-mute')}>
              <span className={cn('h-2 w-2', ev ? TONE_BG[tone] : 'bg-line-strong')} />
              {st?.word ?? copy.loading}
            </span>
            {st && <p className="max-w-xl text-[15px] leading-relaxed text-mute">{st.body}</p>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="space-y-5">
        <div className="flex flex-wrap items-stretch gap-2">
          <div className="flex items-stretch">
            <button
              type="button"
              disabled={!data}
              onClick={() => data && openPrintableBusinessPdf(data, reportLang, status)}
              className="inline-flex items-center gap-2.5 bg-acc px-5 py-3 text-[14px] font-semibold text-acc-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <FileText className="h-4 w-4" /> {copy.download} <span className="font-mono text-[12px] opacity-85">PDF</span>
            </button>
            <button
              type="button"
              disabled={!data}
              aria-label={`${copy.download} ${copy.md}`}
              onClick={() => data && downloadText(`${id}-${reportLang}.md`, buildLocalizedMarkdown(data, reportLang), 'text/markdown')}
              className="inline-flex items-center border-l border-acc-ink/20 bg-acc px-3.5 py-3 font-mono text-[12px] font-semibold text-acc-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {copy.md}
            </button>
            <button
              type="button"
              disabled={!data}
              aria-label={`${copy.download} ${copy.json}`}
              onClick={() => data && downloadText(`${id}-${reportLang}.json`, JSON.stringify(buildLocalizedReportJson(data, reportLang), null, 2), 'application/json')}
              className="inline-flex items-center border-l border-acc-ink/20 bg-acc px-3.5 py-3 font-mono text-[12px] font-semibold text-acc-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {copy.json}
            </button>
          </div>
          <div className="inline-flex items-center border border-line-strong font-mono text-[11px]">
            {(['en', 'es'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setReportLang(l)}
                className={cn(
                  'h-full px-2.5 uppercase transition-colors',
                  reportLang === l ? 'bg-fg text-bg font-semibold' : 'text-mute hover:text-fg'
                )}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!data}
            onClick={onPreview}
            className="inline-flex items-center gap-2 border border-line-strong px-4 py-3 text-[14px] font-medium text-fg transition-colors hover:border-fg disabled:opacity-40"
          >
            <Eye className="h-4 w-4" /> {copy.preview}
          </button>
        </div>
        <div className="flex items-start gap-2.5 border-t border-line pt-4 text-[12.5px] leading-snug text-mute">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
          <p>
            <span className="font-semibold text-warn">{copy.synthetic}.</span> {copy.syntheticNote}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ───────── Incentive card ───────── */

interface IncentiveCardProps {
  readonly copy: Exec;
  readonly data: ScenarioResponse | null;
  readonly settling: 'settle' | 'replay' | null;
  readonly attempts: readonly SettlementAttempt[];
  readonly settledAttempt: SettlementAttempt | null;
  readonly onClaim: () => void;
  readonly onInspect: () => void;
}

export function IncentiveCard({ copy, data, settling, attempts, settledAttempt, onClaim, onInspect }: IncentiveCardProps) {
  const ev = data?.evaluation;
  const eligible = Boolean(ev?.payout_eligible);
  const released = Boolean(settledAttempt);
  const refused = !released && attempts.length > 0;
  const title = released ? copy.released : eligible ? copy.ready : copy.hold;
  const body = released ? copy.releasedBody : refused ? copy.refused : eligible ? copy.readyBody : ev ? copy.status[ev.status].body : '';

  return (
    <div className="flex h-full flex-col justify-between gap-8 border border-line bg-bg-2 p-6 sm:p-8">
      <div>
        <div className="flex items-center justify-between">
          <span className={cn('flex h-11 w-11 items-center justify-center border', released || eligible ? 'border-ok/50 text-ok' : 'border-line-strong text-mute')}>
            {released ? <Check className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">CCD</span>
        </div>
        <div className={cn('mt-6 text-[clamp(1.5rem,2.4vw,1.9rem)] font-semibold leading-tight tracking-[-0.02em]', released || eligible ? 'text-fg' : 'text-mute')}>
          {title}
        </div>
        <p className="mt-2 text-[14px] leading-relaxed text-mute">{body}</p>
      </div>

      <div className="space-y-4">
        {!released && (
          <button
            type="button"
            onClick={onClaim}
            disabled={!eligible || settling !== null}
            className="inline-flex w-full items-center justify-center gap-2 bg-fg px-5 py-3.5 text-[14px] font-semibold text-bg transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            {settling ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {settling ? copy.claiming : copy.claim}
          </button>
        )}
        <button
          type="button"
          onClick={onInspect}
          className="group flex w-full items-center justify-between gap-3 border-t border-line pt-4 text-left text-[13px]"
        >
          <span className="inline-flex items-center gap-2 font-medium text-ok">
            <BadgeCheck className="h-4 w-4" /> {copy.seal}
          </span>
          <span className="inline-flex items-center gap-1 text-mute transition-colors group-hover:text-fg">
            {copy.inspect} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>
      </div>
    </div>
  );
}
