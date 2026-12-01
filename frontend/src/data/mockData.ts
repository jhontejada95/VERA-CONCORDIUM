import type { JuryCaseKind, ScenarioKind } from '@/types/vera';

export interface ScenarioTabDefinition {
  readonly id: ScenarioKind;
  readonly label: string;
  readonly subtitle: string;
  readonly sourceLabel: string;
}

export interface JuryCaseDefinition {
  readonly id: JuryCaseKind;
  readonly label: string;
  readonly badgeText: string;
  readonly description: string;
}

export interface AttestationLevelMetadata {
  readonly level: number;
  readonly title: string;
  readonly description: string;
}

export const BRAND_TEXT = {
  shortName: 'VERA',
  fullTitle: 'Verified Environmental Responsibility Agent',
  subtitle: 'Concordium Trusted Agents Hackathon',
  verifiedBadge: 'Verified by Concordium',
  agentCardButton: 'Agent Card (CIS-8004)',
  heroTitle: 'Agente Ambiental Verificable en Concordium Testnet',
  heroDescription:
    'Conecta lecturas físicas de calidad del aire y declaraciones sintéticas empresariales con attestations correlacionadas, Policy Engine determinista y liquidación controlada.',
  honestScopeFallback:
    'VERA emite evidencia voluntaria y trazable según reglas del protocolo. El sensor MQ-135 reporta señal cruda ADC (no CO2 certificado) y Vera Business usa datos sintéticos declarados.',
} as const;

export const SCENARIO_TABS: readonly ScenarioTabDefinition[] = [
  {
    id: 'home_air',
    label: 'Vera Home Air',
    subtitle: '48 lecturas MQ-135 (Señal cruda ADC)',
    sourceLabel: 'Físico / Simulado',
  },
  {
    id: 'business',
    label: 'Vera Business',
    subtitle: '4 zonas operativas (Scope 2 e intensidad)',
    sourceLabel: 'Sintético Declarado',
  },
];

export const JURY_CASES: readonly JuryCaseDefinition[] = [
  {
    id: 'eligible',
    label: 'Ruta Válida',
    badgeText: 'ELIGIBLE',
    description: 'Evidencia íntegra, cobertura completa, calibración vigente y umbrales cumplidos.',
  },
  {
    id: 'blocked',
    label: 'Ruta Bloqueada',
    badgeText: 'BLOCKED',
    description: 'Home Air con calibración vencida o Business con sobrecarga energética.',
  },
  {
    id: 'incomplete',
    label: 'Lote Incompleto',
    badgeText: 'INCOMPLETE',
    description: 'Cobertura de lecturas o zonas inferior al mínimo requerido por la política.',
  },
  {
    id: 'tampered',
    label: 'Evidencia Manipulada',
    badgeText: 'TAMPERED',
    description: 'Alteración posterior del lote que rompe el hash y el evidence root.',
  },
];

export const HOME_AIR_PHASE_LABELS: Readonly<Record<string, string>> = {
  baseline: 'Línea base',
  anomaly_peak: 'Pico de anomalía',
  intervention: 'Intervención',
  recovery: 'Recuperación',
};

export const ATTESTATION_LEVELS: readonly AttestationLevelMetadata[] = [
  { level: 1, title: 'Dispositivo / Fuente', description: 'Identidad del sensor o entidad declarante y limitaciones.' },
  { level: 2, title: 'Calibración y Control', description: 'Ventana de vigencia y estado de calibración metodológica.' },
  { level: 3, title: 'Lote de Lecturas', description: 'Serie cruda agrupada con conteo y marca temporal.' },
  { level: 4, title: 'Dataset Agregado', description: 'Cobertura estadística, mínimos, máximos y promedios.' },
  { level: 5, title: 'Análisis y Cálculo', description: 'Detección de anomalías, intensidad Scope 2 y mejora.' },
  { level: 6, title: 'Evaluación de Política', description: 'Veredicto determinista del PolicyEngine con policy_hash.' },
  { level: 7, title: 'Liquidación On-Chain', description: 'Autorización o bloqueo idempotente en Reward Pool.' },
];

export const API_PATHS = {
  status: '/api/status',
  homeAir: '/api/scenarios/home-air',
  business: '/api/scenarios/business',
  settle: '/api/settle',
  telemetryRecent: '/api/telemetry/recent',
  agentCard: '/.well-known/agent-card.json',
} as const;
