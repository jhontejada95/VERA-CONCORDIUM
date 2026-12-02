import '@fontsource-variable/fraunces';
import '@fontsource-variable/fraunces/wght-italic.css';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import { AlertCircle, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, ScanSearch } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { AgentCardDialog } from '@/components/shared/AgentCardDialog';
import { AgentCommercePanel } from '@/components/shared/AgentCommercePanel';
import { Dialog } from '@/components/shared/Dialog';
import { ImpactVaultPanel } from '@/components/shared/ImpactVaultPanel';
import { Markdown } from '@/components/shared/Markdown';
import {
  useAgentCard,
  useAgentStatus,
  useImpactTreasury,
  useRecentTelemetry,
  useScenarioConsole,
} from '@/hooks/useVera';
import { contractLabel, contractUrl } from '@/lib/format';
import { useViewMode } from '@/hooks/useViewMode';
import { recoveryLimit } from '@/data/status';
import { useCopy, useI18n } from '@/lib/i18n';
import { buildLocalizedMarkdown } from '@/lib/reportExport';
import type { HomeAirReading, ScenarioResponse } from '@/types/vera';
import { AdvisorPanel } from './AdvisorPanel';
import { AirCycleChart, clockTime } from './AirCycleChart';
import { AirOrb } from './AirOrb';
import { HOME_COPY } from './copy';
import { DevicePanel } from './DevicePanel';
import { HomeHeader } from './HomeHeader';
import { HomeHero, HomeTips, HonestNote, SensorCard } from './HomeView';
import { LineagePath } from './LineagePath';
import { ScenarioPicker } from './ScenarioPicker';
import { VerdictPanel } from './VerdictPanel';

const MODE_KEY = 'vera-home-mode';

const fade = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as const },
};

/** Everyday moments of the cycle: when the air was stuffiest and when it was fresh again. */
function airMoments(data: ScenarioResponse | null, lang: string): { worst: string; fresh: string } {
  const readings = (data?.scenario === 'home_air' ? data.readings : []) as readonly HomeAirReading[];
  if (!readings.length || data?.evaluation.status !== 'ELIGIBLE') return { worst: '—', fresh: '—' };
  const peak = readings.reduce((a, b) => (b.raw_signal > a.raw_signal ? b : a));
  const limit = recoveryLimit(data.evaluation);
  const fresh = readings.find((r) => r.seq > peak.seq && r.phase === 'recovery' && (limit === null || r.raw_signal <= limit));
  return { worst: clockTime(peak.timestamp, lang), fresh: clockTime(fresh?.timestamp, lang) };
}

function readDark(): boolean {
  try {
    return window.localStorage.getItem(MODE_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function HomeAppPage() {
  const c = useCopy(HOME_COPY);
  const [dark, setDark] = useState(readDark);
  const { status } = useAgentStatus();
  const agentCard = useAgentCard();
  const telemetry = useRecentTelemetry(12);
  const treasury = useImpactTreasury();
  const sc = useScenarioConsole('home_air');
  const [reportOpen, setReportOpen] = useState(false);
  const [view, setView] = useViewMode();
  const { lang } = useI18n();

  useEffect(() => {
    if (sc.settledAttempt) {
      void treasury.reload();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sc.settledAttempt?.at]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MODE_KEY, dark ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }, [dark]);

  const ev = sc.data?.evaluation;
  const headline = ev ? c.hero.headlines[ev.status] : c.hero.loading;
  const moments = useMemo(() => airMoments(sc.data, lang), [sc.data, lang]);

  return (
    <div className="world-home bg-paper-grain min-h-screen bg-bg font-body text-fg transition-colors duration-500" data-mode={dark ? 'dark' : 'light'}>
      <HomeHeader
        copy={c.header}
        status={status}
        dark={dark}
        onToggleDark={() => setDark((v) => !v)}
        onOpenAgentCard={() => void agentCard.show()}
        view={view}
        viewCopy={c.view}
        onViewChange={setView}
      />

      <main className="mx-auto max-w-[1280px] space-y-5 px-4 pb-16 pt-8 sm:px-6 lg:pt-12">
        {sc.error && (
          <div role="alert" className="flex items-center gap-2.5 rounded-2xl bg-[color-mix(in_oklab,var(--bad)_10%,transparent)] px-4 py-3 text-sm font-medium text-bad ring-1 ring-[color-mix(in_oklab,var(--bad)_30%,transparent)]">
            <AlertCircle className="h-4 w-4 shrink-0" /> {sc.error}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {view === 'product' ? (
            <motion.div key="product" {...fade} className="space-y-5">
              {/* ── Home View: the customer-facing app ── */}
              <section className="grid gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                  <HomeHero
                    copy={c.simple}
                    data={sc.data}
                    status={status}
                    settling={sc.settling}
                    attempts={sc.attempts}
                    settledAttempt={sc.settledAttempt}
                    onClaim={sc.settle}
                    onInspect={() => setView('audit')}
                  />
                </div>
                <div className="min-w-0 lg:col-span-4">
                  <AirOrb
                    copy={{ ...c.hero, orbUnit: c.simple.orbUnit, orbNone: c.simple.orbNone }}
                    evaluation={ev}
                    moments={{ worstLabel: c.simple.worst, worstAt: moments.worst, freshLabel: c.simple.fresh, freshAt: moments.fresh }}
                  />
                </div>
              </section>

              <AirCycleChart
                copy={c.chart}
                data={sc.data}
                simple={{ title: c.simple.chartTitle, subtitle: c.simple.chartSub, threshold: c.simple.freshZone, unit: c.simple.airIndex }}
              />

              <ImpactVaultPanel
                theme="home"
                treasury={treasury.data}
                split={sc.impactSplit}
                onChangeSplit={sc.setImpactSplit}
                settledResult={sc.settledAttempt?.result ?? null}
                status={status}
              />

              <div className="grid gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                  <HomeTips copy={c.simple} data={sc.data} />
                </div>
                <div className="min-w-0 lg:col-span-5">
                  <SensorCard copy={c.simple} data={sc.data} telemetry={telemetry.data} />
                </div>
              </div>

              <HonestNote copy={c.simple} />
            </motion.div>
          ) : (
            <motion.div key="audit" {...fade} className="space-y-5">
              {/* ── Audit / Judge Mode: every technical layer ── */}
              <div className="flex flex-col gap-3 rounded-[28px] bg-fg px-6 py-5 text-bg sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ScanSearch className="mt-0.5 h-5 w-5 shrink-0 text-acc" />
                  <div>
                    <div className="font-display text-lg font-semibold">{c.view.banner}</div>
                    <p className="text-[13.5px] leading-snug opacity-75">{c.view.bannerBody}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setView('product')}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-bg/10 px-4 py-2 text-[13px] font-semibold transition hover:bg-bg/20 sm:self-auto"
                >
                  <ArrowLeft className="h-4 w-4" /> {c.view.back}
                </button>
              </div>

              <section className="grid gap-5 lg:grid-cols-12">
                <div className="flex flex-col justify-between gap-10 rounded-[32px] bg-surface p-6 ring-1 ring-line sm:p-9 lg:col-span-8">
                  <div>
                    <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-acc">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping-soft absolute inset-0 rounded-full bg-acc" />
                        <span className="relative h-2 w-2 rounded-full bg-acc" />
                      </span>
                      {c.hero.eyebrow}
                    </div>
                    <AnimatePresence mode="wait">
                      <motion.h1
                        key={headline}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        className="mt-5 max-w-[17ch] font-display text-[clamp(2.3rem,5vw,4.1rem)] font-medium leading-[1.02] tracking-[-0.025em] text-balance"
                      >
                        {headline}
                      </motion.h1>
                    </AnimatePresence>
                  </div>
                  <ScenarioPicker copy={c.hero} value={sc.juryCase} disabled={sc.loading} onChange={sc.selectCase} />
                </div>
                <div className="min-w-0 lg:col-span-4">
                  <AirOrb copy={c.hero} evaluation={ev} />
                </div>
              </section>

              <VerdictPanel
                copy={c.verdict}
                data={sc.data}
                loading={sc.loading}
                status={status}
                settling={sc.settling}
                attempts={sc.attempts}
                canReplay={sc.canReplay}
                onSettle={sc.settle}
                onReplay={sc.replay}
              />

              <ImpactVaultPanel
                theme="home"
                treasury={treasury.data}
                split={sc.impactSplit}
                onChangeSplit={sc.setImpactSplit}
                settledResult={sc.settledAttempt?.result ?? null}
                status={status}
              />

              <AirCycleChart copy={c.chart} data={sc.data} />

              <LineagePath copy={c.lineage} lineage={sc.data?.lineage ?? []} evaluation={ev} />

              <div className="grid gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-5">
                  <DevicePanel copy={c.device} data={sc.data} telemetry={telemetry.data} telemetryError={telemetry.error} />
                </div>
                <div className="min-w-0 lg:col-span-7">
                  <AdvisorPanel copy={c.advisor} data={sc.data} status={status} onReadReport={() => setReportOpen(true)} />
                </div>
              </div>

              <AgentCommercePanel theme="home" scenario="home_air" />
            </motion.div>
          )}
        </AnimatePresence>

        <footer className="flex flex-col gap-6 rounded-[32px] bg-fg p-7 text-bg sm:p-9 lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-xl font-display text-xl leading-snug">{c.footer.scope}</p>
          {view === 'audit' ? (
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] opacity-60">{c.footer.contracts}</div>
              <div className="flex flex-wrap gap-2">
                {(['cis8004', 'cis8', 'evidence_registry', 'reward_pool', 'impact_treasury'] as const).map((key) => (
                  <a
                    key={key}
                    href={contractUrl(status?.contracts[key])}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-bg/10 px-3 py-1.5 font-mono text-[11.5px] transition hover:bg-bg/20"
                  >
                    {key} {contractLabel(status?.contracts[key])} <ArrowUpRight className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setView('audit')}
              className="inline-flex w-fit items-center gap-2 rounded-full bg-bg/10 px-4 py-2.5 text-[13.5px] font-semibold transition hover:bg-bg/20"
            >
              <BadgeCheck className="h-4 w-4 text-acc" /> {c.simple.seal} · {c.simple.inspect} <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </footer>
      </main>

      <AgentCardDialog
        open={agentCard.open}
        loading={agentCard.loading}
        error={agentCard.error}
        card={agentCard.card}
        onClose={agentCard.close}
        className="rounded-[28px]"
      />
      <Dialog
        open={reportOpen && Boolean(sc.data)}
        onClose={() => setReportOpen(false)}
        eyebrow={sc.data?.report.report_id}
        title={c.advisor.report}
        className="rounded-[28px]"
      >
        <Markdown source={sc.data ? buildLocalizedMarkdown(sc.data, lang) : ''} />
      </Dialog>
    </div>
  );
}

export default HomeAppPage;
