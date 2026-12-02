# Security Fix Plan — VERA-CONCORDIUM

Source: `SECURITY-AUDIT-REPORT.md` (audit run-2, 2026-12-01, commit `bf7a058` merged into `feat/auditoria`).
Status legend: ⬜ pending · 🔧 in progress · ✅ done (code) · 🧑‍💼 owner action (deployment/console, no code)

## Findings in scope

| ID | Severity | Finding |
|---|---|---|
| C1 | Medium | Synchronous `subprocess.run` inside the `async` handlers of `/api/settle` and `/api/x402/demo-purchase` blocks the single uvicorn event loop (up to 120 s per request). |
| C2 | Low | The bridge reports `ok:true` even when on-chain transactions are rejected; the backend records `SETTLED`, `impact_allocations` and the Art. 12 anchor anyway. Same defect in `x402PayCli`. |
| C3 | Low | `impact_treasury` accepts CCD in `allocate_impact` but has no outflow (`withdraw`/`transfer`/`upgrade`): allocated funds are locked forever. |
| N1 | Needs validation | `API_AUTH_TOKEN` falls back to the public placeholder `your_secure_random_api_token_here` when unset (telemetry and cron endpoints). |
| N2 | Needs validation | Any testnet account can squat (and revoke) the agent's predictable cron `evidence_id`s in `evidence_registry`; `reward_pool.settle_reward` does not check `creator`/`evidence_root`. |

## Prioritized plan

| # | Action | Finding | Effort | Contract redeploy |
|---|---|---|---|---|
| 1 | 🧑‍💼 Check `API_AUTH_TOKEN` today in Render/HF and in the cron-job.org job header (exists, non-empty, random ≥32 bytes, not the placeholder; rotate if not). 🔧 Code: fail closed (503) when missing/placeholder, `hmac.compare_digest`, header-only token, optional separate `CRON_AUTH_TOKEN`. | N1 | 5 min + 30 min | No |
| 2 | 🔧 `_run_bridge()` helper: run the bridge in a threadpool guarded by an `asyncio.Semaphore` (`CONCORDIUM_MAX_CONCURRENT_BRIDGE_CALLS`, 429 when busy) for both `/api/settle` and `/api/x402/demo-purchase`. Optional operator token for live operations (`VERA_LIVE_REQUIRE_OPERATOR_TOKEN`). | C1 | 2–3 h | No |
| 3 | 🔧 Bridge: throw when `summary.summary.transactionType === 'failed'` (fixes settle, Art. 12, impact and x402 at once). New CLI output contract: core-step rejection → `ok:false` + exit 1; optional steps report `art12_status`/`impact_status`. Backend persists `impact_allocations`/Art. 12 only on success; normalize `idempotency_key` to the canonical id the bridge uses. | C2 | 2 h | No |
| 4 | 🔧 `impact_treasury`: admin-only `withdraw(cause_id, to, amount)` bounded by what each cause was allocated, plus admin-only `upgrade`; align README/SPA wording. 🧑‍💼 Until redeployed, keep `CONCORDIUM_IMPACT_TREASURY_INDEX=0` so no more CCD is locked. | C3 | 0.5 day + redeploy | **Yes** |
| 5 | 🧑‍💼 Read-only `get_pool_info` on both reward pools to confirm the linked `evidence_registry` and module reference. 🔧 Code: `settle_reward` requires `view.creator` ∈ {admin, settler}; unpredictable cron ids (HMAC over the date with `VERA_CRON_ID_SECRET`); reserve the `vera-daily-` prefix for the cron; strict cron `date` validation. | N2 | 1 h check; 0.5 day fix | Yes, if confirmed |
| 6 | 🔧 Generic 502 responses with an `error_id` (bridge stderr logged server-side only); fixed error message in `loadAccountSignerFromEnv` (no key path or content). | §5 | 1 h | No |
| 7 | 🧑‍💼 Split roles: deploy with a cold admin account and delegate the operational role (`set_settler` / treasury agent) to the hot agent key, as part of the redeploy in items 4–5. | §5 | With redeploy | Yes |
| 8 | 🔧 Remaining hardening: `.dockerignore` (`**/` patterns), `.gitignore` (`**/env.h` + `env.h.example`), pinned `requirements.txt`, Vercel security headers (CSP, HSTS, `frame-ancestors`), GPS precision rounding on public telemetry, CORS without credentials, `/docs` disabled outside development, x402 `INSERT` + `X-PAYMENT` format validation, Art. 12 PDF button (`noopener`) fix, `escapeHtml` in print export. | §5 | 0.5 day | No |

## Current phase — no contract redeploy, no new production configuration

Deployments are not possible right now, so this phase only includes changes that work with the **current on-chain contracts and the current environment configuration** (new variables are optional, with defaults that keep today's behavior). They take effect on the next regular Render/Vercel deploy.

| In this phase | Deferred |
|---|---|
| C1 (`_run_bridge` + semaphore) · C2 (bridge failure detection + backend persistence) · `idempotency_key` normalization, `variant` whitelist, reserved `vera-daily-` prefix · generic 502 + signer error · cron `date` validation · `compare_digest` · GPS rounding · CORS without credentials · API docs only in development · x402 `INSERT` + `X-PAYMENT` validation · telemetry Pydantic validation · `.gitignore`/`.dockerignore`/`env.h.example` · pinned `requirements.txt` · Art. 12 PDF button + `escapeHtml` | C3 and N2 contract changes, cold admin account (contract redeploy) · N1 fail-closed (until `API_AUTH_TOKEN` is confirmed in Render) · HMAC cron ids (`VERA_CRON_ID_SECRET`) and optional operator token (new configuration) · Vercel CSP/HSTS headers (needs a Preview deploy to test) |

### Phase result (2026-12-01) — ✅ implemented, not committed

- Python: 32/32 tests OK. Bridge: `build`, `typecheck`, `test:vectors` and the new `test:failures` (10/10) OK.
- New bridge output contract: core-step rejection → `{"ok":false,"error","failed_step","failed_tx_hash"}` + exit 1; optional steps report `art12_status` / `impact_status` (`success|failed|skipped`). The backend and the bridge ship in the same Docker image, so they stay in sync.
- New optional variables (defaults keep current behavior): `CONCORDIUM_MAX_CONCURRENT_BRIDGE_CALLS=1`, `VERA_CRON_MAX_BACKFILL_DAYS=7`, `VERA_TELEMETRY_PUBLIC_DECIMALS=4`, `VERA_ENABLE_API_DOCS=true`.
- Check before the next deploy: the signer now rejects a `CONCORDIUM_AGENT_ACCOUNT_ADDRESS` that differs from the wallet export address, and a `CONCORDIUM_AGENT_PRIVATE_KEY` that is not 64 hex characters.
- New client-visible errors: 422 for invalid `idempotency_key` / unknown `variant` / reserved `vera-daily-` prefix / out-of-range cron `date` / invalid telemetry; 400 for a malformed `X-PAYMENT`; 429 while the bridge is busy.
- Pending (needs network): `frontend` `npm ci` + `npm run build`, base image digest, `requirements.txt` hashes, align `pyproject.toml` versions.

## Work split (original, parallel, no commits until reviewed)

| Stream | Files | Items |
|---|---|---|
| Backend | `main.py`, `tests/test_api.py`, `.env.example` | 1, 2, 3 (backend side), 5 (cron ids/date), 6 (502), 8 (backend part) |
| Bridge | `concordium-bridge/**` | 3 (bridge side), 6 (signer error), deploy script checks |
| Contracts | `contracts/**` | 4, 5 (`creator` check), counters `checked_add` |
| Deployment & frontend | `Dockerfile`, `.dockerignore`, `.gitignore`, `requirements.txt`, `frontend/**` | 8 (deployment/frontend part) |

## Owner actions that code cannot fix

- Verify/rotate `API_AUTH_TOKEN` and set `VERA_CRON_ID_SECRET` (and `CRON_AUTH_TOKEN` if used) in Render and cron-job.org.
- Keep `CONCORDIUM_IMPACT_TREASURY_INDEX=0` until the new `impact_treasury` is deployed.
- Redeploy `impact_treasury` and `reward_pool` (new module), using a cold admin account, then update the contract indexes in the environment.
- Re-run the audit (run-3) after merging the fixes.
