# Security Fix Plan — VERA-CONCORDIUM

> **Audience:** a new developer or AI agent picking up the remaining security work **after the `feat/auditoria` changes are merged into `master`**.
> **Sources:** `SECURITY-AUDIT-REPORT.md` (audit run-2, 2026-12-01, on `bf7a058`) and this file. Read `CLAUDE.md` first (architecture, commands, Python ↔ Node parity invariant).

## Ground rules

- Language: code comments and API messages in Spanish, README in English (see `CLAUDE.md`).
- Never read or copy `.env` (real operator secrets). Use dummy values in tests.
- No hardcoded configurable values: everything goes through environment variables, documented in `.env.example` with generic placeholders (`YOUR_...`).
- Do not send transactions to Concordium Testnet or traffic to deployed services (Render, Vercel, HF Spaces) unless the owner explicitly does it.
- Never change canonical JSON / hashing in only one side: `vera_core/attestations.py` and `concordium-bridge/src/canonical.ts` must stay byte-identical (`tests/test_vera_core.py` checks it).
- Do not change the serialized parameter format of existing contract entrypoints (`register_evidence`, `settle_reward`, `allocate_impact`, inits): the bridge serializes them by hand. Only add new entrypoints/checks and append new enum variants at the end.
- No commits without owner review.

### Verification commands (all must pass before handing over)

```bash
python3 -m unittest discover -s tests -p "test_*.py" -v
cd concordium-bridge && npm run build && npm run typecheck && npm run test:vectors && npm run test:failures
cd frontend && npm ci && npm run typecheck && npm run build && npm run validate:all
cd contracts/<contract> && cargo concordium test          # for every contract you touch
```

---

## Status overview

| ID | Severity | Finding | Status |
|---|---|---|---|
| C1 | Medium | Blocking `subprocess.run` in async handlers (`/api/settle`, `/api/x402/demo-purchase`) | ✅ Fixed in code (phase 1) |
| C2 | Low | Bridge ignored on-chain rejections; backend recorded fake success | ✅ Fixed in code (phase 1) |
| C3 | Low | `impact_treasury` has no outflow: allocated CCD locked forever | ✅ Fixed & redeployed (`<13204, 0>`, cold admin) |
| N1 | Needs validation | `API_AUTH_TOKEN` falls back to a public placeholder | ✅ Fixed in code (TODO-1) |
| N2 | Needs validation | Predictable `evidence_id`s can be squatted in `evidence_registry`; `reward_pool` trusts any creator | ✅ Fixed & redeployed (`<13205, 0>`, `<13206, 0>`, cold admin) |

## ✅ Done in phase 1 (no contract redeploy, no mandatory new config)

Verified: Python 32/32, bridge build/typecheck/vectors + `test:failures` 10/10.

- **C1** — `_run_bridge()` in `main.py` runs the bridge via `run_in_threadpool` behind an `asyncio.Semaphore` (`CONCORDIUM_MAX_CONCURRENT_BRIDGE_CALLS`, default 1); public callers get 429 + `Retry-After` when busy; the cron waits. Used by settle and x402 demo-purchase.
- **C2** — `client.ts` throws `TransactionRejectedError` when `transactionType === 'failed'`. Bridge output contract:
  - core step (`register_evidence`, `settle_reward`, x402 transfer) fails → `{"ok":false,"error","failed_step","failed_tx_hash"}` + exit 1 → backend 502, nothing persisted;
  - optional steps report `art12_status` / `impact_status` ∈ `success|failed|skipped`; hashes only stored on `success`. The `impact_allocations` row is always kept (it feeds the Art. 12 dossier) but rows without `impact_tx_hash` are excluded from `/api/impact-treasury` totals.
- `idempotency_key` normalization (hex aliases collapse; others must match `^[A-Za-z0-9_.:-]{1,128}$`), `variant` whitelist, `vera-daily-` prefix reserved for the cron.
- Generic 502 with `error_id` (details only in server logs, logger `vera.api`); fixed error in `loadAccountSignerFromEnv` (no key path/content).
- Hardening: `hmac.compare_digest` for tokens, strict cron `date` (`VERA_CRON_MAX_BACKFILL_DAYS`), GPS rounding (`VERA_TELEMETRY_PUBLIC_DECIMALS`), CORS without credentials, `VERA_ENABLE_API_DOCS`, x402 `INSERT` (409 on conflicting duplicate) + `X-PAYMENT` hex validation, telemetry Pydantic model (`allow_inf_nan=False`).
- Repo: pinned `requirements.txt` used by the `Dockerfile`, `npm ci --ignore-scripts`, `**/` patterns in `.dockerignore`, `**/env.h` in `.gitignore` + `env.h.example`.
- Frontend: Art. 12 PDF button works (`openPrintWindow`), `escapeHtml`/`fmtHtml` in print exports.

### Check right after merging/deploying phase 1

- [x] Render: `CONCORDIUM_AGENT_ACCOUNT_ADDRESS` matches the wallet export address and `CONCORDIUM_AGENT_PRIVATE_KEY` (if used) is 64 hex chars — confirmed by owner.
- [x] `frontend`: `npm ci && npm run build` succeeds (verified locally: `tsc --noEmit`, `vite build` y `validate:all` 11/11 OK).
- [x] Smoke test in a non-production environment: settle (simulated), replay → `BLOCKED`, cron with a valid bearer, x402 demo purchase, Art. 12 dossier and PDF (owner confirmed live behavior + 33/33 Python tests).
- [x] Clients now may receive: 422 (invalid key/variant/reserved prefix/cron date/telemetry), 400 (bad `X-PAYMENT`), 429 (bridge busy).

---

## ⬜ TODO

Each item lists: what, where, acceptance criteria. Order = recommended priority.

### TODO-1 · N1 — Fail closed on missing API token  ·  owner + code · no contract redeploy

- [x] **Owner:** in Render (and HF Space if still used) confirm `API_AUTH_TOKEN` exists, is random (≥32 bytes) and is not `your_secure_random_api_token_here`; check the cron-job.org `Authorization` header. Rotate if needed.
- [x] **Code:** `main.py` — `_get_expected_api_token()` returns `None` when unset/empty/placeholder and `/api/telemetry` and `/api/cron/daily-batch` answer **503** in that case.
- [ ] Optional: separate `CRON_AUTH_TOKEN` (omitted per owner decision; `API_AUTH_TOKEN` stays fail-closed).
- **Acceptance:** tests for unset / placeholder → 503, valid token → 200, wrong token → 401 (`test_n1_fail_closed_api_and_cron_tokens`).

### TODO-2 · C3 — Make `impact_treasury` funds recoverable  ·  contract redeploy

- [x] **Interim owner action:** set `CONCORDIUM_IMPACT_TREASURY_INDEX=0` in Render so no more CCD gets locked (confirmed by owner).
- [x] **Decide the model** (owner): **(b)** admin-only `withdraw` + `upgrade` + `set_agent`.
- [x] `contracts/impact_treasury/src/lib.rs`: added admin-only `withdraw {cause_id, to, amount}` (CEI + `invoke_transfer` + `FundsWithdrawn`), admin-only `set_agent`, and admin-only `upgrade`. Appended withdrawn fields to `TreasuryInfo` without changing existing input formats.
- [x] Unit tests: 6/6 `cargo concordium test` passing (admin withdraw ok, non-admin `Unauthorized`, over-withdraw rejected, `set_agent`, `upgrade` auth) + Wasm built (`keys/impact_treasury_v2.wasm.v1`).
- [x] Deploy with `concordium-bridge/src/deployImpactTreasury.ts` (cold admin `3Gm9...yAtm`, hot agent delegated via `set_agent` tx `5ee4a641...`): live at **`<13204, 0>`** (ModuleRef `b4e6e51a...`). Old `<13197, 0>` retired (CCD sent prior to retirement remain locked by legacy bytecode; no further funds routed to it).
- [x] Align `README.md` (~line 40) and `frontend/src/pages/landing/copy.ts` (~line 106) with model **(b)**.

### TODO-3 · N2 — Bind registry evidence to the agent  ·  owner check + contract redeploy

- [x] **Owner (read-only, no tx):** `get_pool_info` confirmed on `<13193, 0>` and `<13194, 0>`: both have `evidence_registry = Some(<13192, 0>)` and matching module ref.
- [x] `contracts/reward_pool/src/lib.rs` `settle_reward`: validates `view.creator` ∈ {admin, settler} with `EvidenceCreatorMismatch` appended at the end of `Error`; `checked_add` on counters (`CounterOverflow`). 5/5 `cargo concordium test` passing + Wasm built (`keys/reward_pool_v2.wasm.v1`). Redeployed with cold admin + `set_settler` at **`<13205, 0>`** (Home, 50 CCD) and **`<13206, 0>`** (Business, 50 CCD), ModuleRef `87b7fc3a...`.
- [x] Unpredictable cron ids: `main.py` `_build_cron_evidence_id` uses `vera-daily-{scenario}-{date}-{hmac_sha256(secret, scenario|date)[:16]}` when `VERA_CRON_ID_SECRET` is set; documented in `.env.example`; tested in `test_api.py`.
- [ ] Optional (format change): pass `evidence_root` to `settle_reward` (deferred to keep existing parameter format intact).

### TODO-4 · Role separation  ·  together with TODO-2/TODO-3 redeploy

- [x] Deployed `impact_treasury` (`<13204, 0>`) and `reward_pool` (`<13205, 0>`, `<13206, 0>`) with **cold admin account** (`3Gm9...yAtm`) and delegated operational roles (`set_agent` / `set_settler`) to hot agent account (`3qvv...xZWN`).
- [x] `concordium-bridge/src/deployTestnet.ts` & `deployImpactTreasury.ts`: verify `init_evidence_registry` via `getInstanceInfo` before reusing `CONCORDIUM_EXISTING_EVIDENCE_INDEX` and support automatic `set_settler` / `set_agent` delegation.
- [ ] Contract hardening: `reward_pool` per-settlement cap / admin rotation; `evidence_registry` two-step admin transfer.

### TODO-5 · Optional operator auth for live mode  ·  owner decision + new config

- [x] Implemented `VERA_LIVE_REQUIRE_OPERATOR_TOKEN` (default `false`) in `main.py` for `/api/settle` and `/api/x402/demo-purchase`, exposed in `/api/status`, documented in `.env.example`, tested in `test_api.py`, and handled in `frontend/src/hooks/useVera.ts`.

### TODO-6 · Supply chain & headers  ·  needs network / Vercel Preview

- [x] `Dockerfile`: pinned `python:3.11-slim@sha256:7032841967d07aa3353905945dc186901c89b6b319c61425f4439f677a4a8a34`.
- [ ] `requirements.txt`: regenerate with hashes (`pip-compile --generate-hashes`) and install with `--require-hashes` (optional; exact transitive versions already pinned).
- [x] `pyproject.toml`: aligned with `requirements.txt` (`python = ">=3.11,<4.0"`, `fastapi = ">=0.165.0,<0.166.0"`, `uvicorn = ">=0.54.0,<0.55.0"`).
- [x] `frontend/vercel.json`: added CSP (`frame-ancestors 'none'`, `connect-src` with Render API, CCDScan & Concordium MCP), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`. **Test in a Vercel Preview** (landing, /home, /business, audit mode, PDF/print windows) before merging.

### TODO-7 · Minor hardening  ·  no deploy constraints

- [x] x402 certificate: `main.py` signs with `HMAC-SHA256` when `VERA_X402_SIGNING_SECRET` is configured (explicitly tagged `SHA-256-unkeyed-demo` otherwise) and binds `X-PAYMENT` to matching `scenario` and minimum `amount_micro_ccd` (`test_todo7_mcp_rejects_unknown_agent_and_x402_binds_scenario_and_hmac`).
- [x] MCP `/api/mcp/verify-agent` (`_verify_peer_agent_five_checks`): rejects arbitrary external `agent_id` values instead of returning `verified=true` for any id.
- [ ] Firmware (`hardware_files/co2GpsSensor/co2GpsSensor/co2GpsSensor.ino`): hardware-side TLS / per-device token migration (coordinate with hardware owner Óscar).
- [ ] Decommission the legacy EC2 hostname found in git history if it is still alive (owner check).

### TODO-8 · Close the loop

- [x] Re-ran security verification (`run-3`, 2026-12-02) against merged `master@8525f64` (15/15 Rust tests + Wasm `invoke`/`withdraw`/`upgrade` check, 34/34 Python tests, 10/10 bridge failure tests, 11/11 frontend checks) and updated `SECURITY-AUDIT-REPORT.md` (§8) and `CLAUDE.md`. *(Optional: Óscar may also re-run his local `~/security-audit-skill/` harness if desired).*
