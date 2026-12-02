import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { AlertCircle, ArrowLeft, ScanSearch } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { AgentCardDialog } from '@/components/shared/AgentCardDialog';
import { AgentCommercePanel } from '@/components/shared/AgentCommercePanel';
import { Dialog } from '@/components/shared/Dialog';
import { ImpactVaultPanel } from '@/components/shared/ImpactVaultPanel';
import { Markdown } from '@/components/shared/Markdown';
import { useAgentCard, useAgentStatus, useImpactTreasury, useScenarioConsole } from '@/hooks/useVera';
import { useViewMode } from '@/hooks/useViewMode';
import { useCopy, useI18n } from '@/lib/i18n';
import { buildLocalizedMarkdown, openPrintableBusinessPdf } from '@/lib/reportExport';
import { BusinessHeader } from './BusinessHeader';
import { CaseTabs } from './CaseTabs';
import { ExecutiveSummary, IncentiveCard } from './ExecutiveView';
import { BUSINESS_COPY } from './copy';
import { KpiStrip } from './KpiStrip';
import { LineageInspector } from './LineageInspector';
import { ReportStudio } from './ReportStudio';
import { RuleMatrix } from './RuleMatrix';
import { VerdictBar } from './VerdictBar';
import { ZoneAnalytics } from './ZoneAnalytics';

const MODE_KEY = 'vera-business-mode';

const fade = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const },
};

function readPaper(): boolean {
  try {
    return window.localStorage.getItem(MODE_KEY) === 'light';
  } catch {
    return false;
  }
}

export function BusinessAppPage() {
  const { lang } = useI18n();
  const c = useCopy(BUSINESS_COPY);
  const [paper, setPaper] = useState(readPaper);
  const { status } = useAgentStatus();
  const agentCard = useAgentCard();
  const treasury = useImpactTreasury();
  const sc = useScenarioConsole('business');
  const [view, setView] = useViewMode();
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (sc.settledAttempt) {
      void treasury.reload();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sc.settledAttempt?.at]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MODE_KEY, paper ? 'light' : 'dark');
    } catch {
      /* ignore */
    }
  }, [paper]);

  const meta = sc.data?.metadata ?? {};
  const orgName = typeof meta.org_name === 'string' ? meta.org_name : null;
  const orgId = typeof meta.org_id === 'string' ? meta.org_id : null;

  return (
    <div className="world-business min-h-screen bg-bg font-body text-fg" data-mode={paper ? 'light' : 'dark'}>
      <BusinessHeader
        copy={c.header}
        status={status}
        orgName={orgName}
        orgId={orgId}
        paper={paper}
        onTogglePaper={() => setPaper((v) => !v)}
        onOpenAgentCard={() => void agentCard.show()}
        view={view}
        viewCopy={c.view}
        onViewChange={setView}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 pb-16 pt-6 sm:px-6">
        {sc.error && (
          <div role="alert" className="flex items-center gap-2.5 border border-bad/50 bg-[color-mix(in_oklab,var(--bad)_8%,transparent)] px-4 py-2.5 text-[13px] text-bad">
            <AlertCircle className="h-4 w-4 shrink-0" /> {sc.error}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {view === 'product' ? (
            <motion.div key="exec" {...fade} className="space-y-5">
              {/* ── Executive View: B2B SaaS face ── */}
              <section className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
                <ExecutiveSummary copy={c.exec} data={sc.data} status={status} orgName={orgName} onPreview={() => setReportOpen(true)} />
                <IncentiveCard
                  copy={c.exec}
                  data={sc.data}
                  settling={sc.settling}
                  attempts={sc.attempts}
                  settledAttempt={sc.settledAttempt}
                  onClaim={sc.settle}
                  onInspect={() => setView('audit')}
                />
              </section>

              <KpiStrip copy={c.kpis} data={sc.data} executive />

              <ImpactVaultPanel
                theme="business"
                treasury={treasury.data}
                split={sc.impactSplit}
                onChangeSplit={sc.setImpactSplit}
                settledResult={sc.settledAttempt?.result ?? null}
                status={status}
              />

              <ZoneAnalytics copy={c.zones} data={sc.data} executive={c.exec} />

              <AgentCommercePanel theme="business" scenario="business" />
            </motion.div>
          ) : (
            <motion.div key="audit" {...fade} className="space-y-5">
              {/* ── Audit / Judge Mode: full forensic console ── */}
              <div className="flex flex-col gap-3 border border-acc/40 bg-[color-mix(in_oklab,var(--acc)_7%,var(--surface))] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ScanSearch className="mt-0.5 h-4 w-4 shrink-0 text-acc" />
                  <div>
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-acc">{c.view.banner}</div>
                    <p className="mt-0.5 text-[13px] leading-snug text-mute">{c.view.bannerBody}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setView('product')}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start border border-line-strong px-3 py-1.5 text-[12.5px] font-medium text-fg transition-colors hover:border-fg sm:self-auto"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> {c.view.back}
                </button>
              </div>

              <CaseTabs copy={c.cases} value={sc.juryCase} disabled={sc.loading} onChange={sc.selectCase} />

              <VerdictBar
                copy={c.verdict}
                data={sc.data}
                loading={sc.loading}
                status={status}
                settling={sc.settling}
                attempts={sc.attempts}
                settledAttempt={sc.settledAttempt}
                canReplay={sc.canReplay}
                onSettle={sc.settle}
                onReplay={sc.replay}
              />

              <ImpactVaultPanel
                theme="business"
                treasury={treasury.data}
                split={sc.impactSplit}
                onChangeSplit={sc.setImpactSplit}
                settledResult={sc.settledAttempt?.result ?? null}
                status={status}
              />

              <KpiStrip copy={c.kpis} data={sc.data} />

              <ZoneAnalytics copy={c.zones} data={sc.data} />

              <LineageInspector copy={c.lineage} lineage={sc.data?.lineage ?? []} evaluation={sc.data?.evaluation} />

              <RuleMatrix copy={c.rules} checks={sc.data?.evaluation.checks ?? []} />

              <ReportStudio copy={c.report} data={sc.data} status={status} />

              <AgentCommercePanel theme="business" scenario="business" />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Dialog
        open={reportOpen && Boolean(sc.data)}
        onClose={() => setReportOpen(false)}
        eyebrow={sc.data?.report.report_id}
        title={c.exec.reportTitle}
      >
        {sc.data && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-end gap-2 border-b border-line pb-3">
              <button
                type="button"
                onClick={() => sc.data && openPrintableBusinessPdf(sc.data, lang, status)}
                className="inline-flex items-center gap-2 bg-acc px-3.5 py-2 text-[12.5px] font-semibold text-acc-ink transition-opacity hover:opacity-90"
              >
                {lang === 'en' ? 'Download Executive PDF' : 'Descargar PDF Ejecutivo'}
              </button>
            </div>
            <Markdown source={buildLocalizedMarkdown(sc.data, lang)} />
          </div>
        )}
      </Dialog>

      <AgentCardDialog
        open={agentCard.open}
        loading={agentCard.loading}
        error={agentCard.error}
        card={agentCard.card}
        onClose={agentCard.close}
      />
    </div>
  );
}

export default BusinessAppPage;
