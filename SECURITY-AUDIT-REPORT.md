# Informe de auditoría de seguridad — VERA-CONCORDIUM

| Campo | Valor |
|---|---|
| Fecha | 2026-12-01 |
| Commit auditado | `a6f8475` (rama `master`, árbol limpio) |
| Perfil | *standard reducido* (auditoría "mediana") |
| Ejecución | Revisión de código + pruebas locales acotadas en sandbox (bwrap: sin red, entorno vacío, `.env` real enmascarado, solo escritura en scratch). **No se envió tráfico a ningún servicio desplegado** (Render / HF Spaces / Vercel / Concordium Testnet). |
| Agentes | 5 cazadores en paralelo + 1 crítico de cobertura + 6 verificadores independientes (12 en total) |
| Ejecuciones previas | Ninguna: es la primera auditoría y no hay ledger anterior |
| Artefactos completos | `~/security-audit-skill/VERA-CONCORDIUM/run-1/` (`findings.json`, `coverage-ledger.json`, evidencias en `agents/*/artifacts/`) |

> **Alcance parcial.** Esta fue una sola ola de caza. Las fases 3 y 5 (validación y re-verificación) se fusionaron: cada candidato tuvo **un** verificador independiente, no dos. Tampoco se lanzó un segundo crítico "final-clean". El crítico post-ola no encontró huecos de cobertura (`stop=true`), pero eso no garantiza que el objetivo esté agotado.

---

## 1. Resumen de postura

El backend no presenta inyecciones (SQL parametrizado, `subprocess` sin shell), XSS (React escapa todo; probado con cargas maliciosas) ni secretos versionados (se revisó todo el historial git). Los contratos Rust controlan bien quién puede pagar y configurar.

Los problemas reales están en el **flujo de liquidación en modo live** (`CONCORDIUM_LIVE_SETTLEMENT=true`):

- el endpoint público `/api/settle` puede bloquear todo el servidor mientras espera a la cadena;
- el puente da por buenas transacciones que el contrato rechazó;
- hay dos puntos que dependen de la configuración desplegada y que el propietario debe comprobar: el token por defecto y la ocupación de `evidence_id` on-chain.

## 2. Hallazgos confirmados

| # | Severidad | Título | Frontera afectada | Resultado observado |
|---|---|---|---|---|
| C1 | **Media** | `subprocess.run` síncrono en el handler `async` de `/api/settle` bloquea el event loop | Internet anónimo → disponibilidad del backend compartido | `GET /api/status` pasa de 0,002 s a 1,57 s mientras dura una liquidación simulada de 1,5 s. En despliegue el tope es de 60 s por petición. |
| C2 | **Baja** | El puente devuelve `ok:true` aunque la transacción sea rechazada on-chain, y el backend guarda `SETTLED` | Puente → integridad del registro de liquidaciones | Con el SDK real y una finalización `failed`, `settleCli` sale con `exit 0`. Además, la API responde `settled:true` y crea una segunda fila `SETTLED` usando la clave alias `'A'*64` tras `'a'*64`. |

### C1 — Bloqueo del event loop por liquidación anónima (Media)

- **Dónde:** `main.py:587-588` (`async def settle_scenario`, sin autenticación) → `main.py:649` → `main.py:95` (`subprocess.run(..., timeout=60)`). El `Dockerfile` (línea 47) arranca un único proceso uvicorn y `run_daily_batch` (`main.py:856`, `main.py:859`) encadena dos liquidaciones.
- **Principal de menor confianza:** cualquier visitante anónimo de Internet.
- **Condiciones:**
  - modo live activo (`CONCORDIUM_LIVE_SETTLEMENT=true` + clave del agente);
  - un solo worker;
  - cada petición necesita un `idempotency_key` nuevo, lo cual es trivial.
- **Reproducción acotada:**
  1. Ejecutar `main.py` con la liquidación live activada, una clave ficticia y `BRIDGE_SETTLE_CLI` apuntando a un fixture Node que tarda 1,5 s.
  2. Enviar `POST /api/settle {"scenario":"home_air","idempotency_key":"vblock-live"}`.
  3. A los 0,1 s, enviar `GET /api/status`.
- **Resultado:** el GET concurrente tarda 1,573 s, frente a 0,002 s de base. En modo simulado tarda 0,017 s, lo que aísla la causa en el `subprocess.run`.
- **Impacto:** mientras dura cada liquidación, el proceso no atiende ninguna petición (SPA, telemetría IoT, Agent Card ni cron). Un anónimo puede repetirlo, y cada petición además consume comisiones (gas) de la cuenta del agente. El servicio se recupera solo al terminar.
- **Corrección mínima:** ejecutar el puente fuera del loop con `await run_in_threadpool(...)` o con `asyncio.create_subprocess_exec` + `wait_for`. Añadir un `asyncio.Semaphore(1)` que devuelva 429 si está ocupado y exigir un token de operador para la liquidación live.
- **Test de regresión:** con un fixture lento en modo live, `/api/status` debe responder en menos de 100 ms de forma concurrente.

### C2 — El puente ignora el rechazo on-chain (Baja)

- **Dónde:**
  - `concordium-bridge/src/client.ts:357` (`signAndSendTransaction` no inspecciona `summary.summary.transactionType`);
  - `concordium-bridge/src/settleCli.ts:132` (solo usa `transactionHash`);
  - `main.py:116` (acepta `ok` + `tx_hash`);
  - `main.py:671` (guarda `SETTLED`).
- **Control hermano:** `deployTestnet.ts:94` y `deployTestnet.ts:138` sí comprueban `'failed'`.
- **Agravante:** `toFixed32Bytes` (`settleCli.ts:23`) trata como el mismo `evidence_id` de 32 bytes a `hex`, `HEX`, `0x…` y a `sha256hex(texto)`. En cambio, el anti-replay de SQLite (`main.py:618`) compara la cadena literal. Con eso, un anónimo puede provocar el rechazo cuando quiera.
- **Condiciones:** modo live, sin autenticación, y que exista una liquidación previa cuya clave sea conocida. También se dispara sin atacante cuando el pool está pausado o sin saldo.
- **Impacto:** el registro y la respuesta de la API no son íntegros, porque se marcan como pagadas transacciones fallidas y los fallos reales quedan ocultos. **No hay pérdida ni doble pago:** el contrato rechaza la transacción y el destinatario es la propia cuenta del agente.
- **Corrección mínima:**
  1. En `client.ts`, después de `waitForTransactionFinalization`, lanzar un error si `summary.summary.transactionType === 'failed'`. Así `settleCli` emite `ok:false` con `exit 1` y `main.py` responde 502 sin escribir `SETTLED`.
  2. Comprobar también el resultado de `register_evidence`.
  3. Normalizar `idempotency_key` en `main.py` al mismo identificador canónico que usa el puente, o rechazar los formatos no canónicos.

## 3. Pendientes de validación (sin severidad)

En los dos casos el defecto de código está demostrado localmente. Lo que no se puede ver desde el repositorio es el hecho de despliegue que decide si alguien resulta afectado.

| # | Título | Bloqueador exacto | Siguiente paso local | Comprobación del propietario (sin tráfico) |
|---|---|---|---|---|
| N1 | `API_AUTH_TOKEN` usa como valor por defecto el placeholder público `your_secure_random_api_token_here` (`main.py:722`, `main.py:806`; aparece igual en `.env.example:9`) | No se sabe si Render o HF Spaces definen la variable con un valor distinto | Ya reproducido: si la variable no existe, el placeholder devuelve 200 en `/api/telemetry` (también en el campo JSON `token`) y en `/api/cron/daily-batch`. Con la variable definida, devuelve 401. | En el panel de variables de Render/HF, verificar que `API_AUTH_TOKEN` existe, no está vacía, es aleatoria (≥32 bytes) y no es el placeholder. Revisar también la cabecera del job de cron externo. **Si falta, rotar el token y tratarlo como confirmado.** |
| N2 | Cualquier cuenta de testnet puede ocupar y revocar los `evidence_id` predecibles del cron (`sha256("vera-daily-home-<fecha>")`) en `evidence_registry`, y `reward_pool.settle_reward` no comprueba `creator` ni `evidence_root` | `concordium-smart-contract-testing` no está disponible offline para probar la llamada entre contratos. Tampoco se sabe si los pools desplegados tienen `evidence_registry = Some(...)`. | Ya reproducido en un test wasm (lado del registro): el tercero registra el id, el agente recibe `DuplicateEvidenceId`, el tercero revoca y el agente no puede revocar. Falta un test de cadena local con ambos contratos que espere `EvidenceRevoked` en `settle_reward`. | Consultar en modo solo lectura `get_pool_info` en las instancias de `CONCORDIUM_REWARD_POOL_INDEX` y `CONCORDIUM_BUSINESS_REWARD_POOL_INDEX`. Confirmar el `evidence_registry` configurado y que el *module reference* coincide con los `.wasm.v1` de este commit. Revisar eventos `EvidenceRegistered` de ids `vera-daily-*` cuyo `creator` no sea el agente. |

**Corrección sugerida para N1:** fallar cerrado. Si `API_AUTH_TOKEN` no existe o es igual al placeholder, la aplicación no debe arrancar (o esos endpoints deben devolver 503). Además:

- comparar con `hmac.compare_digest`;
- aceptar el token solo por la cabecera `Authorization`;
- usar un token distinto para el cron y para los dispositivos.

**Corrección sugerida para N2:**

- en `reward_pool.settle_reward`, exigir `view.creator == settler/admin` y que `view.evidence_root` coincida con el root liquidado (pasarlo como parámetro);
- o restringir `register_evidence` a cuentas autorizadas o espaciar los ids por creador;
- hacer que los ids del cron no sean predecibles, por ejemplo con un HMAC sobre la fecha usando un secreto del operador.

## 4. Candidatos rechazados (no son hallazgos)

| Fingerprint | Motivo del rechazo |
|---|---|
| `vera:backend:settle-client-chosen-evidence-id-replay` | Re-liquidar la misma evidencia con otra `idempotency_key` es el **flujo diseñado** de la demo: la SPA genera una clave nueva por clic y el README define el anti-replay por clave. El destinatario y el importe son fijos: los fondos van del pool del operador a la cuenta del mismo operador, en testnet. Queda como endurecimiento (ver §5) si se lleva a producción. |
| `vera:firmware:token-cleartext-http-query` | El sketch versionado apunta a `localhost` del propio ESP8266 y hace un GET, pero el backend solo expone `POST /api/telemetry`. Ninguna ruta del código del repositorio llega a un sink real, y el firmware desplegado no está versionado. |

## 5. Endurecimiento recomendado (no son vulnerabilidades demostradas)

**Backend (`main.py`)**

- Si el modo live se lleva a producción, exigir autenticación de operador y *rate limiting* en `/api/settle`. Además:
  - derivar `evidence_id` en el servidor a partir del contenido (`scenario|evidence_root|policy_hash|ventana`);
  - aplicar una lista blanca a `variant`;
  - validar `date` del cron como fecha ISO no futura;
  - limitar `idempotency_key` a `[A-Za-z0-9_-]{1,128}`. Hoy se incrusta sin límite en `metadata_uri`, que el agente firma y escribe on-chain.
- No devolver al cliente el `stderr`/`error` del puente en el 502 (`main.py:117-121`): usar un mensaje genérico y registrar el detalle en el servidor. Hoy puede revelar rutas internas.
- Reconciliar los fallos parciales: si la tx se confirma pero el subprocess expira o falla el INSERT, guardar un estado `PENDING` antes de enviar.
- Validar `/api/telemetry` con un modelo Pydantic que limite longitudes y use `allow_inf_nan=False`: hoy `NaN` provoca un 500 e `Infinity` se acepta.
- Deshabilitar `/docs`, `/redoc` y `/openapi.json` fuera de `APP_ENV=development`.
- Quitar `allow_credentials=True` del CORS: no se usan cookies.

**Puente (`concordium-bridge`)**

- `dist/` local está desincronizado con `src/` (falta `settleCli.js`). El Dockerfile recompila, pero conviene no depender de un `dist/` obsoleto.
- Validar al arrancar que la clave corresponde a `CONCORDIUM_AGENT_ACCOUNT_ADDRESS` y exigir una ruta absoluta en `CONCORDIUM_AGENT_PRIVATE_KEY_PATH`.

**Contratos**

- `reward_pool`: añadir un tope de importe por liquidación o por periodo (`max_amount_per_settlement`) y permitir rotar el admin. Usar `checked_add` en los contadores.
- `evidence_registry`: hacer la transferencia de admin en dos pasos y fijar una cota superior para `calibration_expires_at`.

**Despliegue y repositorio**

- `Dockerfile`:
  - fijar la imagen base por digest;
  - instalar Python desde un `requirements.txt` con versiones y hashes (`--require-hashes`), porque hoy `pip install fastapi uvicorn …` no fija versiones y diverge de `pyproject.toml`;
  - fijar la versión de NodeSource o la huella de su clave GPG.
- `.dockerignore`: añadir `**/.env`, `**/.env.*`, `**/*.export`, `**/*.pem`, `**/*.key`, `**/keys/` y `**/*.db`. Los patrones actuales solo se aplican en la raíz y `COPY concordium-bridge` podría arrastrar secretos colocados en ese subdirectorio.
- `.gitignore:177` ignora `/hardware_files/co2GpsSensor/env.h`, pero el sketch busca el archivo en `hardware_files/co2GpsSensor/co2GpsSensor/env.h`, que **no** está ignorado. Usar `**/env.h` y añadir un `env.h.example`.
- `frontend/vercel.json`: añadir CSP (`script-src 'self'`), `frame-ancestors`, HSTS y `Referrer-Policy`.
- `frontend/src/lib/format.ts:10-16`: `fmt()` devuelve `String(value)` sin escapar dentro del HTML de impresión de `reportExport.ts`. Hoy no hay ninguna fuente controlable, pero conviene aplicar también `escapeHtml`.

**Firmware**

- Si el firmware real envía el token por HTTP, migrar a `WiFiClientSecure` con CA o *pinning*, usar POST con `Authorization` y tokens por dispositivo distintos del token del cron.
- No imprimir la URL con el token por `Serial`.
- Quitar el `ESP8266WebServer` del puerto 80, que no se necesita.

**Higiene**

- El historial git contiene el hostname EC2 público de una infraestructura legacy (no es una credencial). Si ese host sigue activo, darlo de baja.

### Patrones positivos observados

- SQL siempre parametrizado.
- `subprocess` con lista de argumentos y JSON por stdin, sin shell.
- El cliente no controla destinatario, importe ni contrato.
- React sin `dangerouslySetInnerHTML`, con `escapeHtml` en la ventana de impresión.
- Lockfiles npm con `integrity`.
- Secretos fuera de git en todo el historial.
- Contenedor ejecutado como usuario no root.
- Contratos con *checks-effects-interactions* y anti-replay on-chain.

## 6. Cobertura

| Estado | Unidades |
|---|---|
| `covered` | 6 |
| `candidate` (con decisión final) | 8 |
| `blocked` / `deferred` / `out_of_scope` | 0 |

Las 14 unidades cubren:

- **Backend FastAPI:** settle, anti-replay, telemetry, cron, agotamiento de recursos y escenarios.
- **Puente:** inyección por stdin y manejo de claves.
- **Contratos:** `reward_pool` y `evidence_registry`.
- **Frontend:** XSS, CORS y clickjacking.
- **Firmware.**
- **Despliegue:** cadena de suministro, secretos e historial git.

Exclusiones justificadas:

- `AI-AND-LLM`: no hay LLM.
- `DESKTOP-MOBILE-AND-LOCAL-IPC`: no hay app nativa ni IPC.
- `PROTOCOLS-RPC`: el gRPC solo es saliente.
- `DATA-ISOLATION`: no es multi-tenant.

Resultado del crítico post-ola: sin unidades faltantes ni reasignaciones. Los dos validadores de la skill (`validate-findings.cjs` y `validate-coverage-ledger.cjs`) pasan.

## 7. Prioridad de atención sugerida

1. **N1:** verificar hoy `API_AUTH_TOKEN` en el despliegue (5 minutos) y aplicar el fail-closed en el código.
2. **C1:** sacar `subprocess.run` del event loop, añadir el semáforo y proteger `/api/settle` en modo live.
3. **C2:** comprobar el outcome de la tx en `client.ts` y normalizar `idempotency_key`.
4. **N2:** validar la configuración de los pools y, si `evidence_registry` está enlazado, ligar `creator`/`evidence_root` en `settle_reward` (requiere redeploy de los contratos).
5. Endurecimiento de la §5, empezando por `.dockerignore`, `.gitignore` (`env.h`), errores del 502 y las dependencias del Dockerfile.
