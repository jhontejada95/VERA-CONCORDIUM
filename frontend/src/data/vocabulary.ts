import type { Lang } from '@/lib/i18n';
import type { JuryCaseKind, PolicyStatusKind } from '@/types/vera';

type Bi = Readonly<Record<Lang, string>>;

export const CHECK_LABELS: Readonly<Record<string, Bi>> = {
  graph_hash_integrity: { en: 'Graph hash integrity', es: 'Integridad de hashes del grafo' },
  evidence_root_match: { en: 'Evidence root matches anchor', es: 'Evidence root coincide con el ancla' },
  batch_dataset_consistency: { en: 'Batch ↔ dataset consistency', es: 'Consistencia lote ↔ dataset' },
  required_attestation_levels: { en: 'Required attestation levels (1–5)', es: 'Niveles de attestation requeridos (1–5)' },
  minimum_reading_coverage: { en: 'Minimum reading coverage', es: 'Cobertura mínima de lecturas' },
  calibration_validity: { en: 'Calibration window valid', es: 'Ventana de calibración vigente' },
  anti_replay_protection: { en: 'Anti-replay protection', es: 'Protección anti-replay' },
  home_air_environmental_threshold: { en: 'Anomaly recovered below threshold', es: 'Anomalía recuperada bajo umbral' },
  business_zones_completeness: { en: 'All 4 operational zones reported', es: 'Las 4 zonas operativas reportaron' },
  business_carbon_intensity_threshold: { en: 'Scope 2 intensity ≤ limit', es: 'Intensidad Scope 2 ≤ límite' },
  business_scope2_reduction_threshold: { en: 'Scope 2 reduction ≥ minimum', es: 'Reducción Scope 2 ≥ mínimo' },
};

export function checkLabel(name: string, lang: Lang): string {
  return CHECK_LABELS[name]?.[lang] ?? name.replace(/_/g, ' ');
}

export const STATUS_COPY: Readonly<Record<PolicyStatusKind, { readonly word: Bi; readonly gist: Bi }>> = {
  ELIGIBLE: {
    word: { en: 'Eligible', es: 'Elegible' },
    gist: { en: 'Every deterministic rule passed. Payout may be released once.', es: 'Todas las reglas deterministas pasaron. El pago puede liberarse una sola vez.' },
  },
  BLOCKED: {
    word: { en: 'Blocked', es: 'Bloqueado' },
    gist: { en: 'A policy rule failed. The reward pool refuses to pay.', es: 'Una regla de política falló. El reward pool se niega a pagar.' },
  },
  INCOMPLETE: {
    word: { en: 'Incomplete', es: 'Incompleto' },
    gist: { en: 'Not enough evidence to decide. Nothing is paid.', es: 'No hay evidencia suficiente para decidir. No se paga nada.' },
  },
  TAMPERED: {
    word: { en: 'Tampered', es: 'Manipulado' },
    gist: { en: 'A hash no longer matches its anchor. Evidence rejected.', es: 'Un hash ya no coincide con su ancla. Evidencia rechazada.' },
  },
};

export const LEVEL_NAMES: Readonly<Record<number, Bi>> = {
  1: { en: 'Device / Source', es: 'Dispositivo / Fuente' },
  2: { en: 'Calibration', es: 'Calibración' },
  3: { en: 'Reading batch', es: 'Lote de lecturas' },
  4: { en: 'Aggregated dataset', es: 'Dataset agregado' },
  5: { en: 'Analysis', es: 'Análisis' },
  6: { en: 'Policy verdict', es: 'Veredicto de política' },
  7: { en: 'Settlement', es: 'Liquidación' },
};

export const PHASE_LABELS: Readonly<Record<string, Bi>> = {
  baseline: { en: 'Baseline', es: 'Línea base' },
  anomaly_peak: { en: 'Anomaly peak', es: 'Pico de anomalía' },
  intervention: { en: 'Ventilation', es: 'Ventilación' },
  recovery: { en: 'Recovery', es: 'Recuperación' },
};

export const JURY_ORDER: readonly JuryCaseKind[] = ['eligible', 'blocked', 'incomplete', 'tampered'];

export const ZONE_EN: Readonly<Record<string, string>> = {
  Oficinas: 'Offices',
  Producción: 'Production',
  Bodega: 'Warehouse',
  Logística: 'Logistics',
};

export function zoneLabel(name: string, lang: Lang): string {
  return lang === 'en' ? (ZONE_EN[name] ?? name) : name;
}

/** Everyday names for the 24-hour air cycle (Home View). */
export const PHASE_FRIENDLY: Readonly<Record<string, Bi>> = {
  baseline: { en: 'Normal', es: 'Normal' },
  anomaly_peak: { en: 'Stuffy air', es: 'Aire cargado' },
  intervention: { en: 'Windows open', es: 'Ventanas abiertas' },
  recovery: { en: 'Fresh again', es: 'Aire renovado' },
};

/** The agent writes mitigation actions in Spanish; English renderings for known actions & patterns. */
const MITIGATION_EN: Readonly<Record<string, string>> = {
  'Iluminación LED inteligente y climatización por ocupación': 'Smart LED lighting and occupancy-based HVAC',
  'Variadores de frecuencia y optimización de turnos térmicos': 'Variable-frequency drives and optimised thermal shifts',
  'Control de carga en refrigeración y sellado térmico de accesos': 'Refrigeration load control and thermal sealing of doors',
  'Consolidación de rutas internas y carga eléctrica fuera de pico': 'Consolidated internal routes and off-peak EV charging',
};

export function mitigationLabel(text: string, lang: Lang): string {
  if (lang !== 'en') return text;
  if (MITIGATION_EN[text]) return MITIGATION_EN[text];
  const lower = text.toLowerCase();
  if (lower.includes('aislar el lote rechazado') || lower.includes('revocar el compromiso')) {
    return 'Isolate the rejected batch, revoke the evidence commitment in Evidence Registry, and audit device/pipeline signing integrity before resubmitting.';
  }
  if (lower.includes('completar la captura de datos')) {
    return 'Complete telemetry capture until coverage exceeds the minimum policy threshold before requesting settlement.';
  }
  if (lower.includes('recalibrar el sensor')) {
    return 'Recalibrate the sensor in clean reference air and issue a new Level-2 calibration attestation with a valid expiry date before submitting new batches.';
  }
  if (lower.includes('idempotency_key') || lower.includes('replay')) {
    return 'Do not retry an already settled batch; generate a new evidence batch with a fresh idempotency key.';
  }
  if (lower.includes('mantener la pauta de ventilación preventiva')) {
    return 'Maintain the preventive ventilation routine applied after the anomaly peak to keep raw indoor air readings near baseline.';
  }
  if (lower.includes('programar recalibración preventiva') || lower.includes('horas de calibración')) {
    return 'Schedule preventive sensor recalibration before the active calibration window expires.';
  }
  if (lower.includes('ventilar') || lower.includes('recuperación')) {
    return 'Increase cross-ventilation immediately after an air-quality spike until readings return to baseline.';
  }
  if (lower.includes('reducir intensidad específica')) {
    return 'Reduce specific carbon intensity in the highest-intensity operational zone through load scheduling and efficiency upgrades.';
  }
  if (lower.includes('implementar reducción adicional')) {
    return 'Implement additional electricity reduction measures to bring Scope 2 carbon intensity below the policy ceiling.';
  }
  if (lower.includes('continuar monitoreo zonal')) {
    return 'Continue zonal monitoring and record the next voluntary reporting period while preserving full cryptographic lineage.';
  }
  if (lower.includes('priorizar') || lower.includes('scope 2')) {
    let translated = text
      .replace(/Priorizar eficiencia energética en/gi, 'Prioritise energy efficiency in')
      .replace(/Priorizar reducción en/gi, 'Prioritise reduction in')
      .replace(/optimizar cargas/gi, 'optimise loads');
    for (const [es, en] of Object.entries(ZONE_EN)) {
      translated = translated.replaceAll(es, en);
    }
    for (const [es, en] of Object.entries(MITIGATION_EN)) {
      translated = translated.replaceAll(es, en);
    }
    return translated;
  }
  return text;
}

export function honestScopeLabel(
  scenario: 'home_air' | 'business',
  fallbackEs: string | undefined,
  lang: Lang,
): string {
  if (lang !== 'en') return fallbackEs ?? '—';
  if (scenario === 'home_air') {
    return 'MQ-135 sensor readings are recorded explicitly as raw analog ADC signals to detect relative anomalies and recovery; they are not certified CO₂ ppm measurements and do not replace calibrated NDIR instrumentation or regulatory monitoring.';
  }
  return 'This dataset is explicitly declared as synthetic (synthetic_declared) for demonstration purposes. Cryptographic attestations verify authorship and tamper-evidence, but do not turn synthetic data into physical audits, regulatory certifications, or carbon credits.';
}

export function reasonLabel(reasonEs: string, lang: Lang): string {
  if (lang !== 'en') return reasonEs;
  const lower = reasonEs.toLowerCase();
  if (lower.includes('evidencia íntegra') && lower.includes('cumplidos')) {
    return 'Evidence is intact, coverage is complete, calibration is valid, and all environmental thresholds passed.';
  }
  if (lower.includes('alteración') || lower.includes('manipul') || lower.includes('hash') || lower.includes('tamper')) {
    return 'Cryptographic tampering detected: one or more hashes or the evidence root no longer match the anchored record.';
  }
  if (lower.includes('cobertura') || lower.includes('incomplet') || lower.includes('faltan')) {
    return 'Incomplete evidence: reading or operational zone coverage is below the minimum required policy threshold.';
  }
  if (lower.includes('calibración') && (lower.includes('expir') || lower.includes('vencid'))) {
    return 'Blocked: sensor calibration window has expired and must be renewed before settlement.';
  }
  if (lower.includes('replay') || lower.includes('ya fue liquidada') || lower.includes('duplicad')) {
    return 'Blocked by anti-replay protection: this idempotency key has already been settled.';
  }
  if (lower.includes('intensidad') || lower.includes('reducción') || lower.includes('umbral')) {
    return 'Blocked: operational metrics did not meet the required Scope 2 intensity or reduction policy thresholds.';
  }
  return reasonEs;
}

export function checkDetailLabel(
  check: { readonly name: string; readonly passed: boolean; readonly detail: string },
  lang: Lang,
): string {
  if (lang !== 'en') return check.detail;
  switch (check.name) {
    case 'graph_hash_integrity':
      return check.passed
        ? 'All attestation node hashes and parent links are intact.'
        : 'Hash mismatch detected in one or more attestation nodes.';
    case 'evidence_root_match':
      return check.passed
        ? 'Computed Merkle evidence root matches the anchored commitment.'
        : 'Computed evidence root does not match the expected commitment.';
    case 'batch_dataset_consistency':
      return check.passed
        ? 'Batch readings match the aggregated dataset summary.'
        : 'Discrepancy detected between raw batch readings and dataset summary.';
    case 'required_attestation_levels':
      return check.passed
        ? 'All required evidence levels (1–5) are present.'
        : 'One or more required attestation levels (1–5) are missing.';
    case 'minimum_reading_coverage':
      return check.passed
        ? 'Reading coverage meets the minimum policy ratio.'
        : 'Reading coverage is below the minimum required ratio.';
    case 'calibration_validity':
      return check.passed
        ? 'Sensor calibration is active and within its valid window.'
        : 'Sensor calibration has expired or exceeded its maximum age.';
    case 'anti_replay_protection':
      return check.passed
        ? 'Single-use settlement verified (no prior replay detected).'
        : 'Replay detected: this idempotency key was already settled.';
    case 'home_air_environmental_threshold':
      return check.passed
        ? 'Anomaly peak recovered below the safe indoor threshold.'
        : 'Air readings did not recover below the required threshold.';
    case 'business_zones_completeness':
      return check.passed
        ? 'All 4 operational zones reported complete data.'
        : 'One or more operational zones are missing from the dataset.';
    case 'business_carbon_intensity_threshold':
      return check.passed
        ? 'Scope 2 carbon intensity is within the maximum allowed limit.'
        : 'Scope 2 carbon intensity exceeds the maximum allowed limit.';
    case 'business_scope2_reduction_threshold':
      return check.passed
        ? 'Scope 2 reduction meets or exceeds the minimum target.'
        : 'Scope 2 reduction is below the minimum policy target.';
    default:
      return check.detail;
  }
}
