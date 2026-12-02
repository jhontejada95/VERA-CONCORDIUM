# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

VERA (Verified Environmental Responsibility Agent) es una demo del Concordium Trusted Agents Hackathon. Convierte telemetría IoT (ESP8266 + MQ-135 + GPS) y datasets empresariales sintéticos declarados en:

- un grafo de attestations de 7 niveles con hashes canónicos;
- un veredicto determinista (`PolicyEngine`);
- una liquidación idempotente de CCD en Concordium Testnet.

Tesis de diseño: el "agente" (`VeraAgent`) solo explica y recomienda. Los fondos los controlan las reglas deterministas y los contratos Rust. No hay LLM en el código.

El código, los comentarios y los mensajes de la API están en castellano. El README está en inglés.

## Comandos

```bash
# Backend (FastAPI): sirve la API y la SPA compilada en http://localhost:8086
cp .env.example .env
pip install fastapi uvicorn python-dotenv httpx   # el Dockerfile instala así, no desde pyproject.toml
python3 main.py                                   # uvicorn con reload=True

# Tests Python (unittest, no pytest)
python3 -m unittest discover -s tests -p "test_*.py" -v
python3 -m unittest tests.test_api.TestVeraFastApi.test_settle_idempotency_and_anti_replay -v   # un solo test

# Puente TypeScript (concordium-bridge). main.py necesita dist/settleCli.js para el modo live
cd concordium-bridge && npm install && npm run build
npm run typecheck && npm run test:vectors

# Frontend (React 19 + Vite + Tailwind v4). Dev en :5173 con proxy a VITE_API_PROXY_TARGET (por defecto :8086)
cd frontend && npm install && npm run dev
npm run typecheck && npm run build                # main.py sirve frontend/dist si existe
npm run validate / npm run validate:all           # scripts/validate*.mjs

# Contratos Rust/Wasm (requiere cargo-concordium y target wasm32v1-none)
cd contracts/evidence_registry && cargo concordium test
cd contracts/reward_pool && cargo concordium test
```

## Arquitectura

**Flujo principal.** `main.py` (FastAPI, un solo archivo) → `vera_core` (Python puro) → `concordium-bridge` (Node, se invoca como subproceso) → contratos on-chain.

- **`vera_core/scenarios.py`** genera `ScenarioBundle` deterministas. Home Air tiene 48 lecturas MQ-135 crudas; Business tiene 4 zonas sintéticas. Las variantes (`valid`/`eligible`, `expired_calibration`, `incomplete`, `tampered`, `blocked`…) reproducen los 4 veredictos. **Los escenarios no leen la tabla `telemetry` de SQLite**: la telemetría ingerida solo se muestra en `/api/telemetry/recent`.
- **`vera_core/attestations.py`** contiene:
  - `canonical_json`, `sha256_hex` y el árbol Merkle (`build_evidence_tree`, `compute_evidence_root`);
  - `compute_policy_hash`;
  - `AttestationGraph`, con niveles 1–7: device/source → calibration → batch → dataset → analysis → policy evaluation → settlement.
- **`vera_core/policy_engine.py`**: `PolicyEngine.evaluate()` ejecuta los checks de integridad, completitud, calibración/replay y umbrales. Devuelve `ELIGIBLE`, `INCOMPLETE`, `TAMPERED` o `BLOCKED` y `payout_eligible`. El `policy_hash` es el hash canónico de los parámetros de política leídos del entorno.
- **`vera_core/agent.py`**: `VeraAgent` genera el informe voluntario y el Markdown explicativo a partir del resultado.
- **`vera_core/config.py`**: `VeraConfig.from_env()`. Toda la configuración (umbrales, índices de contratos, importes, tiempo de referencia `VERA_REFERENCE_TIME`) sale de variables de entorno; ver `.env.example`.

**Paridad Python ↔ Node (invariante crítico).** El JSON canónico, el `evidence_root` y el `policy_hash` deben ser idénticos byte a byte en `vera_core/attestations.py` y en `concordium-bridge/src/canonical.ts`. `tests/test_vera_core.py` (`test_evidence_root_and_policy_hash_match_nodejs`, `test_bridge_test_vectors_ts_exact_parity`) lo comprueba ejecutando Node. Si cambias la canonicalización o el hashing en un lado, cámbialo en el otro.

**Liquidación (`POST /api/settle`).**

1. Se calcula `evidence_id` = `idempotency_key` del cliente, o `"{scenario}-{variant}-{root[:12]}"` si no se envía.
2. Anti-replay local: tabla SQLite `settlements` (UNIQUE `evidence_id`).
3. Pre-evaluación del `PolicyEngine`.
4. Si `payout_eligible`, el camino depende del modo:
   - **Modo simulado** (por defecto): `tx_hash` = sha256 del payload.
   - **Modo live** (`CONCORDIUM_LIVE_SETTLEMENT=true` y `CONCORDIUM_AGENT_PRIVATE_KEY[_PATH]`): `subprocess.run(node concordium-bridge/dist/settleCli.js)` con JSON por stdin. El puente llama a `evidence_registry.register_evidence` y después a `reward_pool.settle_reward`, firmando con la clave del agente. `toFixed32Bytes` (settleCli.ts) convierte un `evidence_id` no hexadecimal en sha256(texto).
5. `POST /api/cron/daily-batch` (bearer `API_AUTH_TOKEN`) inserta telemetría sintética y liquida Home y Business con las claves `vera-daily-{home|business}-{fecha}`. Lo dispara cron-job.org en producción.

**Contratos (`contracts/`, workspace Cargo, concordium-std).**

- `evidence_registry`: registro de evidencias por `evidence_id` de 32 bytes, con revocación por el creador o el admin.
- `reward_pool`: solo el admin o el settler pueden ejecutar `settle_reward`. Tiene anti-replay on-chain y, si está configurado, consulta `get_evidence` del registro.
- `concordium-bridge/src/deployTestnet.ts` despliega e inicializa ambos.

**Frontend (`frontend/src`).** Tiene tres rutas SPA: `/` (landing), `/home` y `/business`. Cada una alterna entre vista de producto y "Audit Mode" (`?view=audit`). `lib/api.ts` usa `VITE_API_BASE_URL`; si está vacía, usa rutas relativas con el proxy de Vite. `hooks/useVera.ts` genera una `idempotency_key` nueva por cada clic de "settle". El botón "replay" reutiliza la última clave y debe quedar `BLOCKED`.

**Despliegue.**

- Backend: `Dockerfile` en Render (Python 3.11 + Node 22). Compila el puente, usa un solo worker uvicorn y SQLite en `/tmp`.
- Frontend: Vercel (`frontend/vercel.json` hace los rewrites de la SPA y la redirección `/deck`).
- `concordium-bridge/dist/` está en `.gitignore` y la copia local puede estar desactualizada respecto a `src/`. Recompila antes de probar el modo live.

## Notas de trabajo

- Los tests de API fijan `SQLITE_DB_PATH` en un directorio temporal y `API_AUTH_TOKEN=test_secret_token_only`. Importar `main` ejecuta `init_db()` y crea la SQLite en la ruta configurada (por defecto `./vera_storage.db`).
- `.env` (no versionado) contiene credenciales reales del operador: no leerlo ni copiarlo.
- `SECURITY-AUDIT-REPORT.md` (auditoría del 2026-12-01, run-2 sobre `bf7a058`) lista hallazgos pendientes y un plan priorizado:
  - bloqueo del event loop por `subprocess.run` en `async def settle_scenario` **y** `async def x402_demo_purchase`;
  - el puente no comprueba `transactionType === 'failed'` en `client.ts` (afecta a settle, Art. 12, `allocate_impact` y `x402PayCli`);
  - `impact_treasury` es `payable` y no tiene vía de salida ni `upgrade`: el CCD asignado queda bloqueado;
  - fallback de `API_AUTH_TOKEN` a un placeholder público;
  - ocupación de `evidence_id` en el registro;
  - el 502 devuelve el `stderr` del puente a clientes anónimos.

  Tenlos en cuenta al tocar esas zonas.
