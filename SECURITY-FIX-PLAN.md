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
| C3 | Low | `impact_treasury` has no outflow: allocated CCD locked forever | ⬜ TODO — needs contract redeploy |
| N1 | Needs validation | `API_AUTH_TOKEN` falls back to a public placeholder | ⬜ TODO — owner check + one code change |
| N2 | Needs validation | Predictable `evidence_id`s can be squatted in `evidence_registry`; `reward_pool` trusts any creator | ⬜ TODO — owner check + contract redeploy |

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

- [ ] Render: `CONCORDIUM_AGENT_ACCOUNT_ADDRESS` matches the wallet export address and `CONCORDIUM_AGENT_PRIVATE_KEY` (if used) is 64 hex chars — the signer now rejects mismatches.
- [ ] `frontend`: `npm ci && npm run build` succeeds (could not be verified offline; local `node_modules` was incomplete).
- [ ] Smoke test in a non-production environment: settle (simulated), replay → `BLOCKED`, cron with a valid bearer, x402 demo purchase, Art. 12 dossier and PDF.
- [ ] Clients now may receive: 422 (invalid key/variant/reserved prefix/cron date/telemetry), 400 (bad `X-PAYMENT`), 429 (bridge busy).

---

## ⬜ TODO

Each item lists: what, where, acceptance criteria. Order = recommended priority.

### TODO-1 · N1 — Fail closed on missing API token  ·  owner + code · no contract redeploy

- [ ] **Owner:** in Render (and HF Space if still used) confirm `API_AUTH_TOKEN` exists, is random (≥32 bytes) and is not `your_secure_random_api_token_here`; check the cron-job.org `Authorization` header. Rotate if needed.
- [ ] **Code:** `main.py` — function marked `TODO(N1, SECURITY-AUDIT-REPORT.md)` (~line 380, returns `os.environ.get("API_AUTH_TOKEN", _API_AUTH_TOKEN_PLACEHOLDER)`). Return `None` when unset/empty/placeholder and make `/api/telemetry` and `/api/cron/daily-batch` answer **503** in that case.
- [ ] Optional: separate `CRON_AUTH_TOKEN` (falls back to `API_AUTH_TOKEN`), header-only token for the cron.
- **Acceptance:** tests for unset / placeholder → 503, valid token → 200, wrong token → 401. Do it only after the owner check, or the daily cron stops.

### TODO-2 · C3 — Make `impact_treasury` funds recoverable  ·  contract redeploy

- [ ] **Interim owner action:** set `CONCORDIUM_IMPACT_TREASURY_INDEX=0` in Render so no more CCD gets locked (the bridge then skips `allocate_impact`).
- [ ] **Decide the model** (owner): (a) transfer each split share to a per-cause account in `allocate_impact`, (b) admin-only `withdraw`, or (c) make `allocate_impact` non-payable (accounting only) and stop attaching CCD in `settleCli.ts`. Default recommendation: **(b)**.
- [ ] `contracts/impact_treasury/src/lib.rs`: add admin-only `withdraw {cause_id, to: AccountAddress, amount}` bounded by `allocated − withdrawn` per cause and by `self_balance`, using `host.invoke_transfer` (checks-effects-interactions, emit event). Add admin-only `upgrade` (standard concordium-std pattern). Expose withdrawn amounts in views by **appending** fields; check `main.py`/bridge readers.
- [ ] Unit tests: admin ok, non-admin `Unauthorized`, over-withdraw rejected, `upgrade` by non-admin rejected. `cargo concordium build` + `cargo concordium test`.
- [ ] Deploy with `concordium-bridge/src/deployImpactTreasury.ts` (cold admin, see TODO-4), update `CONCORDIUM_IMPACT_TREASURY_INDEX`, withdraw nothing from the old instance (it cannot), document the locked amount.
- [ ] Align `README.md` (~line 40, "Impact Vault … routing earned CCD") and `frontend/src/pages/landing/copy.ts` (~line 106) with the chosen model.
- **Acceptance:** compiled Wasm imports `invoke`; tests above pass; docs match behavior.

### TODO-3 · N2 — Bind registry evidence to the agent  ·  owner check + contract redeploy

- [ ] **Owner (read-only, no tx):** `get_pool_info` on the instances in `CONCORDIUM_REWARD_POOL_INDEX` and `CONCORDIUM_BUSINESS_REWARD_POOL_INDEX`: is `evidence_registry` `Some(...)`? Does the module reference match this commit? Look for `EvidenceRegistered` events with `vera-daily-*` ids whose creator is not the agent.
- [ ] `contracts/reward_pool/src/lib.rs` `settle_reward` (~line 395–430): after `get_evidence`, require `view.creator` ∈ {admin, settler}; new error `EvidenceCreatorMismatch` **appended at the end** of the enum. Use `checked_add` on counters.
- [ ] Unpredictable cron ids: in `main.py` `run_daily_batch` (~line 2235), when `VERA_CRON_ID_SECRET` is set use `vera-daily-{scenario}-{date}-{hmac_sha256(secret, scenario|date)[:16]}`; keep current behavior when unset. Add to `.env.example`. Note: the reserved-prefix check in the public settle handler must keep working.
- [ ] Optional (format change → coordinate bridge + parity tests): pass `evidence_root` to `settle_reward` and compare with `view.evidence_root`.
- **Acceptance:** contract test: third party registers the id → agent `settle_reward` rejected with `EvidenceCreatorMismatch`; agent-registered id → ok. Backend test for HMAC ids.

### TODO-4 · Role separation  ·  together with TODO-2/TODO-3 redeploy

- [ ] Deploy contracts with a **cold admin account**; then `set_settler` (reward_pool) / treasury agent role to the hot agent key used by the backend. Today the same hot key is admin + settler + treasury admin/agent.
- [ ] `concordium-bridge/src/deployTestnet.ts`: when reusing `CONCORDIUM_EXISTING_EVIDENCE_INDEX` (~line 186), verify with `getInstanceInfo` that it is `init_evidence_registry` and its admin is the deployer; verify `VERA_INITIAL_POLICY_HASH` (~line 161) equals `compute_policy_hash` of the active Python config.
- [ ] Contract hardening: `reward_pool` per-settlement cap (only if the init format can change in this redeploy) and admin rotation; `evidence_registry` two-step admin transfer and an upper bound for `calibration_expires_at`.

### TODO-5 · Optional operator auth for live mode  ·  owner decision + new config

- [ ] If the public demo can stop triggering live transactions: `VERA_LIVE_REQUIRE_OPERATOR_TOKEN=true` → in live mode `/api/settle` and `/api/x402/demo-purchase` require the operator bearer (default `false`). Update `frontend/src/hooks/useVera.ts` UX accordingly.

### TODO-6 · Supply chain & headers  ·  needs network / Vercel Preview

- [ ] `Dockerfile`: pin `python:3.11-slim@sha256:...` (a comment marks the spot).
- [ ] `requirements.txt`: regenerate with hashes (`pip-compile --generate-hashes`) and install with `--require-hashes`.
- [ ] `pyproject.toml`: align with `requirements.txt` (`python = ">=3.11"`, fastapi 0.165.x, uvicorn 0.54.x — currently `^3.10`, `^0.112.2`, `^0.30.6`).
- [ ] `frontend/vercel.json`: add CSP (`script-src 'self'`, `connect-src` with the API origin and Concordium explorer, `style-src` incl. `'unsafe-inline'` only if Tailwind needs it), `frame-ancestors 'none'`, HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`. **Test in a Vercel Preview** (landing, /home, /business, audit mode, PDF/print windows) before merging.

### TODO-7 · Minor hardening  ·  no deploy constraints

- [ ] x402 certificate: `signature_sha256` (`main.py` ~line 1787) is an unkeyed hash; sign with an operator key (env) if external buyers are ever accepted; also bind payment to scenario/amount/payer and mark it consumed.
- [ ] MCP `/api/mcp/verify-agent` (`_verify_peer_agent_five_checks`, ~line 1569) returns `verified=true` for any `agent_id`: document as demo or actually fetch/verify the peer Agent Card.
- [ ] Firmware (`hardware_files/co2GpsSensor/co2GpsSensor/co2GpsSensor.ino`): if the real device sends the token over HTTP, move to `WiFiClientSecure` + POST with `Authorization`, per-device tokens, stop printing the URL/token on `Serial`, drop the unused port-80 web server.
- [ ] Decommission the legacy EC2 hostname found in git history if it is still alive.

### TODO-8 · Close the loop

- [ ] Re-run the security audit (run-3) against the merged `master` and update `SECURITY-AUDIT-REPORT.md` and the "pending findings" list in `CLAUDE.md`.
