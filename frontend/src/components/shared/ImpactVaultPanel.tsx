import { ArrowUpRight, Bot, Download, FileCode2, FileText, Leaf, Loader2, Lock, Printer, Radio, ShieldCheck, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Dialog } from '@/components/shared/Dialog';
import { getEuAiActArt12 } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { AgentStatusResponse, ImpactSplit, ImpactTreasuryResponse, SettlementResponse } from '@/types/vera';

interface ImpactPreset {
  readonly id: string;
  readonly labelEn: string;
  readonly labelEs: string;
  readonly split: ImpactSplit;
}

const PRESETS: readonly ImpactPreset[] = [
  {
    id: 'balanced',
    labelEn: 'Balanced (50% Sensors · 30% Trees · 20% Reserve)',
    labelEs: 'Balanceado (50% Sensores · 30% Árboles · 20% Reserva)',
    split: { sensors_bps: 5000, reforestation_bps: 3000, reserve_bps: 2000 },
  },
  {
    id: 'schools',
    labelEn: '100% School Air Sensors',
    labelEs: '100% Sensores en Escuelas',
    split: { sensors_bps: 10000, reforestation_bps: 0, reserve_bps: 0 },
  },
  {
    id: 'trees',
    labelEn: '100% Verified Reforestation',
    labelEs: '100% Reforestación Verificada',
    split: { sensors_bps: 0, reforestation_bps: 10000, reserve_bps: 0 },
  },
  {
    id: 'reserve',
    labelEn: '50% Sensors · 50% Agent Reserve',
    labelEs: '50% Sensores · 50% Reserva Agente',
    split: { sensors_bps: 5000, reforestation_bps: 0, reserve_bps: 5000 },
  },
];

function sameSplit(a: ImpactSplit, b: ImpactSplit): boolean {
  return (
    a.sensors_bps === b.sensors_bps &&
    a.reforestation_bps === b.reforestation_bps &&
    a.reserve_bps === b.reserve_bps
  );
}

function txUrl(explorerBase: string, hash?: string | null): string | null {
  if (!hash) return null;
  const base = explorerBase.replace(/\/+$/, '');
  return `${base}/?dcount=1&dentity=transaction&dhash=${hash}`;
}

function shortHash(hash?: string | null): string {
  if (!hash) return '—';
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildArt12Markdown(bundle: Record<string, unknown>, isEs: boolean): string {
  const acc = (bundle.agent_accountability ?? {}) as Record<string, unknown>;
  const bound = (bundle.deterministic_vs_ai_boundary ?? {}) as Record<string, unknown>;
  const trail = (bundle.onchain_audit_trail ?? {}) as Record<string, unknown>;
  return [
    `# ${isEs ? 'Expediente de Cumplimiento — EU AI Act Artículo 12 (Record-Keeping)' : 'Compliance Dossier — EU AI Act Article 12 (Record-Keeping)'}`,
    '',
    `- **${isEs ? 'Norma' : 'Standard'}:** ${String(bundle.standard ?? '')}`,
    `- **${isEs ? 'Generado' : 'Generated At'}:** ${String(bundle.generated_at ?? '')}`,
    '',
    `## 1. ${isEs ? 'Identidad y Ruta Legal al Responsable' : 'Agent Identity & Lawful Owner Route'}`,
    `- **Agent ID:** #${String(acc.agent_id ?? '')} (${String(acc.agent_display_name ?? '')})`,
    `- **Concordium Account:** \`${String(acc.concordium_account ?? '')}\``,
    `- **Agent Card SHA-256:** \`${String(acc.agent_card_sha256 ?? '')}\``,
    `- **${isEs ? 'Ruta Legal' : 'Lawful Disclosure Route'}:** ${String(acc.lawful_owner_route ?? '')}`,
    '',
    `## 2. ${isEs ? 'Separación Determinista vs. IA' : 'Deterministic vs. AI Boundary'}`,
    `- **Policy Version:** \`${String(bound.policy_version ?? '')}\``,
    `- **Policy Hash:** \`${String(bound.policy_hash ?? 'N/A')}\``,
    `- **Deterministic Policy Engine Controls Payout:** \`${String(bound.deterministic_policy_engine_controls_payout ?? true)}\``,
    `- **LLM Has Payout Authority:** \`${String(bound.llm_has_payout_authority ?? false)}\``,
    '',
    `## 3. ${isEs ? 'Cadena Inmutable On-Chain (Concordium Testnet)' : 'Immutable On-Chain Audit Trail (Concordium Testnet)'}`,
    `- **Evidence Registry Tx:** \`${String(trail.evidence_tx_hash ?? 'N/A')}\``,
    `- **Reward Pool Tx:** \`${String(trail.reward_tx_hash ?? 'N/A')}\``,
    `- **EU AI Act Art. 12 Log Hash:** \`${String(trail.art12_log_hash ?? 'N/A')}\``,
    `- **Native RegisterData Tx:** \`${String(trail.art12_register_data_tx_hash ?? 'N/A')}\``,
    `- **Impact Treasury Tx:** \`${String(trail.impact_tx_hash ?? 'N/A')}\``,
    '',
  ].join('\n');
}

function openArt12PrintablePdf(bundle: Record<string, unknown>, isEs: boolean): void {
  const acc = (bundle.agent_accountability ?? {}) as Record<string, unknown>;
  const bound = (bundle.deterministic_vs_ai_boundary ?? {}) as Record<string, unknown>;
  const trail = (bundle.onchain_audit_trail ?? {}) as Record<string, unknown>;
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) return;

  const html = `<!doctype html>
<html lang="${isEs ? 'es' : 'en'}">
<head>
<meta charset="utf-8" />
<title>VERA — EU AI Act Article 12 Compliance Record</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; margin: 36px; line-height: 1.5; }
  .badge { display: inline-block; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
  h1 { font-size: 22px; margin: 12px 0 4px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; color: #047857; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 24px; }
  .meta { color: #475569; font-size: 12px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12.5px; }
  td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  td.k { width: 32%; font-weight: 600; color: #334155; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; word-break: break-all; background: #f8fafc; padding: 2px 5px; border-radius: 4px; }
  .box { background: #f8fafc; border-left: 3px solid #059669; padding: 12px 14px; font-size: 12.5px; margin-top: 10px; }
  @media print { body { margin: 18px; } }
</style>
</head>
<body>
  <span class="badge">VERA · Concordium Layer 1</span>
  <h1>${isEs ? 'Expediente de Cumplimiento — EU AI Act Artículo 12' : 'Compliance Dossier — EU AI Act Article 12 (Record-Keeping)'}</h1>
  <div class="meta">${escapeHtml(String(bundle.standard ?? ''))} · ${escapeHtml(String(bundle.generated_at ?? ''))}</div>

  <h2>1. ${isEs ? 'Identidad del Agente y Ruta Legal al Responsable' : 'Agent Accountability & Lawful Owner Route'}</h2>
  <table>
    <tr><td class="k">Agent ID (CIS-8004)</td><td><code>#${escapeHtml(String(acc.agent_id ?? ''))}</code> — ${escapeHtml(String(acc.agent_display_name ?? ''))}</td></tr>
    <tr><td class="k">Concordium Account</td><td><code>${escapeHtml(String(acc.concordium_account ?? ''))}</code></td></tr>
    <tr><td class="k">Agent Card SHA-256</td><td><code>${escapeHtml(String(acc.agent_card_sha256 ?? ''))}</code></td></tr>
  </table>
  <div class="box">${escapeHtml(String(acc.lawful_owner_route ?? ''))}</div>

  <h2>2. ${isEs ? 'Separación Determinista vs. IA' : 'Deterministic vs. AI Authority Boundary'}</h2>
  <table>
    <tr><td class="k">Policy Version</td><td><code>${escapeHtml(String(bound.policy_version ?? ''))}</code></td></tr>
    <tr><td class="k">Policy Hash</td><td><code>${escapeHtml(String(bound.policy_hash ?? 'N/A'))}</code></td></tr>
    <tr><td class="k">Deterministic Engine Controls Payout</td><td><strong>${bound.deterministic_policy_engine_controls_payout ? 'YES (Verified)' : 'NO'}</strong></td></tr>
    <tr><td class="k">LLM Payout Authority</td><td><strong>${bound.llm_has_payout_authority ? 'YES' : 'NO (Strictly Prohibited)'}</strong></td></tr>
  </table>

  <h2>3. ${isEs ? 'Evidencia Inmutable en Concordium Testnet' : 'Immutable On-Chain Trail (Concordium Testnet)'}</h2>
  <table>
    <tr><td class="k">1. Evidence Registry Tx</td><td><code>${escapeHtml(String(trail.evidence_tx_hash ?? 'N/A'))}</code></td></tr>
    <tr><td class="k">2. Reward Pool Tx</td><td><code>${escapeHtml(String(trail.reward_tx_hash ?? 'N/A'))}</code></td></tr>
    <tr><td class="k">3. Art. 12 Log SHA-256</td><td><code>${escapeHtml(String(trail.art12_log_hash ?? 'N/A'))}</code></td></tr>
    <tr><td class="k">3b. Native RegisterData Tx</td><td><code>${escapeHtml(String(trail.art12_register_data_tx_hash ?? 'N/A'))}</code></td></tr>
    <tr><td class="k">4. Impact Treasury Tx</td><td><code>${escapeHtml(String(trail.impact_tx_hash ?? 'N/A'))}</code></td></tr>
  </table>
  <script>window.onload = () => window.print();</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export interface ImpactVaultPanelProps {
  readonly theme: 'home' | 'business';
  readonly treasury: ImpactTreasuryResponse | null;
  readonly split: ImpactSplit;
  readonly onChangeSplit: (next: ImpactSplit) => void;
  readonly settledResult?: SettlementResponse | null;
  readonly status?: AgentStatusResponse | null;
}

export function ImpactVaultPanel({
  theme,
  treasury,
  split,
  onChangeSplit,
  settledResult,
  status,
}: ImpactVaultPanelProps) {
  const { lang } = useI18n();
  const isEs = lang === 'es';
  const [art12Open, setArt12Open] = useState(false);
  const [art12Loading, setArt12Loading] = useState(false);
  const [art12Bundle, setArt12Bundle] = useState<Record<string, unknown> | null>(null);

  const explorerBase = status?.explorer_base_url ?? 'https://testnet.ccdscan.io';
  const isHome = theme === 'home';

  const cardClass = isHome
    ? 'rounded-[28px] bg-surface p-6 ring-1 ring-line sm:p-7'
    : 'border border-line bg-surface p-5 sm:p-6';

  const pillBase = isHome
    ? 'rounded-full px-3.5 py-1.5 text-[12px] font-medium transition'
    : 'border px-3 py-1.5 font-mono text-[11.5px] transition';

  const openArt12Modal = async () => {
    const targetId = settledResult?.evidence_id ?? 'latest';
    setArt12Open(true);
    setArt12Loading(true);
    try {
      setArt12Bundle(await getEuAiActArt12(targetId));
    } finally {
      setArt12Loading(false);
    }
  };

  const downloadBlob = (content: string, mime: string, ext: string) => {
    const targetId = settledResult?.evidence_id ?? 'latest';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VERA-EU-AI-Act-Art12-${targetId}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const causeIcons = [Radio, Leaf, Wallet] as const;
  const pctValues = [split.sensors_bps / 100, split.reforestation_bps / 100, split.reserve_bps / 100];

  const txItems = settledResult
    ? [
        { label: isEs ? '1. Evidencia' : '1. Evidence', hash: settledResult.evidence_tx_hash },
        { label: isEs ? '2. Premio CCD' : '2. Reward CCD', hash: settledResult.tx_hash },
        { label: '3. EU AI Act Art. 12', hash: settledResult.art12_register_data_tx_hash },
        { label: isEs ? '4. Impacto On-Chain' : '4. Impact Routing', hash: settledResult.impact_tx_hash },
      ].filter((item) => Boolean(item.hash))
    : [];

  const trail = (art12Bundle?.onchain_audit_trail ?? {}) as Record<string, unknown>;
  const acc = (art12Bundle?.agent_accountability ?? {}) as Record<string, unknown>;

  return (
    <section className={cardClass} aria-label="Autonomous Impact Vault">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-acc">
            <Bot className="h-3.5 w-3.5" />
            {isEs ? 'Bóveda de Agente Personal · Cero Wallets' : 'Personal Agent Vault · Zero-Wallet UX'}
          </div>
          <h2 className={isHome ? 'font-display text-xl font-semibold sm:text-2xl' : 'text-lg font-semibold'}>
            {isEs
              ? '¿A dónde van los CCD que ganas? Tu agente los enruta con reglas on-chain.'
              : 'Where do your earned CCD go? Your agent routes them under on-chain rules.'}
          </h2>
          <p className="max-w-2xl text-[13px] leading-relaxed text-mute">
            {isEs
              ? 'No necesitas instalar billeteras ni pagar gas. Elige cómo tu agente distribuye tus recompensas entre causas en lista blanca bajo límites de gasto acotado (Bounded Spends).'
              : 'No browser wallet or gas fees required. Choose how your personal agent splits verified rewards across whitelisted causes under on-chain Bounded Spend guardrails.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {treasury?.contract.ccdscan_url && (
            <a
              href={treasury.contract.ccdscan_url}
              target="_blank"
              rel="noreferrer"
              className={
                isHome
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-fg/5 px-3 py-1.5 font-mono text-[11.5px] font-medium text-fg ring-1 ring-line transition hover:bg-fg/10'
                  : 'inline-flex items-center gap-1.5 border border-line px-3 py-1.5 font-mono text-[11.5px] text-fg transition hover:border-fg'
              }
            >
              impact_treasury &lt;{treasury.contract.index},{treasury.contract.subindex}&gt;
              <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />
            </a>
          )}
          <button
            type="button"
            onClick={() => void openArt12Modal()}
            className={
              isHome
                ? 'inline-flex items-center gap-1.5 rounded-full bg-acc px-3.5 py-1.5 text-[12px] font-semibold text-acc-ink transition hover:opacity-90'
                : 'inline-flex items-center gap-1.5 bg-acc px-3.5 py-1.5 text-[12px] font-semibold text-acc-ink transition hover:opacity-90'
            }
          >
            <Download className="h-3.5 w-3.5" />
            {isEs ? 'Expediente EU AI Act Art. 12' : 'EU AI Act Art. 12 Record'}
          </button>
        </div>
      </div>

      {/* Policy presets */}
      <div className="mt-4 flex flex-wrap gap-2">
        {PRESETS.map((preset) => {
          const active = sameSplit(split, preset.split);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeSplit(preset.split)}
              className={`${pillBase} ${
                active
                  ? 'bg-acc text-acc-ink border-acc font-semibold'
                  : 'bg-bg/60 text-fg border-line ring-1 ring-line hover:border-acc/60'
              }`}
            >
              {isEs ? preset.labelEs : preset.labelEn}
            </button>
          );
        })}
      </div>

      {/* 3 Whitelisted Cause Cards with animated progress bars */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {(treasury?.causes ?? [
          {
            cause_id: 0,
            slug: 'community_sensors',
            name_en: 'Community Air Sensors (Schools)',
            name_es: 'Sensores de Aire Comunitarios (Escuelas)',
            description_en: 'Funds ESP8266 + MQ-135 kits for public schools and local neighborhoods.',
            description_es: 'Financia kits ESP8266 + MQ-135 para colegios públicos y barrios locales.',
            total_micro_ccd: 0,
            total_ccd: 0,
            active: true,
          },
          {
            cause_id: 1,
            slug: 'verified_reforestation',
            name_en: 'Verified Local Reforestation',
            name_es: 'Reforestación Local Verificada',
            description_en: 'Traceable on-chain micro-grants for native tree planting & watershed care.',
            description_es: 'Micro-aportes trazables on-chain para siembra nativa y cuidado de cuencas.',
            total_micro_ccd: 0,
            total_ccd: 0,
            active: true,
          },
          {
            cause_id: 2,
            slug: 'agent_reserve',
            name_en: 'Personal Agent Reserve (x402 / Rebates)',
            name_es: 'Reserva del Agente Personal (x402 / Bonos)',
            description_en: 'Autonomous balance your agent can spend on verified x402 services or eco-rebates.',
            description_es: 'Saldo autónomo que tu agente puede gastar en servicios x402 verificados o bonos verdes.',
            total_micro_ccd: 0,
            total_ccd: 0,
            active: true,
          },
        ]).map((cause, idx) => {
          const Icon = causeIcons[idx] ?? Leaf;
          const pct = pctValues[idx] ?? 0;
          return (
            <div
              key={cause.slug}
              className={
                isHome
                  ? 'flex flex-col justify-between rounded-2xl bg-bg/70 p-4 ring-1 ring-line'
                  : 'flex flex-col justify-between border border-line bg-bg/60 p-4'
              }
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-fg">
                    <Icon className="h-3.5 w-3.5 text-acc" />
                    {isEs ? cause.name_es : cause.name_en}
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-acc">{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-fg/10">
                  <motion.div
                    className="h-full rounded-full bg-acc"
                    initial={false}
                    animate={{ width: `${pct}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                  />
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-mute">
                  {isEs ? cause.description_es : cause.description_en}
                </p>
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2.5">
                <span className="text-[11px] uppercase tracking-wider text-mute">
                  {isEs ? 'Acumulado' : 'Routed total'}
                </span>
                <span className="font-mono text-[13.5px] font-semibold text-fg">
                  {cause.total_ccd.toFixed(2)} CCD
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bounded Spend Guardrails Footer */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[11.5px] text-mute">
        <span className="inline-flex items-center gap-1 font-medium text-fg">
          <Lock className="h-3.5 w-3.5 text-acc" />
          {isEs ? 'Gasto Acotado (Bounded Spends):' : 'Bounded Spends Guardrails:'}
        </span>
        <span>
          {isEs ? 'Tope por tx' : 'Max/tx'}:{' '}
          <strong className="font-mono text-fg">
            {treasury?.bounded_spend_policy.max_single_allocation_ccd ?? 25} CCD
          </strong>
        </span>
        <span>
          {isEs ? 'Presupuesto máx.' : 'Budget cap'}:{' '}
          <strong className="font-mono text-fg">
            {treasury?.bounded_spend_policy.total_budget_cap_ccd ?? 500} CCD
          </strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5 text-acc" />
          {isEs
            ? 'Solo causas en lista blanca · Listo para Protocol-Level Locks 2027'
            : 'Whitelist-only · Ready for Concordium Protocol-Level Locks 2027'}
        </span>
      </div>

      {/* 4-Transaction On-Chain Proof Strip when settled */}
      {txItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={
            isHome
              ? 'mt-4 rounded-2xl bg-[color-mix(in_oklab,var(--acc)_9%,transparent)] p-3.5 ring-1 ring-[color-mix(in_oklab,var(--acc)_30%,transparent)]'
              : 'mt-4 border border-acc/40 bg-[color-mix(in_oklab,var(--acc)_7%,var(--bg))] p-3.5'
          }
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-acc">
            {isEs
              ? 'Cadena On-Chain Confirmada (Evidencia → Premio → EU AI Act Art. 12 → Impacto)'
              : 'Confirmed On-Chain Trail (Evidence → Reward → EU AI Act Art. 12 → Impact)'}
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {txItems.map((item) => {
              const href = txUrl(explorerBase, item.hash);
              return (
                <a
                  key={item.label}
                  href={href ?? '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface/80 px-2.5 py-1.5 font-mono text-[11.5px] text-fg ring-1 ring-line transition hover:ring-acc"
                >
                  <span className="truncate font-sans text-[11px] font-medium text-mute">{item.label}</span>
                  <span className="inline-flex items-center gap-1 shrink-0 font-semibold text-fg">
                    {shortHash(item.hash)}
                    <ArrowUpRight className="h-3 w-3 text-acc" />
                  </span>
                </a>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* EU AI Act Article 12 Modal with PDF / Markdown / JSON export */}
      <Dialog
        open={art12Open}
        onClose={() => setArt12Open(false)}
        eyebrow="Regulation (EU) 2024/1689 · Article 12 (Record-Keeping)"
        title={isEs ? 'Expediente de Cumplimiento EU AI Act Art. 12' : 'EU AI Act Article 12 Compliance Dossier'}
      >
        {art12Loading ? (
          <div className="flex items-center gap-2.5 py-8 text-sm text-mute">
            <Loader2 className="h-4 w-4 animate-spin text-acc" />
            {isEs ? 'Cargando expediente de cumplimiento…' : 'Loading compliance dossier…'}
          </div>
        ) : art12Bundle ? (
          <div className="space-y-4">
            {/* Export bar: PDF + Markdown + JSON */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
              <button
                type="button"
                onClick={() => openArt12PrintablePdf(art12Bundle, isEs)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-acc px-3.5 py-2 text-[12.5px] font-semibold text-acc-ink transition hover:opacity-90"
              >
                <Printer className="h-3.5 w-3.5" />
                {isEs ? 'Descargar PDF Oficial' : 'Download Official PDF'}
              </button>
              <button
                type="button"
                onClick={() => downloadBlob(buildArt12Markdown(art12Bundle, isEs), 'text/markdown', 'md')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-fg/5 px-3 py-2 text-[12px] font-medium text-fg ring-1 ring-line transition hover:bg-fg/10"
              >
                <FileText className="h-3.5 w-3.5" />
                Markdown (.md)
              </button>
              <button
                type="button"
                onClick={() => downloadBlob(JSON.stringify(art12Bundle, null, 2), 'application/json', 'json')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-fg/5 px-3 py-2 text-[12px] font-medium text-fg ring-1 ring-line transition hover:bg-fg/10"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                JSON (.json)
              </button>
            </div>

            <div className="rounded-xl bg-bg/70 p-3.5 text-[12.5px] ring-1 ring-line space-y-1.5">
              <div className="font-semibold text-fg">
                {isEs ? 'Identidad y Ruta Legal (Concordium Privacy Guardians)' : 'Accountable Identity & Lawful Route'}
              </div>
              <div className="font-mono text-[11.5px] text-mute">
                Agent #{String(acc.agent_id ?? '')} · {String(acc.concordium_account ?? '')}
              </div>
              <p className="text-[12px] text-mute">{String(acc.lawful_owner_route ?? '')}</p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 text-[12px]">
              {[
                { label: '1. Evidence Registry Tx', hash: trail.evidence_tx_hash as string | null, url: trail.evidence_tx_url as string | null },
                { label: '2. Reward Pool Tx', hash: trail.reward_tx_hash as string | null, url: trail.reward_tx_url as string | null },
                { label: '3. Native RegisterData (Art. 12)', hash: trail.art12_register_data_tx_hash as string | null, url: trail.art12_register_data_tx_url as string | null },
                { label: '4. Impact Treasury Tx', hash: trail.impact_tx_hash as string | null, url: trail.impact_tx_url as string | null },
              ].map((row) => (
                <div key={row.label} className="rounded-lg bg-bg/60 p-2.5 ring-1 ring-line">
                  <div className="text-[11px] font-medium text-mute">{row.label}</div>
                  {row.url && row.hash ? (
                    <a
                      href={row.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold text-acc hover:underline"
                    >
                      {shortHash(row.hash)} <ArrowUpRight className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="mt-0.5 block font-mono text-[11.5px] text-mute">
                      {isEs ? 'Liquida un escenario para anclar' : 'Settle a scenario to anchor'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Dialog>
    </section>
  );
}
