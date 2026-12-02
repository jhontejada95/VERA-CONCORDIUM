import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildSettleBody,
  getAgentCard,
  getImpactTreasury,
  getRecentTelemetry,
  getScenario,
  getStatus,
  postSettle,
} from '@/lib/api';
import type {
  AgentCardState,
  AgentStatusResponse,
  ImpactSplit,
  ImpactTreasuryResponse,
  JuryCaseKind,
  ScenarioKind,
  ScenarioResponse,
  SettlementResponse,
  TelemetryRecentResponse,
} from '@/types/vera';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/* ───────── /api/status ───────── */

export function useAgentStatus() {
  const [status, setStatus] = useState<AgentStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await getStatus());
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Agent status unavailable'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { status, error, reload: load };
}

/* ───────── /.well-known/agent-card.json ───────── */

export function useAgentCard() {
  const [card, setCard] = useState<AgentCardState | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = useCallback(async () => {
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      setCard(await getAgentCard());
    } catch (err) {
      setError(errorMessage(err, 'Agent Card unavailable'));
    } finally {
      setLoading(false);
    }
  }, []);

  return { card, open, loading, error, show, close: () => setOpen(false) };
}

/* ───────── /api/telemetry/recent ───────── */

export function useRecentTelemetry(limit = 12) {
  const [data, setData] = useState<TelemetryRecentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getRecentTelemetry(limit));
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Telemetry unavailable'));
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load };
}

/* ───────── Scenario console: scenarios + settlement + replay test ───────── */

export interface SettlementAttempt {
  readonly kind: 'settle' | 'replay';
  readonly result: SettlementResponse;
  readonly at: number;
}

export const DEFAULT_IMPACT_SPLIT: ImpactSplit = {
  sensors_bps: 5000,
  reforestation_bps: 3000,
  reserve_bps: 2000,
};

/* ───────── /api/impact-treasury ───────── */

export function useImpactTreasury() {
  const [data, setData] = useState<ImpactTreasuryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getImpactTreasury());
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Impact Treasury unavailable'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load };
}

export function useScenarioConsole(scenario: ScenarioKind, initialCase: JuryCaseKind = 'eligible') {
  const [juryCase, setJuryCase] = useState<JuryCaseKind>(initialCase);
  const [data, setData] = useState<ScenarioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [settling, setSettling] = useState<'settle' | 'replay' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<readonly SettlementAttempt[]>([]);
  const [impactSplit, setImpactSplit] = useState<ImpactSplit>(DEFAULT_IMPACT_SPLIT);
  const lastSettledKey = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (nextCase: JuryCaseKind) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      setAttempts([]);
      lastSettledKey.current = null;
      try {
        const next = await getScenario(scenario, nextCase, controller.signal);
        if (!controller.signal.aborted) setData(next);
      } catch (err) {
        if (!controller.signal.aborted) setError(errorMessage(err, 'Scenario unavailable'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [scenario]
  );

  useEffect(() => {
    void load(initialCase);
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario]);

  const selectCase = useCallback(
    (next: JuryCaseKind) => {
      setJuryCase(next);
      void load(next);
    },
    [load]
  );

  const run = useCallback(
    async (kind: 'settle' | 'replay') => {
      if (!data) return;
      const key =
        kind === 'replay' && lastSettledKey.current
          ? lastSettledKey.current
          : `${data.idempotency_key}-${Date.now().toString(36)}`;
      setSettling(kind);
      setError(null);
      try {
        const result = await postSettle(buildSettleBody(scenario, juryCase, key, impactSplit));
        if (result.settled) lastSettledKey.current = result.evidence_id;
        setAttempts((prev) => [{ kind, result, at: Date.now() }, ...prev]);
        setData((prev) =>
          prev ? { ...prev, evaluation: result.evaluation, report: result.report, lineage: result.lineage } : prev
        );
      } catch (err) {
        if (err instanceof Error && err.message.includes('(401)')) {
          setError('Live settlement is protected by operator token (HTTP 401).');
        } else {
          setError(errorMessage(err, 'Settlement failed'));
        }
      } finally {
        setSettling(null);
      }
    },
    [data, impactSplit, juryCase, scenario]
  );

  const lastAttempt = attempts[0] ?? null;
  const settledAttempt = attempts.find((a) => a.result.settled) ?? null;

  return {
    juryCase,
    data,
    loading,
    settling,
    error,
    attempts,
    lastAttempt,
    settledAttempt,
    impactSplit,
    setImpactSplit,
    canReplay: Boolean(settledAttempt),
    selectCase,
    settle: () => void run('settle'),
    replay: () => void run('replay'),
    reload: () => void load(juryCase),
  };
}
