import { buildApiUrl } from '@/lib/env';
import type {
  AgentCardState,
  AgentStatusResponse,
  ImpactSplit,
  ImpactTreasuryResponse,
  JuryCaseKind,
  PeerVerificationResponse,
  ScenarioKind,
  ScenarioResponse,
  SettlementResponse,
  TelemetryRecentResponse,
  X402DemoResponse,
} from '@/types/vera';

export const API_PATHS = {
  status: '/api/status',
  homeAir: '/api/scenarios/home-air',
  business: '/api/scenarios/business',
  settle: '/api/settle',
  telemetryRecent: '/api/telemetry/recent',
  agentCard: '/.well-known/agent-card.json',
  impactTreasury: '/api/impact-treasury',
  euAiActArt12: '/api/compliance/eu-ai-act-art12',
  mcpVerifyAgent: '/api/mcp/verify-agent',
  x402DemoPurchase: '/api/x402/demo-purchase',
  a2a: '/a2a',
} as const;

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<{ data: T; res: Response }> {
  let res: Response;
  try {
    res = await fetch(buildApiUrl(path), init);
  } catch {
    throw new ApiError('VERA agent unreachable. Is the FastAPI backend running?', 0);
  }
  if (!res.ok) {
    throw new ApiError(`${init?.method ?? 'GET'} ${path} failed (${res.status})`, res.status);
  }
  const data = (await res.json()) as T;
  return { data, res };
}

/** Query string per jury case, exactly as `main.py` resolves variants. */
export function scenarioQuery(scenario: ScenarioKind, juryCase: JuryCaseKind): string {
  switch (juryCase) {
    case 'eligible':
      return scenario === 'home_air' ? '?variant=valid' : '?variant=eligible';
    case 'blocked':
      return scenario === 'home_air' ? '?expired=true' : '?blocked=true';
    case 'incomplete':
      return '?incomplete=true';
    case 'tampered':
      return '?tampered=true';
  }
}

export interface SettleRequestBody {
  readonly scenario: ScenarioKind;
  readonly variant: string;
  readonly expired: boolean;
  readonly blocked: boolean;
  readonly incomplete: boolean;
  readonly tampered: boolean;
  readonly replay: false;
  readonly idempotency_key: string;
  readonly impact_split?: ImpactSplit;
}

export function buildSettleBody(
  scenario: ScenarioKind,
  juryCase: JuryCaseKind,
  idempotencyKey: string,
  impactSplit?: ImpactSplit
): SettleRequestBody {
  const variant =
    juryCase === 'eligible'
      ? scenario === 'home_air'
        ? 'valid'
        : 'eligible'
      : juryCase === 'blocked'
        ? scenario === 'home_air'
          ? 'expired_calibration'
          : 'blocked'
        : juryCase;
  return {
    scenario,
    variant,
    expired: scenario === 'home_air' && juryCase === 'blocked',
    blocked: scenario === 'business' && juryCase === 'blocked',
    incomplete: juryCase === 'incomplete',
    tampered: juryCase === 'tampered',
    replay: false,
    idempotency_key: idempotencyKey,
    ...(impactSplit ? { impact_split: impactSplit } : {}),
  };
}

export async function getStatus(): Promise<AgentStatusResponse> {
  return (await requestJson<AgentStatusResponse>(API_PATHS.status)).data;
}

export async function getScenario(
  scenario: ScenarioKind,
  juryCase: JuryCaseKind,
  signal?: AbortSignal
): Promise<ScenarioResponse> {
  const base = scenario === 'home_air' ? API_PATHS.homeAir : API_PATHS.business;
  return (await requestJson<ScenarioResponse>(`${base}${scenarioQuery(scenario, juryCase)}`, { signal })).data;
}

export async function postSettle(body: SettleRequestBody): Promise<SettlementResponse> {
  return (
    await requestJson<SettlementResponse>(API_PATHS.settle, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  ).data;
}

export async function getRecentTelemetry(limit = 12): Promise<TelemetryRecentResponse> {
  return (await requestJson<TelemetryRecentResponse>(`${API_PATHS.telemetryRecent}?limit=${limit}`)).data;
}

export async function getAgentCard(): Promise<AgentCardState> {
  const { data, res } = await requestJson<Record<string, unknown>>(API_PATHS.agentCard);
  return {
    card: data,
    cardHash: res.headers.get('X-Agent-Card-Hash') ?? '',
    agentStatus: res.headers.get('X-Agent-Status') ?? 'Unknown',
  };
}

export async function getImpactTreasury(): Promise<ImpactTreasuryResponse> {
  return (await requestJson<ImpactTreasuryResponse>(API_PATHS.impactTreasury)).data;
}

export async function getEuAiActArt12(evidenceId: string): Promise<Record<string, unknown>> {
  return (await requestJson<Record<string, unknown>>(`${API_PATHS.euAiActArt12}/${encodeURIComponent(evidenceId)}`)).data;
}

export async function postMcpVerifyAgent(
  mode: 'verified_self' | 'unverified_rogue'
): Promise<PeerVerificationResponse> {
  return (
    await requestJson<PeerVerificationResponse>(API_PATHS.mcpVerifyAgent, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    })
  ).data;
}

export async function postX402DemoPurchase(
  scenario: ScenarioKind,
  buyerMode: 'verified_agent' | 'unverified_agent'
): Promise<X402DemoResponse> {
  const res = await fetch(buildApiUrl(API_PATHS.x402DemoPurchase), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario, buyer_mode: buyerMode }),
  });
  const data = (await res.json()) as X402DemoResponse;
  if (!res.ok && res.status !== 403) {
    throw new ApiError(`POST ${API_PATHS.x402DemoPurchase} failed (${res.status})`, res.status);
  }
  return data;
}

export async function postA2aRpc(
  method: string,
  params: Record<string, unknown> = {}
): Promise<Record<string, unknown>> {
  return (
    await requestJson<Record<string, unknown>>(API_PATHS.a2a, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: `ui-${Date.now()}`, method, params }),
    })
  ).data;
}
