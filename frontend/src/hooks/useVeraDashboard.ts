import { useCallback, useEffect, useState } from 'react';
import { API_PATHS } from '@/data/mockData';
import { buildApiUrl } from '@/lib/env';
import type {
  AgentCardState,
  AgentStatusResponse,
  JuryCaseKind,
  ScenarioKind,
  ScenarioResponse,
  SettlementResponse,
  TelemetryRecentResponse,
} from '@/types/vera';

function buildScenarioQuery(scenario: ScenarioKind, juryCase: JuryCaseKind): string {
  if (juryCase === 'eligible') {
    return scenario === 'home_air' ? '?variant=valid' : '?variant=eligible';
  }
  if (juryCase === 'blocked') {
    return scenario === 'home_air' ? '?expired=true' : '?blocked=true';
  }
  if (juryCase === 'incomplete') {
    return '?incomplete=true';
  }
  return '?tampered=true';
}

function buildSettleFlags(scenario: ScenarioKind, juryCase: JuryCaseKind) {
  return {
    expired: scenario === 'home_air' && juryCase === 'blocked',
    blocked: scenario === 'business' && juryCase === 'blocked',
    incomplete: juryCase === 'incomplete',
    tampered: juryCase === 'tampered',
    variant:
      juryCase === 'eligible'
        ? scenario === 'home_air'
          ? 'valid'
          : 'eligible'
        : juryCase === 'blocked'
          ? scenario === 'home_air'
            ? 'expired_calibration'
            : 'blocked'
          : juryCase,
  };
}

export function useVeraDashboard() {
  const [scenario, setScenario] = useState<ScenarioKind>('home_air');
  const [juryCase, setJuryCase] = useState<JuryCaseKind>('eligible');
  const [agentStatus, setAgentStatus] = useState<AgentStatusResponse | null>(null);
  const [scenarioData, setScenarioData] = useState<ScenarioResponse | null>(null);
  const [settlement, setSettlement] = useState<SettlementResponse | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryRecentResponse | null>(null);
  const [agentCardModal, setAgentCardModal] = useState<AgentCardState | null>(null);
  const [markdownModalOpen, setMarkdownModalOpen] = useState(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [settling, setSettling] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);

  const fetchStatusAndTelemetry = useCallback(async () => {
    const [statusRes, telRes] = await Promise.all([
      fetch(buildApiUrl(API_PATHS.status)),
      fetch(buildApiUrl(`${API_PATHS.telemetryRecent}?limit=12`)),
    ]);

    if (!statusRes.ok) {
      throw new Error(`Error al consultar estado del agente (${statusRes.status})`);
    }
    const statusJson = (await statusRes.json()) as AgentStatusResponse;
    setAgentStatus(statusJson);

    if (telRes.ok) {
      const telJson = (await telRes.json()) as TelemetryRecentResponse;
      setTelemetry(telJson);
    }
  }, []);

  const fetchScenario = useCallback(
    async (targetScenario: ScenarioKind, targetCase: JuryCaseKind) => {
      setLoading(true);
      setError(null);
      setSettlement(null);
      setLastIdempotencyKey(null);
      try {
        const basePath =
          targetScenario === 'home_air' ? API_PATHS.homeAir : API_PATHS.business;
        const query = buildScenarioQuery(targetScenario, targetCase);
        const res = await fetch(buildApiUrl(`${basePath}${query}`));
        if (!res.ok) {
          throw new Error(`Error cargando escenario (${res.status})`);
        }
        const json = (await res.json()) as ScenarioResponse;
        setScenarioData(json);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error de conexión con FastAPI';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void (async () => {
      try {
        await fetchStatusAndTelemetry();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error cargando estado inicial';
        setError(message);
      }
      await fetchScenario('home_air', 'eligible');
    })();
  }, [fetchScenario, fetchStatusAndTelemetry]);

  const handleSelectScenario = useCallback(
    (nextScenario: ScenarioKind) => {
      setScenario(nextScenario);
      void fetchScenario(nextScenario, juryCase);
    },
    [fetchScenario, juryCase]
  );

  const handleSelectJuryCase = useCallback(
    (nextCase: JuryCaseKind) => {
      setJuryCase(nextCase);
      void fetchScenario(scenario, nextCase);
    },
    [fetchScenario, scenario]
  );

  const handleSettle = useCallback(
    async (forceReplay: boolean = false) => {
      if (!scenarioData) return;
      setSettling(true);
      setError(null);
      try {
        const flags = buildSettleFlags(scenario, juryCase);
        const key =
          forceReplay && lastIdempotencyKey
            ? lastIdempotencyKey
            : `${scenarioData.idempotency_key}-${Date.now()}`;

        const res = await fetch(buildApiUrl(API_PATHS.settle), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scenario,
            ...flags,
            replay: false,
            idempotency_key: key,
          }),
        });

        if (!res.ok) {
          throw new Error(`Error ejecutando liquidación (${res.status})`);
        }
        const result = (await res.json()) as SettlementResponse;
        setSettlement(result);
        setLastIdempotencyKey(result.evidence_id);
        setScenarioData((prev) =>
          prev
            ? {
                ...prev,
                evaluation: result.evaluation,
                report: result.report,
                lineage: result.lineage,
              }
            : prev
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'No se pudo procesar la liquidación';
        setError(message);
      } finally {
        setSettling(false);
      }
    },
    [juryCase, lastIdempotencyKey, scenario, scenarioData]
  );

  const handleOpenAgentCard = useCallback(async () => {
    try {
      const res = await fetch(buildApiUrl(API_PATHS.agentCard));
      if (!res.ok) {
        throw new Error(`No se pudo obtener Agent Card (${res.status})`);
      }
      const card = (await res.json()) as Record<string, unknown>;
      setAgentCardModal({
        card,
        cardHash: res.headers.get('X-Agent-Card-Hash') ?? agentStatus?.agent_card_hash ?? '',
        agentStatus: res.headers.get('X-Agent-Status') ?? 'Active',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error leyendo Agent Card CIS-8004';
      setError(message);
    }
  }, [agentStatus?.agent_card_hash]);

  return {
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
    canTestReplay: Boolean(settlement?.settled && lastIdempotencyKey),
    selectScenario: handleSelectScenario,
    selectJuryCase: handleSelectJuryCase,
    executeSettle: handleSettle,
    openAgentCard: handleOpenAgentCard,
    closeAgentCard: () => setAgentCardModal(null),
    openMarkdownModal: () => setMarkdownModalOpen(true),
    closeMarkdownModal: () => setMarkdownModalOpen(false),
    refreshAll: () => {
      void fetchStatusAndTelemetry();
      void fetchScenario(scenario, juryCase);
    },
  };
}
