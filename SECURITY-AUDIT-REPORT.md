# Informe de auditoría de seguridad — VERA-CONCORDIUM

| Campo | Valor |
|---|---|
| Fecha | 2026-12-01 (segunda ejecución, tras traer `master`) |
| Commit auditado | `bf7a058` (`origin/master`), fusionado **sin commit** en `feat/auditoria@4b74c35`. La fusión solo añade al árbol de master `CLAUDE.md` y este informe. |
| Ejecución anterior | `run-1` sobre `a6f8475` (mismo día). Sus 6 registros se han revalidado contra el código nuevo. |
| Perfil | *standard reducido* (auditoría "mediana") |
| Ejecución | Revisión de código y pruebas locales acotadas en sandbox (bwrap sin red, entorno vacío, `.env` real enmascarado y escritura solo en scratch). **No se envió tráfico a ningún servicio desplegado** (Render, HF Spaces, Vercel, Concordium Testnet). |
| Agentes | 7 cazadores en 2 olas, 1 crítico de cobertura y 5 verificadores independientes (13 en total) |
| Artefactos completos | `~/security-audit-skill/VERA-CONCORDIUM/run-2/`: `findings.json`, `coverage-ledger.json` y evidencias en `agents/*/artifacts/` |

> **Alcance parcial.** Las fases 3 y 5 (validación y reverificación) se fusionaron: cada candidato tuvo **un** verificador independiente. El crítico de cobertura encontró 6 huecos tras la primera ola y se lanzó una segunda ola para cubrirlos. No se lanzó un segundo crítico "final-clean", así que no se garantiza que el objetivo esté agotado.

---

## 0. Qué cambió desde la auditoría anterior

`master` incorporó cinco superficies nuevas:

- **Pagos x402:** `GET /api/x402/certified-audit/{scenario}` y `POST /api/x402/demo-purchase`, más `x402PayCli.ts` con `TransferWithMemo`.
- **Agentes:** `POST /a2a` (JSON-RPC) y `POST /api/mcp/verify-agent`.
- **Contrato nuevo `impact_treasury`:** reparto de la recompensa entre causas, con `deployImpactTreasury.ts` y la lectura `/api/impact-treasury`.
- **EU AI Act Art. 12:** dossier `GET /api/compliance/eu-ai-act-art12/{evidence_id}` y anclaje del hash por `RegisterData`.
- **Frontend:** `AgentCommercePanel` e `ImpactVaultPanel`.

| Hallazgo anterior | Estado en run-2 |
|---|---|
| C1 — bloqueo del event loop | **Sigue presente y es más amplio.** Ahora el timeout es de 120 s, hay hasta 4 tx por liquidación y aparece un segundo endpoint anónimo afectado: `/api/x402/demo-purchase`. |
| C2 — el puente ignora el rechazo on-chain | **Sigue presente y es más amplio.** Tras un rechazo también se registran el reparto de impacto y el anclaje Art. 12, y el pago x402 tiene el mismo defecto. |
| N1 — token por defecto | Sin cambios: sigue pendiente de validación. |
| N2 — ocupación de `evidence_id` | Los contratos no cambiaron: sigue pendiente de validación. |
| R1 y R2 (rechazados) | El motivo del rechazo se mantiene. |

## 1. Resumen de postura

No se han encontrado inyecciones (SQL parametrizado, `subprocess` sin shell), XSS (React escapa todo y el PDF Art. 12 escapa los 14 valores del backend) ni secretos versionados. Las rutas nuevas A2A/MCP son de solo lectura. Los scripts de despliegue asignan los roles de los contratos a la cuenta que despliega, y las dependencias npm y Cargo están bloqueadas con integridad.

Los problemas reales siguen en el **modo live** (`CONCORDIUM_LIVE_SETTLEMENT=true`):

1. Dos endpoints públicos pueden **bloquear todo el servidor** mientras esperan a la cadena (C1).
2. El puente da por buenas transacciones que el contrato **rechazó**, y el backend registra pagos, repartos y anclajes que no ocurrieron (C2).
3. **Nuevo:** el CCD que se envía a `impact_treasury` **no puede volver a salir**, porque el contrato no tiene ninguna vía de salida (C3).
4. Hay dos puntos que dependen de la configuración desplegada y que el propietario debe comprobar: el token por defecto (N1) y la ocupación de `evidence_id` on-chain (N2).

## 2. Hallazgos confirmados

| # | Severidad | Título | Frontera afectada | Resultado observado |
|---|---|---|---|---|
| C1 | **Media** | `subprocess.run` síncrono en los handlers `async` de `/api/settle` y `/api/x402/demo-purchase` bloquea el event loop | Internet anónimo → disponibilidad del backend | Con un puente simulado que tarda 1,5 s, `GET /api/status` pasa de 0,001–0,004 s a 1,57 s en los dos endpoints. En despliegue, el tope por petición es de 120 s. |
| C2 | **Baja** | El puente devuelve `ok:true` aunque la tx sea rechazada on-chain, y el backend guarda `SETTLED`, `impact_allocations` y el anclaje Art. 12 | Puente → integridad del registro de liquidaciones y de auditoría | Con el SDK real y una finalización `failed` en las 4 tx, `settleCli` y `x402PayCli` salen con `exit 0`, y la API responde `settled:true` y escribe las filas. Además, la evidencia queda `BLOCKED` aunque nunca se pagó. |
| C3 | **Baja** (nuevo) | `impact_treasury` acepta CCD en `allocate_impact` pero no tiene ninguna vía de salida: los fondos quedan bloqueados para siempre | Fondos del operador / promesa del producto | El Wasm compilado no importa `invoke` ni exporta `upgrade` ni `withdraw`, así que es imposible a nivel de bytecode mover el saldo. |

### C1 — Bloqueo del event loop por peticiones anónimas (Media)

- **Dónde:**
  - **Settle:** `main.py:815` (`async def settle_scenario`, sin autenticación) → `main.py:915` → `main.py:106` (`subprocess.run`, timeout por defecto de 120 s en `main.py:102`).
  - **Variante x402:** `main.py:1470` (`async def x402_demo_purchase`, sin autenticación) → `main.py:1500` → `main.py:162`.
  - **Despliegue:** el `Dockerfile` (línea 47) arranca un único proceso uvicorn.
  - **Cron:** `run_daily_batch` (`main.py:1799`, `main.py:1802`) encadena dos liquidaciones.
- **Principal de menor confianza:** cualquier visitante anónimo de Internet.
- **Condiciones:**
  - modo live activo;
  - un solo worker;
  - en `/api/settle` basta una `idempotency_key` nueva; en demo-purchase ni eso, porque cada petición genera un memo con marca de tiempo.
- **Reproducción acotada (verificador v2-block):**
  1. Ejecutar `main.py` con la liquidación live activada, una clave ficticia, y `BRIDGE_SETTLE_CLI`/`BRIDGE_X402_PAY_CLI` apuntando a un fixture Node que tarda 1,5 s.
  2. Enviar `POST /api/settle {"scenario":"home_air","idempotency_key":"v2block-live"}` o `POST /api/x402/demo-purchase {"scenario":"business"}`.
  3. A los 0,1 s, enviar `GET /api/status`.
- **Resultado:** el GET concurrente tarda 1,575 s (settle) y 1,569 s (x402), frente a una base de 0,001–0,004 s. En modo simulado tarda 0,019–0,046 s.
- **Impacto:** mientras el puente espera la finalización de hasta 4 transacciones, el proceso no atiende ninguna petición (SPA, telemetría, Agent Card, cron). Un anónimo puede repetirlo, y cada petición además gasta gas del agente.
- **Corrección mínima:**
  - crear un helper `_run_bridge()` que ejecute el puente con `await run_in_threadpool(...)`, o con `asyncio.create_subprocess_exec` + `wait_for`;
  - protegerlo con un `asyncio.Semaphore(1)` compartido que devuelva 429 si está ocupado;
  - usarlo en **ambos** endpoints;
  - exigir un token de operador para liquidaciones y pagos live.
- **Test de regresión:** con un fixture lento en modo live, `/api/status` debe responder en menos de 100 ms concurrentemente, tanto con settle como con demo-purchase.

### C2 — El puente ignora el rechazo on-chain (Baja)

- **Dónde:**
  - `concordium-bridge/src/client.ts:362-366`: `signAndSendTransaction` devuelve el summary sin comprobar `transactionType === 'failed'`.
  - `concordium-bridge/src/settleCli.ts`: encadena `register_evidence` (136), `settle_reward` (158), `RegisterData` (169) y `allocate_impact` (188), y escribe `ok:true` (198).
  - `concordium-bridge/src/x402PayCli.ts:43`: hace lo mismo.
  - `main.py:127` acepta `ok` + `tx_hash`.
  - `main.py:947` guarda `SETTLED` y `main.py:955` guarda `impact_allocations`, que alimenta `/api/impact-treasury` y el dossier Art. 12.
  - `main.py:1515` guarda el hash x402 en `x402_purchases`.
- **Control hermano:** `deployTestnet.ts:94/138` y `deployImpactTreasury.ts:104/144` **sí** comprueban `'failed'`.
- **Cuándo se dispara:**
  - **Sin atacante:** pool pausado o sin saldo, calibración expirada, o topes, causa inactiva o autoridad expirada en `impact_treasury`.
  - **Provocado por un anónimo:** con un alias de un `evidence_id` ya liquidado. `toFixed32Bytes` (`settleCli.ts:34-40`) trata `hex`, `HEX`, `0x…` y `sha256(texto)` como el mismo id, mientras que el anti-replay de SQLite compara la cadena literal.
- **Impacto:**
  - la API, la tabla `settlements`, el reparto de impacto y el dossier Art. 12 muestran como hechas transacciones fallidas;
  - la evidencia queda bloqueada para reintentos aunque nunca se pagó.
  - **No hay pérdida ni doble pago:** los contratos rechazan, y el destinatario es el propio operador en Testnet.
- **Corrección mínima:**
  1. En `client.ts`, tras `waitForTransactionFinalization`, lanzar un error si `summary.summary.transactionType === 'failed'` e incluir el `rejectReason`. Así los dos CLI emiten `ok:false` con `exit 1`, y `main.py` responde 502 sin escribir `SETTLED`, `impact_allocations` ni `x402_purchases`.
  2. Si los pasos opcionales (Art. 12, impacto) deben tolerar fallos, devolver su estado explícito y no persistir sus hashes como éxito.
  3. Normalizar `idempotency_key` en `main.py` al mismo id canónico que usa el puente, o rechazar los formatos no canónicos.

### C3 — Fondos bloqueados en `impact_treasury` (Baja, nuevo)

- **Dónde:** `contracts/impact_treasury/src/lib.rs:220`. `allocate_impact` es `#[receive(payable)]` y solo actualiza contadores: `total_allocated += amount` en la línea 343.
- **Qué no tiene el contrato:** ningún `invoke_transfer` ni `withdraw`, ni un punto de entrada `upgrade`.
- **Cómo llegan los fondos:** el puente adjunta el importe de la recompensa en cada liquidación live con `impact_split` (`settleCli.ts:192`, desde `main.py:928`).
- **Qué promete el producto:** `README.md:40` y la SPA (`frontend/src/pages/landing/copy.ts:106`) dicen que el CCD se "enruta" a sensores escolares, reforestación y reserva. En realidad nunca sale del contrato.
- **Evidencia (verificador v2-treasury):**
  - se compiló el módulo offline;
  - exporta solo `init`, `allocate_impact`, `get_allocation`, `get_treasury_info`, `set_cause_active`, `set_paused` y `update_bounded_policy`;
  - importa 13 funciones del host y ninguna es `invoke`.
- **Impacto:** pérdida permanente del CCD asignado, acotada por `total_budget_cap` (500 CCD por defecto en `deployImpactTreasury.ts:65`, ampliable por el admin). Ocurre en cada liquidación legítima, y un anónimo puede acelerarlo con claves nuevas en `/api/settle`. Son CCD de Testnet del operador.
- **Corrección (requiere redeploy).** Elegir un modelo y alinear la documentación:
  - **(a)** transferir cada parte del split con `host.invoke_transfer` a una cuenta por causa guardada en `CauseInfo`;
  - **(b)** añadir un `withdraw(cause_id, to, amount)` solo para el admin y acotado por `total_allocated`;
  - **(c)** quitar `payable` y que el puente no adjunte CCD, si el vault es solo contable.

  En cualquier caso, añadir un `upgrade` restringido al admin.

## 3. Pendientes de validación (sin severidad)

El defecto de código de ambos está demostrado localmente. Lo que no se ve en el repositorio es el hecho de despliegue que decide si alguien resulta afectado.

| # | Título | Bloqueador exacto | Siguiente paso local | Comprobación del propietario (sin tráfico) |
|---|---|---|---|---|
| N1 | `API_AUTH_TOKEN` usa como valor por defecto el placeholder público `your_secure_random_api_token_here` (`main.py:1665` en telemetry y `main.py:1749` en cron; está igual en `.env.example:9`). Ninguna ruta nueva usa este fallback. | No se sabe si Render o HF Spaces definen la variable con otro valor. No hay `render.yaml` en el repo. | Ya reproducido de nuevo: con la variable ausente **o igual al placeholder**, el placeholder devuelve 200 en `/api/telemetry` (también en el campo JSON `token`) y en `/api/cron/daily-batch`. Con otro valor, devuelve 401. | En el panel de variables de Render/HF, comprobar que `API_AUTH_TOKEN` existe, no está vacía, es aleatoria (≥32 bytes) y no es el placeholder. Revisar también la cabecera del job de cron-job.org. **Si falta, rotar el token y tratarlo como confirmado.** |
| N2 | Cualquier cuenta de testnet puede ocupar y revocar los `evidence_id` predecibles del cron (`sha256("vera-daily-home-<fecha>")`, `main.py:1793-1794` → `settleCli.ts:39`) en `evidence_registry`, y `reward_pool.settle_reward` no comprueba `creator` ni `evidence_root` | `concordium-smart-contract-testing` sigue sin estar disponible offline para probar la llamada entre contratos. Tampoco se sabe si los pools desplegados tienen `evidence_registry = Some(...)`. | Lado del registro reproducido con un test wasm en run-1 (los contratos no cambiaron). Los ids del cron, recalculados en run-2, coinciden con un sha256 independiente. Falta un test de cadena local que espere `EvidenceRevoked`. | Consultar en modo solo lectura `get_pool_info` en las instancias de `CONCORDIUM_REWARD_POOL_INDEX` y `CONCORDIUM_BUSINESS_REWARD_POOL_INDEX`, y confirmar el `evidence_registry` y el *module reference*. Revisar eventos `EvidenceRegistered` de ids `vera-daily-*` cuyo `creator` no sea el agente. |

**Corrección sugerida para N1:** fallar cerrado. Si `API_AUTH_TOKEN` no existe o es igual al placeholder, la aplicación no arranca (o esos endpoints devuelven 503). Además:

- comparar con `hmac.compare_digest`;
- aceptar el token solo por cabecera;
- usar tokens distintos para el cron y para los dispositivos.

**Corrección sugerida para N2:** en `settle_reward`, exigir `view.creator == settler/admin` y que `view.evidence_root` coincida con el root liquidado. Otras opciones:

- restringir `register_evidence` o espaciar los ids por creador;
- hacer que los ids del cron no sean predecibles (HMAC sobre la fecha).

## 4. Candidatos rechazados (no son hallazgos)

| Fingerprint | Motivo del rechazo |
|---|---|
| `vera:backend:settle-client-chosen-evidence-id-replay` | Re-liquidar con otra `idempotency_key` es el **flujo diseñado** de la demo: la SPA genera una clave por clic (`useVera.ts:191`). El destinatario y el importe son fijos y los fondos van del pool del operador al propio operador. **Revalidado en run-2:** el motivo se sostiene. El bloqueo de CCD en el tesoro que provoca cada repetición es el hallazgo C3. |
| `vera:firmware:token-cleartext-http-query` | El sketch versionado apunta a `localhost` y hace un GET, pero el backend solo expone `POST /api/telemetry`. **Revalidado:** `hardware_files/` no ha cambiado. |
| `vera:backend:x402-payment-proof-unbound-local-lookup` (nuevo) | Es cierto que el gate x402 solo busca el `tx_hash` en SQLite (`main.py:1436`), sin ligarlo al escenario ni marcarlo como usado. Pero el certificado "de pago" es determinista y sale de datos sintéticos públicos: `GET /api/scenarios/*` expone el mismo `evidence_root`/`policy_hash`, y el propio `demo-purchase` anónimo lo entrega gratis en modo simulado. No hay comprador distinto (el `buyer_agent_id` es el propio vendedor) ni fondos o datos de terceros. Queda como endurecimiento (§5) si se abre a compradores externos. |

## 5. Endurecimiento recomendado (no son vulnerabilidades demostradas)

**Backend (`main.py`)**

- **Modo live en producción.** Exigir autenticación de operador y *rate limiting* en `/api/settle` **y en `/api/x402/demo-purchase`**. Además:
  - derivar `evidence_id` en el servidor a partir del contenido;
  - aplicar una lista blanca a `variant`;
  - limitar `idempotency_key` a `[A-Za-z0-9_-]{1,128}`, porque se incrusta en `metadata_uri`, que va on-chain.
- **Cron.**
  - Validar `date` con el formato estricto `YYYY-MM-DD` y un rango cercano a hoy.
  - Reservar el prefijo `vera-daily-*`. Hoy un anónimo puede usar antes esa clave en `/api/settle` y dejar el cron en `BLOCKED`.
  - Comparar el token con `secrets.compare_digest` en lugar de `!=`.
- **Errores del puente en el 502** (`_submit_onchain_settlement` / `_submit_onchain_x402_payment`). Devolver un mensaje genérico con un id de correlación y registrar `stderr` solo en el servidor.
  - Hoy un anónimo recibe *stack traces* de Node y rutas absolutas (incluida la del wallet).
  - Si `CONCORDIUM_AGENT_PRIVATE_KEY_PATH` apunta por error a un archivo con la clave hex en bruto, el mensaje de V8 `JSON.parse` revela sus **primeros 10 caracteres hex**. Reproducido.
- **x402.**
  - Si se abre a compradores reales, ligar el pago a `scenario`, importe y pagador, marcarlo como consumido y verificar la tx on-chain.
  - Firmar el certificado con una clave del operador: hoy `signature_sha256` es un sha256 sin secreto (`main.py:1404`).
  - Usar `INSERT` en lugar de `INSERT OR REPLACE` y validar el formato de `X-PAYMENT`.
- **MCP `verify-agent`.** Hoy devuelve `verified=true` para cualquier `agent_id`, porque los 5 checks se autoverifican. Documentarlo como demo o verificar de verdad la Agent Card del par.
- **Impact treasury.**
  - No persistir `impact_allocations` cuando `CONCORDIUM_IMPACT_TREASURY_INDEX` es 0.
  - Revisar el polvo de redondeo en el reparto por bps.
- **Telemetría.**
  - Redondear `lat`/`lon` en `/api/telemetry/recent` a la precisión de la UI (4 decimales), en lugar de exponer 7.
  - Validar el payload con Pydantic (límites de longitud y `allow_inf_nan=False`).
- **CORS y documentación de la API.**
  - Quitar `allow_credentials=True` del CORS, porque no hay cookies.
  - No combinar el `ACAO: *` manual del agent-card con `ACAC: true`.
  - Deshabilitar `/docs`, `/redoc` y `/openapi.json` fuera de desarrollo.
- **Fallos parciales.** Reconciliarlos guardando un estado `PENDING` antes de enviar.

**Puente (`concordium-bridge`)**

- `loadAccountSignerFromEnv`: envolver `readFileSync`/`parseWallet` y relanzar un error fijo, sin la ruta ni el contenido del archivo de clave.
- Validar al arrancar que la clave corresponde a `CONCORDIUM_AGENT_ACCOUNT_ADDRESS`.
- `dist/` local puede estar desincronizado de `src/`: recompilar siempre.
- `deployTestnet.ts`:
  - verificar con `getInstanceInfo`/`get_admin` que `CONCORDIUM_EXISTING_EVIDENCE_INDEX` es el registro propio antes de reutilizarlo;
  - comprobar que `VERA_INITIAL_POLICY_HASH` coincide con el `compute_policy_hash` de la configuración Python activa.

**Contratos**

- **Separación de roles:** hoy la misma clave caliente del backend es admin y settler de `reward_pool`, admin de `evidence_registry` y admin y agente de `impact_treasury`. Desplegar con una cuenta admin fría y delegar el rol operativo (`set_settler` / agente) en la cuenta caliente.
- **`reward_pool`:** tope por liquidación o por periodo, rotación de admin y `checked_add`.
- **`evidence_registry`:** transferencia de admin en dos pasos y cota superior para `calibration_expires_at`.

**Despliegue y repositorio**

- **`Dockerfile`:**
  - fijar la imagen base por digest;
  - instalar Python desde un `requirements.txt` con versiones y hashes, alineado con `pyproject.toml`. Hoy cada build de Render resuelve las últimas versiones en la imagen que maneja la clave del agente;
  - usar `npm ci --ignore-scripts` si el build lo permite.
- **`.dockerignore`:** usar patrones `**/.env`, `**/.env.*`, `**/keys/`, `**/*.pem`, `**/*.key` y `**/*.db`. Los actuales solo se aplican en la raíz.
- **`.gitignore`:** usar `**/env.h`, porque el sketch busca `hardware_files/co2GpsSensor/co2GpsSensor/env.h`, que no está ignorado.
- **`frontend/vercel.json`:** añadir CSP, `frame-ancestors`, HSTS y `Referrer-Policy`.
- **Frontend:**
  - el botón del PDF del dossier Art. 12 abre la ventana con `noopener` y por eso no puede escribir en ella (funcional);
  - `fmt()` en `reportExport.ts` debería pasar también por `escapeHtml`.

**Firmware e higiene**

- Si el firmware real envía el token por HTTP, migrar a TLS con POST + `Authorization` y usar tokens por dispositivo.
- No imprimir la URL con el token por `Serial`.
- El historial git contiene el hostname EC2 público de una infraestructura legacy: darlo de baja si sigue activo.

### Patrones positivos observados

- SQL siempre parametrizado.
- `subprocess` con lista de argumentos y JSON por stdin, sin shell.
- El cliente no controla destinatario, importe ni contrato.
- React sin `dangerouslySetInnerHTML` y PDF Art. 12 con escapado.
- A2A/MCP de solo lectura.
- Los roles de los contratos los fija `init_origin`.
- `impact_treasury` con topes, pausa, caducidad y anti-replay.
- Lockfiles npm y Cargo con integridad.
- Secretos fuera de git.
- Contenedor ejecutado como no root.

## 6. Cobertura

| Estado | Unidades |
|---|---|
| `covered` | 11 |
| `candidate` (con decisión final) | 8 |
| `blocked` / `deferred` / `out_of_scope` | 0 |

Las 19 unidades de run-2 cubren:

- **Ola 1 (13 unidades):**
  - x402 (gate y demo-purchase);
  - A2A, MCP y lectura de compliance / impact-treasury;
  - contrato `impact_treasury`;
  - el flujo `allocate_impact` / `RegisterData` del puente;
  - el panel nuevo del frontend;
  - la revalidación de C1, C2, N1, N2 y R1.
- **Ola 2 (6 unidades, tras el crítico):**
  - cron `daily-batch` (fecha libre y token);
  - propagación de errores del puente en el 502;
  - CORS y cabeceras;
  - lecturas anónimas (`telemetry/recent`, `status`, agent-card);
  - scripts de despliegue y roles;
  - dependencias y cadena de suministro.

Las superficies de run-1 que no cambiaron (escenarios, PolicyEngine, firmware, historial git) se dieron por cubiertas a partir del ledger de run-1.

Exclusiones justificadas:

- `AI-AND-LLM`: no hay LLM.
- `DESKTOP-MOBILE-AND-LOCAL-IPC`: no hay app nativa.
- `DATA-ISOLATION`: no es multi-tenant.

Los dos validadores de la skill (`validate-findings.cjs`: 8 registros; `validate-coverage-ledger.cjs`: 19 unidades) pasan.

## 7. Plan de atención priorizado (actualizado)

| Prioridad | Acción | Hallazgo | Esfuerzo | Requiere redeploy de contratos |
|---|---|---|---|---|
| 1 | Verificar hoy `API_AUTH_TOKEN` en Render/HF y en el job de cron. Aplicar fail-closed y `compare_digest` en el código. | N1 | 5 min + 30 min | No |
| 2 | Crear el helper `_run_bridge()` con threadpool/subproceso async y semáforo, y usarlo en `/api/settle` **y** `/api/x402/demo-purchase`. Proteger ambos con token de operador en modo live. | C1 | 2–3 h | No |
| 3 | Comprobar `transactionType === 'failed'` en `client.ts` (corrige settle, Art. 12, impacto y x402 a la vez). No persistir `impact_allocations` ni `x402_purchases` tras un fallo, y normalizar `idempotency_key`. | C2 | 2 h | No |
| 4 | **Decidir el modelo del Impact Vault** (transferir a causas, `withdraw` del admin, o no `payable`). Añadir `upgrade` y alinear README y SPA. Mientras tanto, dejar `CONCORDIUM_IMPACT_TREASURY_INDEX=0` o quitar el `amount` adjunto en `allocate_impact` para no seguir bloqueando CCD. | C3 | 0,5 día + redeploy | **Sí** |
| 5 | Leer `get_pool_info` de ambos pools. Si `evidence_registry` está enlazado, ligar `creator`/`evidence_root` en `settle_reward` y hacer los ids del cron no predecibles. | N2 | 1 h de comprobación; 0,5 día de corrección | Sí, si se confirma |
| 6 | Errores genéricos en el 502 y error fijo en `loadAccountSignerFromEnv` (evita filtrar rutas y fragmentos de clave). | §5 | 1 h | No |
| 7 | Separar la cuenta admin fría de la cuenta caliente del agente, aprovechando el redeploy de los puntos 4 y 5. | §5 | Junto al redeploy | Sí |
| 8 | Resto de la §5, empezando por `.dockerignore`, `.gitignore` (`env.h`), pins de pip, validación de `date` del cron y precisión GPS. | §5 | 0,5 día | No |

---

## 8. Re-auditoría `run-3` (2026-12-02, sobre `master@8525f64`)

Re-verificación técnica completa ejecutada en local sobre el árbol fusionado `master@8525f64` (sin tráfico a servicios desplegados y sin leer `.env`).

### Estado final de hallazgos de `run-2`

| ID | Severidad original | Estado en `run-3` | Evidencia reproducible en `master@8525f64` |
|---|---|---|---|
| **C1** | Media | **Cerrado** | `_run_bridge()` ejecuta el puente en `run_in_threadpool` detrás de `asyncio.Semaphore` (429 + `Retry-After` en público; espera en cron). Verificado por `test_bridge_call_does_not_block_event_loop` y `test_bridge_semaphore_returns_429_when_busy`. |
| **C2** | Baja | **Cerrado** | `client.ts` lanza `TransactionRejectedError` ante `transactionType === 'failed'`; los pasos opcionales reportan `art12_status` / `impact_status` y no persisten hashes fallidos; `idempotency_key` normalizada. Verificado por `concordium-bridge` `test:failures` (**10/10 OK**) y `test_live_optional_step_failures_are_not_counted_as_allocations`. |
| **C3** | Baja | **Cerrado** | `impact_treasury` v2 añade `withdraw` solo admin (CEI + `invoke_transfer`), `set_agent` y `upgrade`. Bytecode `impact_treasury_v2.wasm.v1` verificado: importa `invoke` y exporta `impact_treasury.withdraw`, `impact_treasury.upgrade` e `impact_treasury.set_agent`. `cargo concordium test`: **6/6 OK**. Redesplegado con admin frío en `<13204, 0>`; instancia previa `<13197, 0>` retirada. |
| **N1** | Pendiente | **Cerrado** | Propietario confirmó `API_AUTH_TOKEN` aleatorio en Render y cron-job.org; `main.py` falla cerrado (`503`) si falta o coincide con el placeholder público. Verificado por `test_n1_fail_closed_api_and_cron_tokens`. |
| **N2** | Pendiente | **Cerrado** | Lectura `get_pool_info` confirmó `evidence_registry = Some(<13192, 0>)`; `reward_pool` v2 valida `view.creator ∈ {admin, settler}` (`EvidenceCreatorMismatch`) + `checked_add` (`cargo concordium test`: **5/5 OK**), redesplegado con admin frío en `<13205, 0>` y `<13206, 0>`. Cron soporta IDs HMAC no predecibles (`VERA_CRON_ID_SECRET`). |

### Endurecimiento adicional (§5) verificado en `run-3`
- **Separación de roles (TODO-4):** contratos v2 desplegados desde cuenta admin fría (`3Gm9...yAtm`) con delegación `set_agent` / `set_settler` a la cuenta caliente (`3qvv...xZWN`); validación `init_evidence_registry` en `deployTestnet.ts`.
- **Protección opcional en modo live (TODO-5):** `VERA_LIVE_REQUIRE_OPERATOR_TOKEN` (default `false` para la demo; `401`/`503` cuando se activa en live).
- **Cadena de suministro y cabeceras (TODO-6):** `Dockerfile` fijado a `python:3.11-slim@sha256:7032841967d07aa3353905945dc186901c89b6b319c61425f4439f677a4a8a34`, `pyproject.toml` alineado con `requirements.txt`, cabeceras CSP/HSTS/`X-Content-Type-Options`/`Referrer-Policy`/`Permissions-Policy` en `frontend/vercel.json`.
- **x402 y MCP (TODO-7):** `X-PAYMENT` ligado a `scenario` e importe mínimo + firma opcional `HMAC-SHA256` (`VERA_X402_SIGNING_SECRET`); MCP `/api/mcp/verify-agent` rechaza `agent_id` externos arbitrarios.

### Resumen de baterías en `run-3`
- **Rust (`cargo concordium test`):** `evidence_registry` **4/4**, `reward_pool` **5/5**, `impact_treasury` **6/6** (15/15 OK).
- **Python (`unittest`):** **34/34 OK** (incluye paridad byte a byte Python ↔ Node).
- **`concordium-bridge`:** `build`, `typecheck`, `test:vectors` y `test:failures` (**10/10 OK**).
- **Frontend:** `typecheck`, `build` y `validate:all` (**11/11 componentes válidos**).
- **Alcance excluido explícitamente:** el firmware físico ESP8266 (`hardware_files/co2GpsSensor/`) queda fuera de alcance operativo durante el hackathon (dispositivo no conectado en vivo a Render; ya clasificado como candidato rechazado en `run-1`/`run-2`). Queda abierto para una verificación opcional posterior con la skill multi-agente original (`~/security-audit-skill/`) si el equipo desea regenerar `findings.json`.
