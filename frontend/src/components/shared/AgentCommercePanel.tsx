import { ArrowUpRight, CheckCircle2, Coins, Eye, Loader2, Network, ShieldAlert, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Dialog } from '@/components/shared/Dialog';
import { postA2aRpc, postX402DemoPurchase } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { ScenarioKind, X402DemoResponse } from '@/types/vera';

export interface AgentCommercePanelProps {
  readonly theme: 'home' | 'business';
  readonly scenario: ScenarioKind;
}

export function AgentCommercePanel({ theme, scenario }: AgentCommercePanelProps) {
  const { lang } = useI18n();
  const isEs = lang === 'es';
  const isHome = theme === 'home';

  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<'verified' | 'rogue' | 'a2a'>('verified');
  const [running, setRunning] = useState<'verified' | 'rogue' | 'a2a' | null>(null);
  const [x402Result, setX402Result] = useState<X402DemoResponse | null>(null);
  const [a2aResult, setA2aResult] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const cardClass = isHome
    ? 'rounded-[28px] bg-surface p-6 ring-1 ring-line sm:p-7'
    : 'border border-line bg-surface p-5 sm:p-6';

  const runX402 = async (buyerMode: 'verified_agent' | 'unverified_agent') => {
    const kind = buyerMode === 'verified_agent' ? 'verified' : 'rogue';
    setModalKind(kind);
    setModalOpen(true);
    setRunning(kind);
    setX402Result(null);
    setErr(null);
    try {
      const res = await postX402DemoPurchase(scenario, buyerMode);
      setX402Result(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'x402 request failed');
    } finally {
      setRunning(null);
    }
  };

  const runA2a = async () => {
    setModalKind('a2a');
    setModalOpen(true);
    setRunning('a2a');
    setA2aResult(null);
    setErr(null);
    try {
      const res = await postA2aRpc('tasks/send', { scenario });
      setA2aResult(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'A2A request failed');
    } finally {
      setRunning(null);
    }
  };

  const modalTitle =
    modalKind === 'verified'
      ? isEs
        ? 'Compra Autónoma x402 (Agente Verificado)'
        : 'Autonomous x402 Purchase (Verified Agent)'
      : modalKind === 'rogue'
        ? isEs
          ? 'Gate de Seguridad — Agente No Verificado'
          : 'Security Gate — Unverified Rogue Agent'
        : 'A2A JSON-RPC 2.0 (POST /a2a)';

  const liveProgressLabels =
    modalKind === 'verified'
      ? isEs
        ? [
            'Ejecutando 5 verificaciones en Agent Registry MCP…',
            'Recibiendo reto HTTP 402 Payment Required (0.1 CCD)…',
            'Firmando y finalizando TransferWithMemo en Concordium Testnet…',
          ]
        : [
            'Running 5 Concordium Agent Registry MCP checks…',
            'Receiving HTTP 402 Payment Required challenge (0.1 CCD)…',
            'Signing & finalizing TransferWithMemo on Concordium Testnet…',
          ]
      : isEs
        ? ['Inspeccionando credenciales del agente contra CIS-8004…']
        : ['Inspecting peer agent credentials against CIS-8004…'];

  return (
    <section className={cardClass} aria-label="Agent Commerce A2A MCP x402">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-acc">
            <Network className="h-3.5 w-3.5" />
            {isEs
              ? 'Comercio Agente-a-Agente · A2A + Agent Registry MCP + x402'
              : 'Agent-to-Agent Commerce · A2A + Agent Registry MCP + x402'}
          </div>
          <h2 className={isHome ? 'font-display text-xl font-semibold sm:text-2xl' : 'text-lg font-semibold'}>
            {isEs
              ? 'Verificar 5 chequeos antes de operar y pagar auditorías vía x402'
              : 'Verify 5 Registry Checks Before Dealing & Pay for Audits via x402'}
          </h2>
          <p className="max-w-2xl text-[13px] leading-relaxed text-mute">
            {isEs
              ? 'Otro agente solicita el certificado ESG vía HTTP 402 (x402). VERA primero ejecuta las 5 comprobaciones del Agent Registry MCP (Workshop 6) y solo cobra 0.1 CCD con memo auditable on-chain si el agente comprador está verificado.'
              : 'A peer agent requests a certified ESG audit over HTTP 402 (x402). VERA first runs the 5 Concordium Agent Registry MCP checks (Workshop 6) and only settles 0.1 CCD with an auditable on-chain memo if the buyer is verified.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            disabled={running !== null}
            onClick={() => void runX402('verified_agent')}
            className={
              isHome
                ? 'inline-flex items-center gap-1.5 rounded-full bg-acc px-4 py-2 text-[12.5px] font-semibold text-acc-ink transition hover:opacity-90 disabled:opacity-50'
                : 'inline-flex items-center gap-1.5 bg-acc px-3.5 py-2 text-[12.5px] font-semibold text-acc-ink transition hover:opacity-90 disabled:opacity-50'
            }
          >
            {running === 'verified' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Coins className="h-3.5 w-3.5" />}
            {isEs ? 'Comprar vía x402 (Agente Verificado)' : 'Run x402 Purchase (Verified Agent)'}
          </button>

          <button
            type="button"
            disabled={running !== null}
            onClick={() => void runX402('unverified_agent')}
            className={
              isHome
                ? 'inline-flex items-center gap-1.5 rounded-full bg-fg/5 px-3.5 py-2 text-[12.5px] font-semibold text-fg ring-1 ring-line transition hover:bg-fg/10 disabled:opacity-50'
                : 'inline-flex items-center gap-1.5 border border-line px-3.5 py-2 text-[12.5px] font-medium text-fg transition hover:border-bad hover:text-bad disabled:opacity-50'
            }
          >
            {running === 'rogue' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {isEs ? 'Probar Agente No Verificado' : 'Test Rogue Agent (Blocked)'}
          </button>

          <button
            type="button"
            disabled={running !== null}
            onClick={() => void runA2a()}
            className={
              isHome
                ? 'inline-flex items-center gap-1.5 rounded-full bg-fg/5 px-3.5 py-2 font-mono text-[12px] font-medium text-fg ring-1 ring-line transition hover:bg-fg/10 disabled:opacity-50'
                : 'inline-flex items-center gap-1.5 border border-line px-3.5 py-2 font-mono text-[12px] text-fg transition hover:border-fg disabled:opacity-50'
            }
          >
            {running === 'a2a' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Network className="h-3.5 w-3.5" />}
            POST /a2a
          </button>
        </div>
      </div>

      {/* Compact Last Result Strip with button to re-open animated modal */}
      {x402Result && !modalOpen && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg/70 px-4 py-3 ring-1 ring-line text-[12.5px]">
          <div className="flex items-center gap-2">
            {x402Result.ok ? (
              <CheckCircle2 className="h-4 w-4 text-acc" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-bad" />
            )}
            <span className="font-medium text-fg">
              {x402Result.ok
                ? `${x402Result.certificate?.certificate_id} · 5/5 APPROVED`
                : isEs
                  ? 'Agente no verificado bloqueado (HTTP 403 · 0/5)'
                  : 'Unverified rogue agent blocked (HTTP 403 · 0/5)'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {x402Result.certificate && (
              <a
                href={x402Result.certificate.x402_receipt.tx_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold text-acc hover:underline"
              >
                CCDScan Memo Tx <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-fg hover:text-acc"
            >
              <Eye className="h-3.5 w-3.5" />
              {isEs ? 'Ver detalle' : 'Inspect'}
            </button>
          </div>
        </div>
      )}

      {/* Animated Live Pop-up Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        eyebrow="Concordium Testnet · A2A + MCP + x402"
        title={modalTitle}
      >
        {err && (
          <div className="rounded-xl bg-[color-mix(in_oklab,var(--bad)_10%,transparent)] px-3.5 py-2.5 text-[12.5px] text-bad">
            {err}
          </div>
        )}

        {/* Live Animated Execution State */}
        {running !== null && (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--acc)_15%,transparent)] text-acc">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
              <div>
                <div className="text-sm font-semibold text-fg">
                  {isEs ? 'Ejecutando protocolo en vivo…' : 'Executing live protocol on Concordium Testnet…'}
                </div>
                <div className="text-[12px] text-mute">
                  {isEs ? 'Esto puede tardar ~10–15 segundos mientras finaliza el bloque.' : 'This takes ~10–15 seconds while the block finalizes.'}
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {liveProgressLabels.map((label, idx) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.6, duration: 0.35 }}
                  className="flex items-center gap-2.5 rounded-xl bg-bg/70 px-3.5 py-2.5 text-[12.5px] ring-1 ring-line"
                >
                  <span className="h-2 w-2 rounded-full bg-acc animate-pulse" />
                  <span className="text-fg">{label}</span>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Animated x402 + 5-Check Results */}
        {running === null && modalKind !== 'a2a' && x402Result && (
          <div className="space-y-4">
            {/* Status Banner */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 24 }}
              className={`flex items-center justify-between gap-3 rounded-2xl p-4 ring-1 ${
                x402Result.ok
                  ? 'bg-[color-mix(in_oklab,var(--acc)_10%,transparent)] ring-[color-mix(in_oklab,var(--acc)_35%,transparent)]'
                  : 'bg-[color-mix(in_oklab,var(--bad)_10%,transparent)] ring-[color-mix(in_oklab,var(--bad)_35%,transparent)]'
              }`}
            >
              <div className="flex items-center gap-3">
                {x402Result.ok ? (
                  <Sparkles className="h-5 w-5 text-acc shrink-0" />
                ) : (
                  <ShieldAlert className="h-5 w-5 text-bad shrink-0" />
                )}
                <div>
                  <div className={`text-sm font-semibold ${x402Result.ok ? 'text-acc' : 'text-bad'}`}>
                    {x402Result.ok
                      ? isEs
                        ? 'Pago x402 Confirmado y Certificado Emitido (200 OK)'
                        : 'x402 Payment Confirmed & Certificate Issued (200 OK)'
                      : isEs
                        ? 'HTTP 403 — Agente Bloqueado Automáticamente'
                        : 'HTTP 403 — Rogue Agent Automatically Blocked'}
                  </div>
                  <div className="text-[12px] text-mute">{x402Result.verification.reason}</div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11.5px] font-bold text-fg">
                {x402Result.verification.passed_count}/{x402Result.verification.total_checks}
              </span>
            </motion.div>

            {/* Staggered 5 Checks */}
            <div className="rounded-2xl bg-bg/70 p-4 ring-1 ring-line">
              <div className="mb-2.5 inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-fg">
                <ShieldCheck className="h-4 w-4 text-acc" />
                {isEs ? '5 Verificaciones del Agent Registry MCP (Workshop 6)' : '5 Agent Registry MCP Checks (Workshop 6)'}
              </div>
              <ul className="space-y-2">
                {x402Result.verification.checks.map((chk, idx) => (
                  <motion.li
                    key={chk.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.08, type: 'spring', stiffness: 320, damping: 26 }}
                    className="flex items-start gap-2.5 rounded-lg bg-surface/70 px-3 py-2 text-[12px] ring-1 ring-line/60"
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-acc" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-fg">{chk.name}</div>
                      <div className="truncate font-mono text-[11px] text-mute">{chk.observed}</div>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </div>

            {/* Staggered 4-Step x402 Pipeline + Certificate */}
            {x402Result.ok && x402Result.steps && (
              <div className="space-y-3">
                <ol className="space-y-1.5 text-[12px]">
                  {x402Result.steps.map((st, idx) => (
                    <motion.li
                      key={st.step}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.42 + idx * 0.09 }}
                      className="flex items-center justify-between gap-2 rounded-xl bg-bg/70 px-3 py-2 ring-1 ring-line"
                    >
                      <span className="text-fg">
                        <strong className="font-mono text-acc">{st.step}.</strong> {st.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-mute">{st.status}</span>
                    </motion.li>
                  ))}
                </ol>

                {x402Result.certificate && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.8 }}
                    className="rounded-2xl bg-[color-mix(in_oklab,var(--acc)_10%,transparent)] p-4 ring-1 ring-[color-mix(in_oklab,var(--acc)_35%,transparent)] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12.5px] font-bold text-fg">
                        {x402Result.certificate.certificate_id}
                      </span>
                      <a
                        href={x402Result.certificate.x402_receipt.tx_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-acc px-3 py-1 font-mono text-[11.5px] font-semibold text-acc-ink transition hover:opacity-90"
                      >
                        CCDScan Memo Tx <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    <div className="truncate font-mono text-[11.5px] text-mute">
                      Memo: {x402Result.certificate.x402_receipt.memo}
                    </div>
                    <div className="truncate font-mono text-[11px] text-mute">
                      Signature SHA-256: {x402Result.certificate.signature_sha256}
                    </div>
                  </motion.div>
                )}
              </div>
            )}
          </div>
        )}

        {/* A2A JSON-RPC Result */}
        {running === null && modalKind === 'a2a' && a2aResult && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-acc">
              JSON-RPC 2.0 · method: tasks/send
            </div>
            <pre className="max-h-80 overflow-auto rounded-xl bg-bg/80 p-3.5 font-mono text-[11.5px] leading-relaxed text-fg ring-1 ring-line">
              {JSON.stringify(a2aResult, null, 2)}
            </pre>
          </motion.div>
        )}
      </Dialog>
    </section>
  );
}
