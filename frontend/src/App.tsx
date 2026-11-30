import { AlertCircle } from 'lucide-react';
import { AgentCardModal } from '@/components/AgentCardModal';
import { AgentDecisionPanel } from '@/components/AgentDecisionPanel';
import { AttestationGraphExplorer } from '@/components/AttestationGraphExplorer';
import { IdentityBanner } from '@/components/IdentityBanner';
import { KpiGrid } from '@/components/KpiGrid';
import { Navbar } from '@/components/Navbar';
import { ScenarioControls } from '@/components/ScenarioControls';
import { TelemetryChart } from '@/components/TelemetryChart';
import { useVeraDashboard } from '@/hooks/useVeraDashboard';

export function App() {
  const {
    scenario,
    juryCase,
    agentStatus,
    scenarioData,
    settlement,
    telemetry,
    agentCardModal,
    markdownModalOpen,
    loading,
    settling,
    error,
    canTestReplay,
    selectScenario,
    selectJuryCase,
    executeSettle,
    openAgentCard,
    closeAgentCard,
    openMarkdownModal,
    closeMarkdownModal,
    refreshAll,
  } = useVeraDashboard();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar
        agentStatus={agentStatus}
        loading={loading}
        onOpenAgentCard={() => void openAgentCard()}
        onRefresh={refreshAll}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-destructive/40 bg-destructive/15 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <IdentityBanner agentStatus={agentStatus} activeScenario={scenario} />

        <ScenarioControls
          scenario={scenario}
          juryCase={juryCase}
          loading={loading}
          settling={settling}
          canTestReplay={canTestReplay}
          onSelectScenario={selectScenario}
          onSelectJuryCase={selectJuryCase}
          onSettle={(forceReplay) => void executeSettle(forceReplay)}
        />

        <KpiGrid data={scenarioData} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <TelemetryChart data={scenarioData} telemetry={telemetry} loading={loading} />
            <AgentDecisionPanel
              data={scenarioData}
              settlement={settlement}
              onOpenMarkdown={openMarkdownModal}
            />
          </div>

          <div className="lg:col-span-5">
            <AttestationGraphExplorer
              lineage={scenarioData?.lineage ?? []}
              evidenceRoot={scenarioData?.evaluation.evidence_root ?? ''}
            />
          </div>
        </div>
      </main>

      <AgentCardModal
        open={Boolean(agentCardModal)}
        title="Agent Card Pública (CIS-8004 / EIP-8004)"
        subtitle={
          agentCardModal ? `SHA-256: ${agentCardModal.cardHash}` : undefined
        }
        badgeText={agentCardModal?.agentStatus}
        content={agentCardModal ? JSON.stringify(agentCardModal.card, null, 2) : ''}
        onClose={closeAgentCard}
      />

      <AgentCardModal
        open={markdownModalOpen && Boolean(scenarioData)}
        title={`Reporte Voluntario (${scenarioData?.report.report_id ?? ''})`}
        subtitle={`Policy Hash: ${scenarioData?.evaluation.policy_hash ?? ''}`}
        badgeText={scenarioData?.evaluation.status}
        content={scenarioData?.report_markdown ?? ''}
        onClose={closeMarkdownModal}
      />
    </div>
  );
}

export default App;
