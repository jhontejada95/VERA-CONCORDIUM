import {
  checkDetailLabel,
  checkLabel,
  honestScopeLabel,
  mitigationLabel,
  reasonLabel,
  STATUS_COPY,
  zoneLabel,
} from '@/data/vocabulary';
import { contractLabel, fmt, num, shortHash } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import type { AgentStatusResponse, ScenarioResponse } from '@/types/vera';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function buildLocalizedMarkdown(data: ScenarioResponse, lang: Lang): string {
  if (lang === 'es') return data.report_markdown;

  const { report, evaluation, zones } = data;
  const scenarioTitle =
    data.scenario === 'business'
      ? 'VERA Business — Voluntary Scope 2 ESG Report'
      : 'VERA Home Air — Voluntary Indoor Air Verification Report';
  const verdict = STATUS_COPY[evaluation.status].word.en.toUpperCase();
  const scopeNotice = honestScopeLabel(data.scenario, report.honest_scope_notice_es, 'en');
  const reason = reasonLabel(evaluation.reason, 'en');

  const lines: string[] = [
    `# ${scenarioTitle}`,
    '',
    `- **Report ID:** \`${report.report_id}\``,
    `- **Generated At (UTC):** \`${report.generated_at}\``,
    `- **Agent ID:** \`${report.agent_id}\``,
    `- **Source Classification:** \`${report.source_classification}\` (Synthetic: \`${String(report.is_synthetic)}\`)`,
    `- **Deterministic Verdict:** **${verdict}** (Payout Eligible: \`${String(report.payout_eligible)}\`)`,
    `- **Policy Hash:** \`${report.policy_hash}\``,
    `- **Evidence Root (Merkle SHA-256):** \`${report.evidence_root}\``,
    '',
    '## Executive Summary',
    '',
    `${STATUS_COPY[evaluation.status].gist.en} ${reason}`,
    '',
    '## Honest Scope Disclosure',
    '',
    `> ${scopeNotice}`,
    '',
  ];

  if (data.scenario === 'business' && zones.length > 0) {
    const totalKwh = num(evaluation.metrics.total_kwh) ?? zones.reduce((s, z) => s + z.kwh, 0);
    const totalScope2 = num(evaluation.metrics.total_scope2_kg) ?? zones.reduce((s, z) => s + z.scope2_emissions_kg, 0);
    const intensity = num(evaluation.metrics.carbon_intensity_kg_per_unit);
    const reduction = num(evaluation.metrics.reduction_pct);

    lines.push(
      '## Key ESG Metrics',
      '',
      `- **Total Electricity:** ${fmt(totalKwh, 0)} kWh`,
      `- **Estimated Scope 2 Emissions:** ${fmt(totalScope2, 2)} kg CO₂e`,
      `- **Carbon Intensity:** ${intensity !== null ? `${fmt(intensity, 4)} kg CO₂e / unit` : '—'}`,
      `- **Reduction vs. Baseline:** ${reduction !== null ? `${fmt(reduction, 1)}%` : '—'}`,
      '',
      '## Operational Zone Breakdown (Scope 2 & Intensity)',
      '',
      '| Zone | Energy (kWh) | Baseline (kWh) | Scope 2 (kg CO₂e) | Units | Intensity (kg/unit) | Reduction (%) | Recommended Action |',
      '|---|---:|---:|---:|---:|---:|---:|---|',
      ...zones.map(
        (z) =>
          `| ${zoneLabel(z.zone_name, 'en')} | ${fmt(z.kwh, 0)} | ${fmt(z.baseline_kwh, 0)} | ${fmt(z.scope2_emissions_kg, 2)} | ${fmt(z.units_produced, 0)} | ${fmt(z.intensity_kg_per_unit, 4)} | ${fmt(z.reduction_pct, 1)}% | ${mitigationLabel(z.mitigation_action, 'en')} |`,
      ),
      '',
    );
  } else if (data.scenario === 'home_air') {
    const baseline = num(evaluation.metrics.baseline_value);
    const peak = num(evaluation.metrics.peak_value);
    const recovery = num(evaluation.metrics.recovery_value);
    const count = num(evaluation.metrics.reading_count) ?? data.readings.length;
    lines.push(
      '## Indoor Air Cycle Summary (MQ-135 Raw ADC)',
      '',
      `- **Readings Captured:** ${count}`,
      `- **Baseline Average:** ${baseline !== null ? `${fmt(baseline, 1)} adc_raw` : '—'}`,
      `- **Anomaly Peak:** ${peak !== null ? `${fmt(peak, 1)} adc_raw` : '—'}`,
      `- **Recovery Average:** ${recovery !== null ? `${fmt(recovery, 1)} adc_raw` : '—'}`,
      '',
    );
  }

  lines.push(
    '## Deterministic Policy Checks',
    '',
    '| Rule | Result | Detail |',
    '|---|---|---|',
    ...evaluation.checks.map(
      (c) => `| ${checkLabel(c.name, 'en')} | ${c.passed ? 'PASS' : 'FAIL'} | ${checkDetailLabel(c, 'en')} |`,
    ),
    '',
  );

  if (report.mitigation_actions.length > 0) {
    lines.push(
      '## Recommended Mitigation Actions',
      '',
      ...report.mitigation_actions.map((a, i) => `${i + 1}. ${mitigationLabel(a, 'en')}`),
      '',
    );
  }

  return lines.join('\n');
}

export function buildLocalizedReportJson(data: ScenarioResponse, lang: Lang): Record<string, unknown> {
  if (lang === 'es') return data.report as unknown as Record<string, unknown>;
  const { report, evaluation, zones } = data;
  return {
    ...report,
    language: 'en',
    executive_summary: `${STATUS_COPY[evaluation.status].gist.en} ${reasonLabel(evaluation.reason, 'en')}`,
    honest_scope_notice: honestScopeLabel(data.scenario, report.honest_scope_notice_es, 'en'),
    mitigation_actions: report.mitigation_actions.map((a) => mitigationLabel(a, 'en')),
    checks: report.checks.map((c) => ({
      ...c,
      label: checkLabel(c.name, 'en'),
      detail: checkDetailLabel(c, 'en'),
    })),
    zones: zones.map((z) => ({
      ...z,
      zone_name: zoneLabel(z.zone_name, 'en'),
      mitigation_action: mitigationLabel(z.mitigation_action, 'en'),
    })),
  };
}

export function openPrintableBusinessPdf(
  data: ScenarioResponse,
  lang: Lang,
  status: AgentStatusResponse | null,
): void {
  const win = window.open('', '_blank', 'width=980,height=1120');
  if (!win) return;

  const isEn = lang === 'en';
  const { report, evaluation, zones } = data;
  const orgName = String(data.metadata.org_name ?? (isEn ? 'Sustainable Demo Enterprise' : 'Empresa Demo Sostenible'));
  const totalKwh = num(evaluation.metrics.total_kwh) ?? zones.reduce((s, z) => s + z.kwh, 0);
  const totalBaseKwh = num(evaluation.metrics.baseline_total_kwh) ?? zones.reduce((s, z) => s + z.baseline_kwh, 0);
  const totalScope2 = num(evaluation.metrics.total_scope2_kg) ?? zones.reduce((s, z) => s + z.scope2_emissions_kg, 0);
  const intensity = num(evaluation.metrics.carbon_intensity_kg_per_unit);
  const reduction = num(evaluation.metrics.reduction_pct);
  const passedCount = evaluation.checks.filter((c) => c.passed).length;

  const statusColor =
    evaluation.status === 'ELIGIBLE'
      ? '#059669'
      : evaluation.status === 'INCOMPLETE'
        ? '#D97706'
        : '#DC2626';

  const title = isEn ? 'Voluntary Scope 2 ESG Verification Report' : 'Reporte Voluntario ESG Scope 2 Verificado';
  const summaryText = isEn
    ? `${STATUS_COPY[evaluation.status].gist.en} ${reasonLabel(evaluation.reason, 'en')}`
    : `${STATUS_COPY[evaluation.status].gist.es} ${evaluation.reason}`;
  const scopeText = honestScopeLabel('business', report.honest_scope_notice_es, lang);

  const zonesRows = zones
    .map(
      (z) => `
      <tr>
        <td><strong>${escapeHtml(zoneLabel(z.zone_name, lang))}</strong></td>
        <td class="num">${fmt(z.kwh, 0)}</td>
        <td class="num muted">${fmt(z.baseline_kwh, 0)}</td>
        <td class="num">${fmt(z.scope2_emissions_kg, 2)}</td>
        <td class="num">${fmt(z.units_produced, 0)}</td>
        <td class="num">${fmt(z.intensity_kg_per_unit, 4)}</td>
        <td class="num" style="color:${z.reduction_pct >= 0 ? '#059669' : '#DC2626'};font-weight:600">${z.reduction_pct >= 0 ? '−' : '+'}${fmt(Math.abs(z.reduction_pct), 1)}%</td>
        <td>${escapeHtml(mitigationLabel(z.mitigation_action, lang))}</td>
      </tr>`,
    )
    .join('');

  const checksRows = evaluation.checks
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(checkLabel(c.name, lang))}</strong><div class="mono small muted">${escapeHtml(c.name)}</div></td>
        <td><span class="pill ${c.passed ? 'pass' : 'fail'}">${c.passed ? (isEn ? 'PASS' : 'OK') : (isEn ? 'FAIL' : 'FALLO')}</span></td>
        <td>${escapeHtml(checkDetailLabel(c, lang))}</td>
      </tr>`,
    )
    .join('');

  const mitigationItems = report.mitigation_actions
    .map((a) => `<li>${escapeHtml(mitigationLabel(a, lang))}</li>`)
    .join('');

  const regAddr = contractLabel(status?.contracts.evidence_registry);
  const poolAddr = contractLabel(status?.contracts.reward_pool);

  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<title>VERA — ${escapeHtml(report.report_id)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; color: #0F172A; margin: 0; padding: 28px; background: #FFFFFF; line-height: 1.45; font-size: 12px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0F172A; padding-bottom: 18px; margin-bottom: 22px; }
  .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.03em; color: #0F172A; }
  .brand span { color: #059669; }
  .subtitle { font-size: 11px; color: #475569; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.12em; }
  .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; font-weight: 700; font-size: 11px; color: #FFFFFF; background: ${statusColor}; letter-spacing: 0.06em; }
  .meta { text-align: right; font-size: 11px; color: #475569; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .small { font-size: 10px; }
  .muted { color: #64748B; }
  h1 { font-size: 20px; margin: 0 0 6px; letter-spacing: -0.02em; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; color: #334155; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; margin: 22px 0 12px; }
  .summary-box { background: #F8FAFC; border-left: 4px solid ${statusColor}; padding: 12px 16px; margin: 14px 0 18px; font-size: 12.5px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { border: 1px solid #E2E8F0; border-radius: 6px; padding: 12px; background: #FFFFFF; }
  .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748B; }
  .kpi-val { font-size: 18px; font-weight: 700; margin-top: 4px; color: #0F172A; }
  .kpi-sub { font-size: 10px; color: #64748B; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
  th { text-align: left; background: #F1F5F9; padding: 7px 8px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; border-bottom: 1px solid #CBD5E1; }
  td { padding: 7px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pill { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 9.5px; font-weight: 700; }
  .pill.pass { background: #DCFCE7; color: #166534; }
  .pill.fail { background: #FEE2E2; color: #991B1B; }
  .scope { background: #FFFBEB; border: 1px solid #FCD34D; border-radius: 6px; padding: 12px 14px; margin-top: 18px; font-size: 11px; color: #78350F; }
  .scope strong { display: block; text-transform: uppercase; font-size: 10px; letter-spacing: 0.08em; margin-bottom: 4px; color: #92400E; }
  ol { margin: 8px 0 0 18px; padding: 0; }
  ol li { margin-bottom: 6px; font-size: 11.5px; }
  .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #CBD5E1; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 10px; color: #475569; }
  .print-bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 16px; }
  .print-btn { background: #059669; color: #FFF; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer; font-size: 12px; }
  @media print { .print-bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">${isEn ? 'Save as PDF / Print' : 'Guardar como PDF / Imprimir'}</button>
  </div>

  <div class="header">
    <div>
      <div class="brand">VERA<span>.</span></div>
      <div class="subtitle">${isEn ? 'Verified Environmental Responsibility Agent · Concordium Testnet' : 'Agente Ambiental Verificable · Concordium Testnet'}</div>
    </div>
    <div class="meta">
      <div class="badge">${escapeHtml(STATUS_COPY[evaluation.status].word[lang].toUpperCase())}</div>
      <div class="mono small" style="margin-top:6px">${escapeHtml(report.report_id)}</div>
      <div class="small">${escapeHtml(report.generated_at)}</div>
    </div>
  </div>

  <h1>${escapeHtml(title)}</h1>
  <div class="muted">${isEn ? 'Organization:' : 'Organización:'} <strong>${escapeHtml(orgName)}</strong> · ${isEn ? 'Classification:' : 'Clasificación:'} <span class="mono">${escapeHtml(report.source_classification)}</span></div>

  <div class="summary-box">${escapeHtml(summaryText)}</div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">${isEn ? 'Total Electricity' : 'Energía Total'}</div>
      <div class="kpi-val">${fmt(totalKwh, 0)} kWh</div>
      <div class="kpi-sub">${isEn ? 'Baseline' : 'Línea base'}: ${fmt(totalBaseKwh, 0)} kWh</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${isEn ? 'Scope 2 Emissions' : 'Emisiones Scope 2'}</div>
      <div class="kpi-val">${fmt(totalScope2, 1)} kg</div>
      <div class="kpi-sub">CO₂e (${isEn ? 'estimated' : 'estimado'})</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${isEn ? 'Carbon Intensity' : 'Intensidad'}</div>
      <div class="kpi-val">${intensity !== null ? fmt(intensity, 3) : '—'}</div>
      <div class="kpi-sub">kg CO₂e / ${isEn ? 'unit' : 'unidad'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${isEn ? 'Reduction vs Base' : 'Reducción vs Base'}</div>
      <div class="kpi-val" style="color:${(reduction ?? 0) >= 0 ? '#059669' : '#DC2626'}">${reduction !== null ? `${fmt(reduction, 1)}%` : '—'}</div>
      <div class="kpi-sub">${passedCount}/${evaluation.checks.length} ${isEn ? 'rules passed' : 'reglas OK'}</div>
    </div>
  </div>

  <h2>${isEn ? 'Operational Zone Breakdown' : 'Desglose por Zonas Operativas'}</h2>
  <table>
    <thead>
      <tr>
        <th>${isEn ? 'Zone' : 'Zona'}</th>
        <th class="num">kWh</th>
        <th class="num">${isEn ? 'Base kWh' : 'Base kWh'}</th>
        <th class="num">Scope 2 (kg)</th>
        <th class="num">${isEn ? 'Units' : 'Unidades'}</th>
        <th class="num">${isEn ? 'Intensity' : 'Intensidad'}</th>
        <th class="num">${isEn ? 'Δ %' : 'Δ %'}</th>
        <th>${isEn ? 'Recommended Action' : 'Acción Recomendada'}</th>
      </tr>
    </thead>
    <tbody>${zonesRows}</tbody>
  </table>

  <h2>${isEn ? 'Deterministic Policy Audit' : 'Auditoría de Política Determinista'}</h2>
  <table>
    <thead>
      <tr>
        <th>${isEn ? 'Rule' : 'Regla'}</th>
        <th>${isEn ? 'Result' : 'Resultado'}</th>
        <th>${isEn ? 'Detail' : 'Detalle'}</th>
      </tr>
    </thead>
    <tbody>${checksRows}</tbody>
  </table>

  ${mitigationItems ? `<h2>${isEn ? 'Recommended Mitigation Plan' : 'Plan de Mitigación Recomendado'}</h2><ol>${mitigationItems}</ol>` : ''}

  <div class="scope">
    <strong>${isEn ? 'Honest Scope Disclosure' : 'Declaración de Alcance Honesto'}</strong>
    ${escapeHtml(scopeText)}
  </div>

  <div class="footer">
    <div>
      <div><strong>Policy Hash:</strong> <span class="mono">${escapeHtml(shortHash(report.policy_hash, 16, 12))}</span></div>
      <div><strong>Evidence Root:</strong> <span class="mono">${escapeHtml(shortHash(report.evidence_root, 16, 12))}</span></div>
    </div>
    <div style="text-align:right">
      <div><strong>Concordium Network:</strong> ${escapeHtml(status?.concordium_network ?? 'testnet')}</div>
      <div><strong>Contracts:</strong> <span class="mono">Registry ${escapeHtml(regAddr)} · Pool ${escapeHtml(poolAddr)}</span></div>
    </div>
  </div>

  <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
