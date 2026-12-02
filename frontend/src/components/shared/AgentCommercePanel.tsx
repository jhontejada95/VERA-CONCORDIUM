import { ArrowUpRight, CheckCircle2, Coins, Loader2, Network, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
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

  const [running, setRunning] = useState<'verified' | 'rogue' | 'a2a' | null>(null);
  const [x402Result, setX402Result] = useState<X402DemoResponse | null>(null);
  const [a2aResult, setA2aResult] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const cardClass = isHome
    ? 'rounded-[28px] bg-surface p-6 ring-1 ring-line sm:p-7'
    : 'border border-line bg-surface p-5 sm:p-6';

  const runX402 = async (buyerMode: 'verified_agent' | 'unverified_agent') => {
    setRunning(buyerMode === 'verified_agent' ? 'verified' : 'rogue');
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
    setRunning('a2a');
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
                : 'inline-flex items-center gap-1.5 border border-line px-3 py-2 font-mono text-[12px] text-fg transition hover:border-fg disabled:opacity-50'
            }
          >
            {running === 'a2a' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Network className="h-3.5 w-3.5" />}
            POST /a2a
          </button>
        </div>
      </div>

      {err && (
        <div className="mt-3 rounded-xl bg-[color-mix(in_oklab,var(--bad)_10%,transparent)] px-3.5 py-2 text-[12.5px] text-bad">
          {err}
        </div>
      )}

      {/* Workshop 6 5-Check Result + x402 4-Step Trace */}
      {x402Result && (
        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          {/* 5 Checks */}
          <div className={isHome ? 'rounded-2xl bg-bg/70 p-4 ring-1 ring-line lg:col-span-6' : 'border border-line bg-bg/60 p-4 lg:col-span-6'}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-fg">
                <ShieldCheck className="h-4 w-4 text-acc" />
                {isEs ? '5 Verificaciones Agent Registry MCP' : '5 Agent Registry MCP Checks'}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                  x402Result.verification.verified
                    ? 'bg-[color-mix(in_oklab,var(--acc)_18%,transparent)] text-acc'
                    : 'bg-[color-mix(in_oklab,var(--bad)_15%,transparent)] text-bad'
                }`}
              >
                {x402Result.verification.passed_count}/{x402Result.verification.total_checks} · {x402Result.verification.decision}
              </span>
            </div>

            <ul className="mt-3 space-y-2">
              {x402Result.verification.checks.map((chk) => (
                <li key={chk.id} className="flex items-start gap-2 text-[12px]">
                  {chk.passed ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-acc" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bad" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-fg">{chk.name}</div>
                    <div className="truncate font-mono text-[11px] text-mute">{chk.observed}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* 4-Step x402 Payment + Certificate OR Blocked Gate */}
          <div className={isHome ? 'rounded-2xl bg-bg/70 p-4 ring-1 ring-line lg:col-span-6' : 'border border-line bg-bg/60 p-4 lg:col-span-6'}>
            {!x402Result.ok ? (
              <div className="flex h-full flex-col justify-center space-y-2 text-bad">
                <div className="inline-flex items-center gap-2 text-sm font-semibold">
                  <ShieldAlert className="h-4 w-4" />
                  {isEs ? 'HTTP 403 — Transacción Bloqueada Automáticamente' : 'HTTP 403 — Transaction Automatically Blocked'}
                </div>
                <p className="text-[12.5px] leading-relaxed text-mute">{x402Result.reason}</p>
                <p className="text-[12px] text-mute">
                  {isEs
                    ? 'VERA rechazó al agente antes de iniciar el pago x402 o exponer datos ESG.'
                    : 'VERA rejected the peer agent before initiating x402 settlement or releasing ESG data.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-acc">
                    {isEs ? 'Flujo x402 en 4 Pasos (Completado)' : '4-Step x402 Flow (Completed)'}
                  </span>
                  <span className="font-mono text-[11px] text-mute">{x402Result.mode}</span>
                </div>

                <ol className="space-y-1.5 text-[12px]">
                  {x402Result.steps?.map((st) => (
                    <li key={st.step} className="flex items-center justify-between gap-2 rounded-lg bg-surface/80 px-2.5 py-1.5 ring-1 ring-line">
                      <span className="text-fg">
                        <strong className="font-mono text-acc">{st.step}.</strong> {st.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-mute">{st.status}</span>
                    </li>
                  ))}
                </ol>

                {x402Result.certificate && (
                  <div className="rounded-xl bg-[color-mix(in_oklab,var(--acc)_9%,transparent)] p-3 ring-1 ring-[color-mix(in_oklab,var(--acc)_30%,transparent)] text-[11.5px] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-fg">{x402Result.certificate.certificate_id}</span>
                      <a
                        href={x402Result.certificate.x402_receipt.tx_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono font-semibold text-acc hover:underline"
                      >
                        CCDScan Memo Tx <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="truncate font-mono text-[11px] text-mute">
                      Memo: {x402Result.certificate.x402_receipt.memo}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* A2A JSON-RPC Preview */}
      {a2aResult && (
        <div className="mt-4 rounded-xl bg-bg/80 p-3.5 ring-1 ring-line">
          <div className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-acc">
            A2A JSON-RPC 2.0 Response (POST /a2a · tasks/send)
          </div>
          <pre className="max-h-48 overflow-auto font-mono text-[11px] leading-relaxed text-fg">
            {JSON.stringify(a2aResult, null, 2)}
          </pre>
        </div>
      )}
    </section>
  );
}
