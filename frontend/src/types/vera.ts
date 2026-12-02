export type ScenarioKind = 'home_air' | 'business';

export type JuryCaseKind = 'eligible' | 'blocked' | 'incomplete' | 'tampered';

export type PolicyStatusKind = 'ELIGIBLE' | 'INCOMPLETE' | 'TAMPERED' | 'BLOCKED';

export interface ContractRef {
  readonly index: number;
  readonly subindex: number;
}

export interface AgentStatusResponse {
  readonly agent_id: string;
  readonly agent_display_name: string;
  readonly agent_active: boolean;
  readonly concordium_network: string;
  readonly concordium_agent_account: string;
  readonly contracts: {
    readonly cis8004: ContractRef;
    readonly cis8: ContractRef;
    readonly evidence_registry: ContractRef;
    readonly reward_pool: ContractRef;
    readonly business_reward_pool?: ContractRef;
    readonly impact_treasury?: ContractRef;
  };
  readonly policy_hashes: {
    readonly home_air: string;
    readonly business: string;
  };
  readonly agent_card_hash: string;
  readonly explorer_base_url: string;
  readonly mode: 'testnet_simulated' | 'testnet_live';
  readonly live_requires_operator_token?: boolean;
}

export interface PolicyCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly observed: unknown;
  readonly expected: unknown;
  readonly detail: string;
}

export interface PolicyEvaluation {
  readonly status: PolicyStatusKind;
  readonly reason: string;
  readonly policy_hash: string;
  readonly payout_eligible: boolean;
  readonly evidence_root: string;
  readonly scenario_type: string;
  readonly source_classification: string;
  readonly evaluated_at: string;
  readonly checks: readonly PolicyCheck[];
  readonly metrics: Record<string, unknown>;
}

export interface AttestationNode {
  readonly node_id: string;
  readonly level: number;
  readonly level_name: string;
  readonly level_label_es: string;
  readonly timestamp: string;
  readonly source_classification: string;
  readonly parent_ids: readonly string[];
  readonly content_hash: string;
  readonly payload: Record<string, unknown>;
}

export interface VoluntaryReport {
  readonly report_id: string;
  readonly generated_at: string;
  readonly agent_id: string;
  readonly scenario_type: string;
  readonly source_classification: string;
  readonly is_synthetic: boolean;
  readonly policy_status: PolicyStatusKind;
  readonly payout_eligible: boolean;
  readonly policy_hash: string;
  readonly evidence_root: string;
  readonly executive_summary_es: string;
  readonly honest_scope_notice_es: string;
  readonly metrics: Record<string, unknown>;
  readonly mitigation_actions: readonly string[];
  readonly lineage: readonly AttestationNode[];
  readonly checks: readonly PolicyCheck[];
}

export interface HomeAirReading {
  readonly seq: number;
  readonly timestamp: string;
  readonly raw_signal: number;
  readonly phase: string;
  readonly unit?: string;
  readonly is_certified_co2?: boolean;
}

export interface BusinessZone {
  readonly zone_name: string;
  readonly kwh: number;
  readonly baseline_kwh: number;
  readonly scope2_emissions_kg: number;
  readonly baseline_scope2_kg: number;
  readonly units_produced: number;
  readonly intensity_kg_per_unit: number;
  readonly reduction_pct: number;
  readonly emission_factor_kg_per_kwh: number;
  readonly is_synthetic: boolean;
  readonly mitigation_action: string;
}

export interface ScenarioResponse {
  readonly scenario: ScenarioKind;
  readonly variant: string;
  readonly source_classification: string;
  readonly evaluation: PolicyEvaluation;
  readonly report: VoluntaryReport;
  readonly report_markdown: string;
  readonly lineage: readonly AttestationNode[];
  readonly readings: readonly HomeAirReading[] | readonly Record<string, unknown>[];
  readonly zones: readonly BusinessZone[];
  readonly metadata: Record<string, unknown>;
  readonly expected_evidence_root: string;
  readonly idempotency_key: string;
}

export interface ImpactSplit {
  readonly sensors_bps: number;
  readonly reforestation_bps: number;
  readonly reserve_bps: number;
}

export interface ImpactAllocationRecord {
  readonly evidence_id: string;
  readonly scenario: string;
  readonly total_micro_ccd: number;
  readonly sensors_micro_ccd: number;
  readonly reforestation_micro_ccd: number;
  readonly reserve_micro_ccd: number;
  readonly sensors_bps: number;
  readonly reforestation_bps: number;
  readonly reserve_bps: number;
  readonly impact_tx_hash?: string | null;
  readonly art12_log_hash: string;
  readonly art12_register_data_tx_hash?: string | null;
  readonly reward_tx_hash?: string | null;
  readonly evidence_tx_hash?: string | null;
  readonly policy_hash: string;
  readonly timestamp: number;
}

export interface ImpactCause {
  readonly cause_id: number;
  readonly slug: string;
  readonly name_en: string;
  readonly name_es: string;
  readonly description_en: string;
  readonly description_es: string;
  readonly total_micro_ccd: number;
  readonly total_ccd: number;
  readonly active: boolean;
}

export interface ImpactTreasuryResponse {
  readonly contract: {
    readonly index: number;
    readonly subindex: number;
    readonly ccdscan_url: string | null;
  };
  readonly bounded_spend_policy: {
    readonly max_single_allocation_ccd: number;
    readonly total_budget_cap_ccd: number;
    readonly whitelisted_causes_only: boolean;
    readonly zero_wallet_user_ux: boolean;
    readonly roadmap_alignment: string;
  };
  readonly totals: {
    readonly allocation_count: number;
    readonly total_micro_ccd: number;
    readonly total_ccd: number;
  };
  readonly causes: readonly ImpactCause[];
  readonly recent_allocations: readonly ImpactAllocationRecord[];
}

export interface SettlementResponse {
  readonly settled: boolean;
  readonly mode?: 'testnet_simulated' | 'testnet_live';
  readonly status: PolicyStatusKind;
  readonly reason: string;
  readonly evidence_id: string;
  readonly policy_hash: string;
  readonly tx_hash?: string;
  readonly evidence_tx_hash?: string | null;
  readonly art12_log_hash?: string;
  readonly art12_register_data_tx_hash?: string | null;
  readonly impact_tx_hash?: string | null;
  readonly impact_allocation?: ImpactAllocationRecord | null;
  readonly amount_micro_ccd?: number;
  readonly recipient?: string;
  readonly evaluation: PolicyEvaluation;
  readonly report: VoluntaryReport;
  readonly lineage: readonly AttestationNode[];
}

export interface TelemetryRecord {
  readonly id: number;
  readonly device_id: string;
  readonly source_type: string;
  readonly sensor_model: string;
  readonly raw_signal: number;
  readonly lat: number;
  readonly lon: number;
  readonly sequence: number;
  readonly timestamp: number;
}

export interface TelemetryRecentResponse {
  readonly count: number;
  readonly records: readonly TelemetryRecord[];
}

export interface AgentCardState {
  readonly card: Record<string, unknown>;
  readonly cardHash: string;
  readonly agentStatus: string;
}

export interface PeerCheckItem {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly observed: string;
  readonly expected: string;
  readonly detail: string;
}

export interface PeerVerificationResponse {
  readonly verified: boolean;
  readonly agent_id: string;
  readonly mode: string;
  readonly passed_count: number;
  readonly total_checks: number;
  readonly decision: 'APPROVED' | 'REJECTED';
  readonly reason: string;
  readonly mcp_registry_url: string;
  readonly checks: readonly PeerCheckItem[];
}

export interface X402DemoResponse {
  readonly ok: boolean;
  readonly mode?: 'testnet_live' | 'testnet_simulated';
  readonly blocked_at_step?: string;
  readonly reason?: string;
  readonly verification: PeerVerificationResponse;
  readonly steps?: readonly {
    readonly step: number;
    readonly title: string;
    readonly status: string;
    readonly amount_ccd?: number;
    readonly tx_hash?: string;
    readonly memo?: string;
    readonly certificate_id?: string;
  }[];
  readonly certificate?: {
    readonly certificate_id: string;
    readonly policy_hash: string;
    readonly evidence_root: string;
    readonly policy_status: string;
    readonly signature_sha256: string;
    readonly x402_receipt: {
      readonly tx_hash: string;
      readonly tx_url: string;
      readonly memo: string;
      readonly amount_micro_ccd: number;
      readonly asset: string;
      readonly network: string;
    };
  };
}
