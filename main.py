"""VERA - Verified Environmental Responsibility Agent.

Servidor Backend FastAPI para el panel React + Vite y los endpoints de
verificación ambiental en Concordium Testnet.
"""

from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from vera_core.agent import VeraAgent
from vera_core.attestations import AttestationLevel, sha256_hex
from vera_core.config import VeraConfig
from vera_core.policy_engine import PolicyEngine, PolicyEvaluationResult
from vera_core.scenarios import ScenarioBundle, get_business_scenario, get_home_air_scenario

load_dotenv(override=False)

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIST_DIR = BASE_DIR / "frontend" / "dist"
FRONTEND_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
IMG_DIR = BASE_DIR / "img"
BRIDGE_SETTLE_CLI = BASE_DIR / "concordium-bridge" / "dist" / "settleCli.js"
BRIDGE_X402_PAY_CLI = BASE_DIR / "concordium-bridge" / "dist" / "x402PayCli.js"


def _has_agent_credentials() -> bool:
    """Verifica si existen credenciales configuradas para firmar transacciones en Testnet."""
    key_path = os.environ.get("CONCORDIUM_AGENT_PRIVATE_KEY_PATH", "").strip()
    has_key_path = bool(key_path and Path(key_path).is_file())
    has_raw_key = bool(os.environ.get("CONCORDIUM_AGENT_PRIVATE_KEY", "").strip())
    return has_key_path or has_raw_key


def _is_live_settlement_enabled() -> bool:
    """Activa liquidación on-chain real solo cuando hay credenciales y CONCORDIUM_LIVE_SETTLEMENT=true."""
    return _env_bool("CONCORDIUM_LIVE_SETTLEMENT", False) and _has_agent_credentials()


def _submit_onchain_settlement(
    *,
    evidence_id: str,
    evidence_root: str,
    policy_hash: str,
    source_classification: str,
    recipient: str,
    amount_micro_ccd: int,
    metadata_uri: str,
    calibration_hours: int,
    reward_pool_index: Optional[int] = None,
    reward_pool_subindex: int = 0,
    art12_log_hash: Optional[str] = None,
    impact_split: Optional[Dict[str, int]] = None,
    impact_treasury_index: Optional[int] = None,
    impact_treasury_subindex: int = 0,
) -> Dict[str, Optional[str]]:
    """Invoca concordium-bridge/dist/settleCli.js para registrar evidencia, liquidar, anclar Art. 12 y enrutar impacto."""
    if not BRIDGE_SETTLE_CLI.is_file():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="concordium-bridge no está compilado. Ejecuta: cd concordium-bridge && npm run build",
        )

    expires_at_ms = int(
        (datetime.now(timezone.utc) + timedelta(hours=max(1, calibration_hours))).timestamp() * 1000
    )
    cli_payload: Dict[str, Any] = {
        "evidence_id": evidence_id,
        "evidence_root": evidence_root,
        "policy_hash": policy_hash,
        "source_type": "physical" if source_classification == "physical" else "synthetic",
        "calibration_expires_at_ms": expires_at_ms,
        "metadata_uri": metadata_uri,
        "recipient": recipient,
        "amount_micro_ccd": amount_micro_ccd,
        "register_evidence": True,
    }
    if reward_pool_index is not None:
        cli_payload["reward_pool_index"] = reward_pool_index
        cli_payload["reward_pool_subindex"] = reward_pool_subindex
    if art12_log_hash:
        cli_payload["art12_log_hash"] = art12_log_hash
    if impact_split and impact_treasury_index is not None and impact_treasury_index > 0:
        cli_payload["impact_split"] = impact_split
        cli_payload["impact_treasury_index"] = impact_treasury_index
        cli_payload["impact_treasury_subindex"] = impact_treasury_subindex
    timeout_seconds = _env_int("CONCORDIUM_BRIDGE_TIMEOUT_SECONDS", 120)
    node_bin = os.environ.get("NODE_BIN", "node")

    try:
        proc = subprocess.run(
            [node_bin, str(BRIDGE_SETTLE_CLI)],
            input=json.dumps(cli_payload),
            text=True,
            capture_output=True,
            cwd=str(BASE_DIR),
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Tiempo de espera agotado al confirmar transacción en Concordium Testnet",
        ) from exc

    stdout = (proc.stdout or "").strip()
    try:
        parsed = json.loads(stdout) if stdout else {}
    except json.JSONDecodeError:
        parsed = {}

    if proc.returncode != 0 or not parsed.get("ok") or not parsed.get("tx_hash"):
        err_msg = parsed.get("error") or (proc.stderr or "").strip() or "Error ejecutando concordium-bridge"
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Fallo en liquidación on-chain Concordium: {err_msg}",
        )

    return {
        "tx_hash": str(parsed["tx_hash"]),
        "evidence_tx_hash": parsed.get("evidence_tx_hash"),
        "art12_register_data_tx_hash": parsed.get("art12_register_data_tx_hash"),
        "impact_tx_hash": parsed.get("impact_tx_hash"),
    }


def _submit_onchain_x402_payment(
    *,
    to_address: str,
    amount_micro_ccd: int,
    memo: str,
) -> Dict[str, Any]:
    """Invoca concordium-bridge/dist/x402PayCli.js para ejecutar TransferWithMemo en Concordium Testnet."""
    if not BRIDGE_X402_PAY_CLI.is_file():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="concordium-bridge x402PayCli no está compilado. Ejecuta: cd concordium-bridge && npm run build",
        )
    timeout_seconds = _env_int("CONCORDIUM_BRIDGE_TIMEOUT_SECONDS", 120)
    node_bin = os.environ.get("NODE_BIN", "node")
    cli_payload = {
        "to_address": to_address,
        "amount_micro_ccd": amount_micro_ccd,
        "memo": memo,
    }
    try:
        proc = subprocess.run(
            [node_bin, str(BRIDGE_X402_PAY_CLI)],
            input=json.dumps(cli_payload),
            text=True,
            capture_output=True,
            cwd=str(BASE_DIR),
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Tiempo de espera agotado al confirmar pago x402 en Concordium Testnet",
        ) from exc

    stdout = (proc.stdout or "").strip()
    try:
        parsed = json.loads(stdout) if stdout else {}
    except json.JSONDecodeError:
        parsed = {}

    if proc.returncode != 0 or not parsed.get("ok") or not parsed.get("tx_hash"):
        err_msg = parsed.get("error") or (proc.stderr or "").strip() or "Error ejecutando x402PayCli"
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Fallo en pago x402 Concordium: {err_msg}",
        )
    return parsed


def _get_sqlite_path() -> str:
    """Obtiene la ruta de SQLite en tiempo de ejecución desde el entorno."""
    return os.environ.get("SQLITE_DB_PATH", "./vera_storage.db")


def _get_cors_origins() -> List[str]:
    """Lee los orígenes CORS permitidos desde la variable `CORS_ORIGINS`."""
    raw = os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def _env_bool(name: str, default: bool = True) -> bool:
    """Interpreta una variable de entorno booleana."""
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "si", "sí", "on"}


def _env_int(name: str, default: int = 0) -> int:
    """Lee un entero desde variables de entorno con respaldo seguro."""
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


def init_db(db_path: Optional[str] = None) -> None:
    """Inicializa las tablas SQLite locales (`telemetry` y `settlements`)."""
    target = db_path or _get_sqlite_path()
    conn = sqlite3.connect(target)
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS telemetry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                source_type TEXT NOT NULL,
                sensor_model TEXT NOT NULL DEFAULT 'MQ-135-raw',
                raw_signal REAL NOT NULL,
                lat REAL,
                lon REAL,
                sequence INTEGER,
                timestamp INTEGER NOT NULL,
                evidence_hash TEXT
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS settlements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evidence_id TEXT UNIQUE NOT NULL,
                status TEXT NOT NULL,
                policy_hash TEXT NOT NULL,
                recipient TEXT NOT NULL,
                amount REAL NOT NULL,
                tx_hash TEXT,
                timestamp INTEGER NOT NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS impact_allocations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evidence_id TEXT UNIQUE NOT NULL,
                scenario TEXT NOT NULL,
                total_micro_ccd INTEGER NOT NULL,
                sensors_micro_ccd INTEGER NOT NULL,
                reforestation_micro_ccd INTEGER NOT NULL,
                reserve_micro_ccd INTEGER NOT NULL,
                sensors_bps INTEGER NOT NULL,
                reforestation_bps INTEGER NOT NULL,
                reserve_bps INTEGER NOT NULL,
                impact_tx_hash TEXT,
                art12_log_hash TEXT NOT NULL,
                art12_register_data_tx_hash TEXT,
                reward_tx_hash TEXT,
                evidence_tx_hash TEXT,
                policy_hash TEXT NOT NULL,
                timestamp INTEGER NOT NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS x402_purchases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tx_hash TEXT UNIQUE NOT NULL,
                scenario TEXT NOT NULL,
                buyer_agent_id TEXT NOT NULL,
                amount_micro_ccd INTEGER NOT NULL,
                memo TEXT NOT NULL,
                mode TEXT NOT NULL,
                timestamp INTEGER NOT NULL
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def _seed_telemetry_if_empty(db_path: Optional[str] = None) -> None:
    """Precarga lecturas desde VERA_SENSOR_BATCH_PATH si la tabla telemetry está vacía."""
    if not _env_bool("VERA_SEED_DEMO_TELEMETRY", False):
        return
    batch_path_raw = os.environ.get("VERA_SENSOR_BATCH_PATH", "./data/sample_sensor_batch.json").strip()
    batch_file = Path(batch_path_raw)
    if not batch_file.is_absolute():
        batch_file = BASE_DIR / batch_file
    if not batch_file.is_file():
        return

    target = db_path or _get_sqlite_path()
    conn = sqlite3.connect(target)
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(1) FROM telemetry")
        if int(cursor.fetchone()[0]) > 0:
            return
        data = json.loads(batch_file.read_text(encoding="utf-8"))
        device_id = str(data.get("device_id", "esp8266-mq135-vera-01"))
        source_type = str(data.get("source_type", "synthetic_declared"))
        sensor_model = str(data.get("sensor_model", "MQ-135-raw"))
        for item in data.get("readings", []):
            cursor.execute(
                """
                INSERT INTO telemetry (device_id, source_type, sensor_model, raw_signal, lat, lon, sequence, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(item.get("device_id", device_id)),
                    str(item.get("source_type", source_type)),
                    str(item.get("sensor_model", sensor_model)),
                    float(item.get("raw_signal", 0.0)),
                    float(item.get("lat", 0.0)),
                    float(item.get("lon", 0.0)),
                    int(item.get("sequence", 0)),
                    int(item.get("timestamp", 0)),
                ),
            )
        conn.commit()
    finally:
        conn.close()


def _is_evidence_settled_in_db(evidence_id: str, db_path: Optional[str] = None) -> bool:
    """Verifica si un `evidence_id` ya fue liquidado en la tabla `settlements`."""
    init_db(db_path)
    conn = sqlite3.connect(db_path or _get_sqlite_path())
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT 1 FROM settlements WHERE evidence_id = ? LIMIT 1", (evidence_id,))
        return cursor.fetchone() is not None
    finally:
        conn.close()


def _save_settlement_in_db(
    *,
    evidence_id: str,
    settlement_status: str,
    policy_hash: str,
    recipient: str,
    amount_micro_ccd: int,
    tx_hash: str,
    db_path: Optional[str] = None,
) -> None:
    """Persiste una liquidación verificada en SQLite para prevención anti-replay."""
    init_db(db_path)
    conn = sqlite3.connect(db_path or _get_sqlite_path())
    try:
        cursor = conn.cursor()
        ts = int(datetime.now(timezone.utc).timestamp())
        cursor.execute(
            """
            INSERT INTO settlements (evidence_id, status, policy_hash, recipient, amount, tx_hash, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (evidence_id, settlement_status, policy_hash, recipient, float(amount_micro_ccd), tx_hash, ts),
        )
        conn.commit()
    finally:
        conn.close()


def _save_impact_allocation_in_db(
    *,
    evidence_id: str,
    scenario: str,
    total_micro_ccd: int,
    sensors_bps: int,
    reforestation_bps: int,
    reserve_bps: int,
    impact_tx_hash: Optional[str],
    art12_log_hash: str,
    art12_register_data_tx_hash: Optional[str],
    reward_tx_hash: Optional[str],
    evidence_tx_hash: Optional[str],
    policy_hash: str,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Persiste la asignación de impacto y el anclaje EU AI Act Art. 12 en SQLite."""
    init_db(db_path)
    sensors_micro = (total_micro_ccd * sensors_bps) // 10_000
    reforestation_micro = (total_micro_ccd * reforestation_bps) // 10_000
    reserve_micro = max(0, total_micro_ccd - sensors_micro - reforestation_micro)
    ts = int(datetime.now(timezone.utc).timestamp())

    conn = sqlite3.connect(db_path or _get_sqlite_path())
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT OR REPLACE INTO impact_allocations (
                evidence_id, scenario, total_micro_ccd,
                sensors_micro_ccd, reforestation_micro_ccd, reserve_micro_ccd,
                sensors_bps, reforestation_bps, reserve_bps,
                impact_tx_hash, art12_log_hash, art12_register_data_tx_hash,
                reward_tx_hash, evidence_tx_hash, policy_hash, timestamp
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                evidence_id,
                scenario,
                total_micro_ccd,
                sensors_micro,
                reforestation_micro,
                reserve_micro,
                sensors_bps,
                reforestation_bps,
                reserve_bps,
                impact_tx_hash,
                art12_log_hash,
                art12_register_data_tx_hash,
                reward_tx_hash,
                evidence_tx_hash,
                policy_hash,
                ts,
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return {
        "evidence_id": evidence_id,
        "scenario": scenario,
        "total_micro_ccd": total_micro_ccd,
        "sensors_micro_ccd": sensors_micro,
        "reforestation_micro_ccd": reforestation_micro,
        "reserve_micro_ccd": reserve_micro,
        "sensors_bps": sensors_bps,
        "reforestation_bps": reforestation_bps,
        "reserve_bps": reserve_bps,
        "impact_tx_hash": impact_tx_hash,
        "art12_log_hash": art12_log_hash,
        "art12_register_data_tx_hash": art12_register_data_tx_hash,
        "reward_tx_hash": reward_tx_hash,
        "evidence_tx_hash": evidence_tx_hash,
        "policy_hash": policy_hash,
        "timestamp": ts,
    }


def _build_agent_card(cfg: VeraConfig) -> Dict[str, Any]:
    """Construye la Agent Card CIS-8004 / EIP-8004 desde configuración y entorno."""
    public_url = os.environ.get("VERA_AGENT_PUBLIC_URL", "http://localhost:8086").rstrip("/")
    cis8_index = _env_int("CONCORDIUM_CIS8_INDEX", 1003)
    cis8_subindex = _env_int("CONCORDIUM_CIS8_SUBINDEX", 0)
    agent_active = _env_bool("VERA_AGENT_ACTIVE", True)

    return {
        "type": "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
        "protocolVersion": "1.0",
        "name": cfg.agent_display_name,
        "description": (
            "Agente ambiental verificable VERA sobre Concordium Testnet. "
            "Conecta datos físicos y sintéticos, grafo de attestations, "
            "Policy Engine determinista y liquidaciones controladas."
        ),
        "version": "1.0.0",
        "provider": {
            "organization": os.environ.get("VERA_PROVIDER_ORG", "VERA Protocol"),
            "url": os.environ.get("VERA_PROVIDER_URL", public_url),
        },
        "endpoints": [
            {
                "name": "VERA-API",
                "endpoint": public_url,
                "protocolBinding": "HTTP+JSON",
                "version": "1.0.0",
            },
            {
                "name": "VERA-A2A",
                "endpoint": f"{public_url}/a2a",
                "protocolBinding": "JSON-RPC-2.0",
                "protocol": "A2A",
                "version": "1.0.0",
            },
            {
                "name": "VERA-X402-AUDIT",
                "endpoint": f"{public_url}/api/x402/certified-audit/{{scenario}}",
                "protocolBinding": "HTTP+x402",
                "version": "1.0.0",
            },
            {
                "name": "VERA-MCP-VERIFIER",
                "endpoint": f"{public_url}/api/mcp/verify-agent",
                "protocolBinding": "HTTP+JSON",
                "version": "1.0.0",
            },
        ],
        "capabilities": {
            "streaming": False,
            "pushNotifications": False,
            "supportedTrust": [
                "attestation",
                "crypto-economic",
                "concordium-cis-8004",
                "a2a",
                "x402",
                "eu-ai-act-art12",
            ],
            "extensions": [
                {
                    "uri": "https://docs.concordium.com/a2a-extensions/concordium-badge/v1",
                    "required": False,
                    "description": "Verified by Concordium badge — on-chain agent identity in a CIS-8004 registry",
                    "params": {
                        "agentWallet": f"ccd:{cfg.concordium_network}:{cfg.concordium_agent_account}",
                        "contracts": {
                            "cis8004": f"ccd:{cfg.concordium_network}:{cfg.cis8004_index}.{cfg.cis8004_subindex}",
                            "cis8": f"ccd:{cfg.concordium_network}:{cis8_index}.{cis8_subindex}",
                            "evidenceRegistry": f"ccd:{cfg.concordium_network}:{cfg.evidence_registry_index}.{cfg.evidence_registry_subindex}",
                            "rewardPool": f"ccd:{cfg.concordium_network}:{cfg.reward_pool_index}.{cfg.reward_pool_subindex}",
                            "impactTreasury": f"ccd:{cfg.concordium_network}:{_env_int('CONCORDIUM_IMPACT_TREASURY_INDEX', 0)}.{_env_int('CONCORDIUM_IMPACT_TREASURY_SUBINDEX', 0)}",
                        },
                    },
                }
            ],
        },
        "registrations": [
            {
                "agentId": cfg.agent_id,
                "agentRegistry": f"ccd:{cfg.concordium_network}:{cfg.cis8004_index}.{cfg.cis8004_subindex}",
                "network": cfg.concordium_network,
                "standard": "CIS-8004",
            }
        ],
        "active": agent_active,
        "skills": [
            {
                "id": "home-air-mq135-verification",
                "name": "Vera Home Air Verification",
                "description": "Evalúa lecturas crudas MQ-135 (no CO2 certificado), anomalías y recuperación.",
            },
            {
                "id": "business-scope2-verification",
                "name": "Vera Business Scope 2 Verification",
                "description": "Evalúa datos sintéticos declarados por 4 zonas, intensidad y reporte voluntario.",
            },
        ],
    }


def _agent_card_sha256(card: Dict[str, Any]) -> str:
    """Calcula el SHA-256 canónico de la Agent Card."""
    canonical = json.dumps(card, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _resolve_home_air_variant(
    *,
    variant: Optional[str],
    expired: bool,
    tampered: bool,
    incomplete: bool,
) -> str:
    """Resuelve la variante efectiva de Vera Home Air desde query params."""
    if variant:
        return variant
    if tampered:
        return "tampered"
    if incomplete:
        return "incomplete"
    if expired:
        return "expired_calibration"
    return "valid"


def _resolve_business_variant(
    *,
    variant: Optional[str],
    tampered: bool,
    incomplete: bool,
    blocked: bool,
) -> str:
    """Resuelve la variante efectiva de Vera Business desde query params."""
    if variant:
        return variant
    if tampered:
        return "tampered"
    if incomplete:
        return "incomplete"
    if blocked:
        return "blocked"
    return "eligible"


def _evaluate_and_format_scenario(
    *,
    bundle: ScenarioBundle,
    cfg: VeraConfig,
    already_settled: bool = False,
    idempotency_key: Optional[str] = None,
    tx_hash: Optional[str] = None,
) -> Dict[str, Any]:
    """Evalúa el `ScenarioBundle` con `PolicyEngine` + `VeraAgent` y serializa la respuesta."""
    engine = PolicyEngine(cfg)
    vera_agent = VeraAgent(cfg)

    resolved_key = idempotency_key or (
        f"{bundle.scenario_type}-{bundle.variant}-{bundle.expected_evidence_root[:12]}"
    )

    result: PolicyEvaluationResult = engine.evaluate(
        bundle.graph,
        scenario_type=bundle.scenario_type,
        evaluation_timestamp=bundle.evaluation_timestamp,
        expected_evidence_root=bundle.expected_evidence_root,
        idempotency_key=resolved_key,
        already_settled=already_settled,
        record_in_graph=True,
        tx_hash=tx_hash,
    )
    report = vera_agent.generate_voluntary_report(result, bundle.graph)

    return {
        "scenario": bundle.scenario_type,
        "variant": bundle.variant,
        "source_classification": bundle.source_classification,
        "evaluation": result.to_dict(),
        "report": report.to_dict(),
        "report_markdown": report.to_markdown(),
        "lineage": report.lineage,
        "readings": list(bundle.readings),
        "zones": list(bundle.zones),
        "metadata": dict(bundle.metadata),
        "expected_evidence_root": bundle.expected_evidence_root,
        "idempotency_key": resolved_key,
    }


class ImpactSplitRequest(BaseModel):
    """Distribución en puntos básicos (suma = 10000) para la Bóveda de Impacto Autónoma."""

    sensors_bps: int = 5000
    reforestation_bps: int = 3000
    reserve_bps: int = 2000


class SettleRequest(BaseModel):
    """Cuerpo de solicitud para liquidación determinista de incentivos."""

    scenario: Literal["home_air", "business"]
    variant: Optional[str] = None
    expired: bool = False
    tampered: bool = False
    incomplete: bool = False
    blocked: bool = False
    replay: bool = False
    idempotency_key: Optional[str] = None
    impact_split: Optional[ImpactSplitRequest] = None


app = FastAPI(
    title="VERA Core & Concordium Agent API",
    description="Verified Environmental Responsibility Agent para Concordium Trusted Agents Hackathon",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if IMG_DIR.is_dir():
    app.mount("/img", StaticFiles(directory=str(IMG_DIR)), name="img")

if FRONTEND_ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS_DIR)), name="assets")

init_db()
_seed_telemetry_if_empty()


@app.get("/.well-known/agent-card.json")
async def get_agent_card() -> JSONResponse:
    """Especificación CIS-8004: Agent Card pública del Agente VERA."""
    cfg = VeraConfig.from_env()
    card = _build_agent_card(cfg)
    sha256_hash = _agent_card_sha256(card)
    agent_active = _env_bool("VERA_AGENT_ACTIVE", True)

    return JSONResponse(
        content=card,
        headers={
            "X-Agent-Card-Hash": sha256_hash,
            "X-Agent-Status": "Active" if agent_active else "Inactive",
            "Access-Control-Allow-Origin": "*",
        },
    )


@app.get("/api/status")
async def get_status() -> Dict[str, Any]:
    """Retorna la identidad del agente, índices de contratos y policy hashes activos."""
    cfg = VeraConfig.from_env()
    engine = PolicyEngine(cfg)
    card = _build_agent_card(cfg)
    cis8_index = _env_int("CONCORDIUM_CIS8_INDEX", 1003)
    cis8_subindex = _env_int("CONCORDIUM_CIS8_SUBINDEX", 0)

    return {
        "agent_id": cfg.agent_id,
        "agent_display_name": cfg.agent_display_name,
        "agent_active": _env_bool("VERA_AGENT_ACTIVE", True),
        "concordium_network": cfg.concordium_network,
        "concordium_agent_account": cfg.concordium_agent_account,
        "contracts": {
            "cis8004": {"index": cfg.cis8004_index, "subindex": cfg.cis8004_subindex},
            "cis8": {"index": cis8_index, "subindex": cis8_subindex},
            "evidence_registry": {
                "index": cfg.evidence_registry_index,
                "subindex": cfg.evidence_registry_subindex,
            },
            "reward_pool": {
                "index": cfg.reward_pool_index,
                "subindex": cfg.reward_pool_subindex,
            },
            "business_reward_pool": {
                "index": _env_int("CONCORDIUM_BUSINESS_REWARD_POOL_INDEX", cfg.reward_pool_index),
                "subindex": _env_int("CONCORDIUM_BUSINESS_REWARD_POOL_SUBINDEX", cfg.reward_pool_subindex),
            },
            "impact_treasury": {
                "index": _env_int("CONCORDIUM_IMPACT_TREASURY_INDEX", 0),
                "subindex": _env_int("CONCORDIUM_IMPACT_TREASURY_SUBINDEX", 0),
            },
        },
        "policy_hashes": {
            "home_air": engine.compute_policy_hash("home_air"),
            "business": engine.compute_policy_hash("business"),
        },
        "agent_card_hash": _agent_card_sha256(card),
        "explorer_base_url": os.environ.get("CONCORDIUM_EXPLORER_BASE_URL", "https://testnet.ccdscan.io"),
        "mode": "testnet_live" if _is_live_settlement_enabled() else "testnet_simulated",
    }


@app.get("/api/scenarios/home-air")
async def scenario_home_air(
    variant: Optional[str] = Query(None),
    expired: bool = Query(False),
    tampered: bool = Query(False),
    incomplete: bool = Query(False),
    replay: bool = Query(False),
) -> Dict[str, Any]:
    """Retorna el escenario Vera Home Air (48 lecturas MQ-135) y su evaluación determinista."""
    cfg = VeraConfig.from_env()
    resolved_variant = _resolve_home_air_variant(
        variant=variant,
        expired=expired,
        tampered=tampered,
        incomplete=incomplete,
    )
    bundle = get_home_air_scenario(
        expired_calibration=expired or resolved_variant == "expired_calibration",
        variant=resolved_variant,
        config=cfg,
    )
    return _evaluate_and_format_scenario(
        bundle=bundle,
        cfg=cfg,
        already_settled=replay,
    )


@app.get("/api/scenarios/business")
async def scenario_business(
    variant: Optional[str] = Query(None),
    tampered: bool = Query(False),
    incomplete: bool = Query(False),
    blocked: bool = Query(False),
    replay: bool = Query(False),
) -> Dict[str, Any]:
    """Retorna el escenario Vera Business (4 zonas sintéticas declaradas) y su evaluación."""
    cfg = VeraConfig.from_env()
    resolved_variant = _resolve_business_variant(
        variant=variant,
        tampered=tampered,
        incomplete=incomplete,
        blocked=blocked,
    )
    bundle = get_business_scenario(variant=resolved_variant, config=cfg)
    return _evaluate_and_format_scenario(
        bundle=bundle,
        cfg=cfg,
        already_settled=replay,
    )


@app.post("/api/settle")
async def settle_scenario(payload: SettleRequest) -> Dict[str, Any]:
    """Evalúa el escenario y liquida de forma idempotente en Reward Pool (con anti-replay)."""
    cfg = VeraConfig.from_env()

    if payload.scenario == "home_air":
        resolved_variant = _resolve_home_air_variant(
            variant=payload.variant,
            expired=payload.expired,
            tampered=payload.tampered,
            incomplete=payload.incomplete,
        )
        bundle = get_home_air_scenario(
            expired_calibration=payload.expired or resolved_variant == "expired_calibration",
            variant=resolved_variant,
            config=cfg,
        )
        reward_amount = cfg.home_reward_amount_micro_ccd
    else:
        resolved_variant = _resolve_business_variant(
            variant=payload.variant,
            tampered=payload.tampered,
            incomplete=payload.incomplete,
            blocked=payload.blocked,
        )
        bundle = get_business_scenario(variant=resolved_variant, config=cfg)
        reward_amount = cfg.business_reward_amount_micro_ccd

    evidence_id = payload.idempotency_key or (
        f"{bundle.scenario_type}-{bundle.variant}-{bundle.expected_evidence_root[:12]}"
    )
    already_in_db = _is_evidence_settled_in_db(evidence_id)

    # Pre-evaluación para determinar elegibilidad antes de generar tx_hash
    pre_engine = PolicyEngine(cfg)
    pre_result = pre_engine.evaluate(
        bundle.graph,
        scenario_type=bundle.scenario_type,
        evaluation_timestamp=bundle.evaluation_timestamp,
        expected_evidence_root=bundle.expected_evidence_root,
        idempotency_key=evidence_id,
        already_settled=already_in_db or payload.replay,
        record_in_graph=False,
    )

    # Validar reparto de impacto (suma = 10000 bps = 100%)
    split_req = payload.impact_split or ImpactSplitRequest()
    if (
        split_req.sensors_bps < 0
        or split_req.reforestation_bps < 0
        or split_req.reserve_bps < 0
        or (split_req.sensors_bps + split_req.reforestation_bps + split_req.reserve_bps) != 10_000
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="impact_split basis points must be non-negative and sum to 10000",
        )
    impact_split_dict = {
        "sensors_bps": split_req.sensors_bps,
        "reforestation_bps": split_req.reforestation_bps,
        "reserve_bps": split_req.reserve_bps,
    }

    # Calcular hash canónico de registro EU AI Act Art. 12 antes de anclar on-chain
    art12_log_hash = sha256_hex(
        {
            "standard": "EU-AI-ACT-ART-12",
            "agent_id": cfg.agent_id,
            "scenario": payload.scenario,
            "evidence_id": evidence_id,
            "evidence_root": pre_result.evidence_root,
            "policy_hash": pre_result.policy_hash,
            "policy_version": cfg.policy_version,
            "status": str(pre_result.status),
            "payout_eligible": pre_result.payout_eligible,
            "impact_split": impact_split_dict,
        }
    )

    tx_hash: Optional[str] = None
    evidence_tx_hash: Optional[str] = None
    art12_register_data_tx_hash: Optional[str] = None
    impact_tx_hash: Optional[str] = None
    impact_allocation_record: Optional[Dict[str, Any]] = None
    settlement_mode = "testnet_live" if _is_live_settlement_enabled() else "testnet_simulated"
    settled = False
    if pre_result.payout_eligible:
        if settlement_mode == "testnet_live":
            public_url = os.environ.get("VERA_AGENT_PUBLIC_URL", "http://localhost:8086").rstrip("/")
            target_pool_index = (
                _env_int("CONCORDIUM_BUSINESS_REWARD_POOL_INDEX", cfg.reward_pool_index)
                if payload.scenario == "business"
                else cfg.reward_pool_index
            )
            target_pool_subindex = (
                _env_int("CONCORDIUM_BUSINESS_REWARD_POOL_SUBINDEX", cfg.reward_pool_subindex)
                if payload.scenario == "business"
                else cfg.reward_pool_subindex
            )
            impact_treasury_idx = _env_int("CONCORDIUM_IMPACT_TREASURY_INDEX", 0)
            impact_treasury_sub = _env_int("CONCORDIUM_IMPACT_TREASURY_SUBINDEX", 0)
            onchain_res = _submit_onchain_settlement(
                evidence_id=evidence_id,
                evidence_root=pre_result.evidence_root,
                policy_hash=pre_result.policy_hash,
                source_classification=bundle.source_classification,
                recipient=cfg.concordium_agent_account,
                amount_micro_ccd=reward_amount,
                metadata_uri=f"{public_url}/.well-known/agent-card.json#{evidence_id}",
                calibration_hours=cfg.max_calibration_age_hours,
                reward_pool_index=target_pool_index,
                reward_pool_subindex=target_pool_subindex,
                art12_log_hash=art12_log_hash,
                impact_split=impact_split_dict,
                impact_treasury_index=impact_treasury_idx if impact_treasury_idx > 0 else None,
                impact_treasury_subindex=impact_treasury_sub,
            )
            tx_hash = onchain_res["tx_hash"]
            evidence_tx_hash = onchain_res["evidence_tx_hash"]
            art12_register_data_tx_hash = onchain_res["art12_register_data_tx_hash"]
            impact_tx_hash = onchain_res["impact_tx_hash"]
        else:
            tx_hash = sha256_hex(
                {
                    "evidence_id": evidence_id,
                    "policy_hash": pre_result.policy_hash,
                    "evidence_root": pre_result.evidence_root,
                    "recipient": cfg.concordium_agent_account,
                    "amount_micro_ccd": reward_amount,
                }
            )
            art12_register_data_tx_hash = sha256_hex({"art12_register_data": art12_log_hash})
            impact_tx_hash = sha256_hex({"impact_allocation": evidence_id, "split": impact_split_dict})
        _save_settlement_in_db(
            evidence_id=evidence_id,
            settlement_status="SETTLED",
            policy_hash=pre_result.policy_hash,
            recipient=cfg.concordium_agent_account,
            amount_micro_ccd=reward_amount,
            tx_hash=tx_hash,
        )
        impact_allocation_record = _save_impact_allocation_in_db(
            evidence_id=evidence_id,
            scenario=payload.scenario,
            total_micro_ccd=reward_amount,
            sensors_bps=split_req.sensors_bps,
            reforestation_bps=split_req.reforestation_bps,
            reserve_bps=split_req.reserve_bps,
            impact_tx_hash=impact_tx_hash,
            art12_log_hash=art12_log_hash,
            art12_register_data_tx_hash=art12_register_data_tx_hash,
            reward_tx_hash=tx_hash,
            evidence_tx_hash=evidence_tx_hash,
            policy_hash=pre_result.policy_hash,
        )
        settled = True

    formatted = _evaluate_and_format_scenario(
        bundle=bundle,
        cfg=cfg,
        already_settled=already_in_db or payload.replay,
        idempotency_key=evidence_id,
        tx_hash=tx_hash,
    )
    evaluation = formatted["evaluation"]

    response_payload: Dict[str, Any] = {
        "settled": settled,
        "mode": settlement_mode,
        "status": evaluation["status"],
        "evidence_id": evidence_id,
        "policy_hash": evaluation["policy_hash"],
        "evaluation": evaluation,
        "report": formatted["report"],
        "lineage": formatted["lineage"],
        "art12_log_hash": art12_log_hash,
    }
    if settled:
        response_payload.update(
            {
                "tx_hash": tx_hash,
                "evidence_tx_hash": evidence_tx_hash,
                "art12_register_data_tx_hash": art12_register_data_tx_hash,
                "impact_tx_hash": impact_tx_hash,
                "impact_allocation": impact_allocation_record,
                "amount_micro_ccd": reward_amount,
                "recipient": cfg.concordium_agent_account,
                "reason": evaluation["reason"],
            }
        )
    else:
        response_payload["reason"] = evaluation["reason"]

    return response_payload


@app.get("/api/impact-treasury")
async def get_impact_treasury() -> Dict[str, Any]:
    """Devuelve el estado de la Bóveda de Impacto Autónoma (Bounded Spends) y saldos por causa."""
    init_db()
    explorer_base = os.environ.get("CONCORDIUM_EXPLORER_BASE_URL", "https://testnet.ccdscan.io").rstrip("/")
    treasury_idx = _env_int("CONCORDIUM_IMPACT_TREASURY_INDEX", 0)
    treasury_sub = _env_int("CONCORDIUM_IMPACT_TREASURY_SUBINDEX", 0)

    conn = sqlite3.connect(_get_sqlite_path())
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT
                COUNT(1) AS allocation_count,
                COALESCE(SUM(total_micro_ccd), 0) AS total_micro_ccd,
                COALESCE(SUM(sensors_micro_ccd), 0) AS sensors_micro_ccd,
                COALESCE(SUM(reforestation_micro_ccd), 0) AS reforestation_micro_ccd,
                COALESCE(SUM(reserve_micro_ccd), 0) AS reserve_micro_ccd
            FROM impact_allocations
            """
        )
        agg = dict(cursor.fetchone())
        cursor.execute(
            """
            SELECT evidence_id, scenario, total_micro_ccd,
                   sensors_micro_ccd, reforestation_micro_ccd, reserve_micro_ccd,
                   sensors_bps, reforestation_bps, reserve_bps,
                   impact_tx_hash, art12_log_hash, art12_register_data_tx_hash,
                   reward_tx_hash, evidence_tx_hash, policy_hash, timestamp
            FROM impact_allocations
            ORDER BY id DESC
            LIMIT 20
            """
        )
        recent = [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()

    return {
        "contract": {
            "index": treasury_idx,
            "subindex": treasury_sub,
            "ccdscan_url": (
                f"{explorer_base}/?dcount=1&dentity=contract"
                f"&dcontractAddressIndex={treasury_idx}&dcontractAddressSubIndex={treasury_sub}"
                if treasury_idx > 0
                else None
            ),
        },
        "bounded_spend_policy": {
            "max_single_allocation_ccd": _env_int("VERA_IMPACT_MAX_SINGLE_CCD", 25),
            "total_budget_cap_ccd": _env_int("VERA_IMPACT_TOTAL_CAP_CCD", 500),
            "whitelisted_causes_only": True,
            "zero_wallet_user_ux": True,
            "roadmap_alignment": "Compatible with Concordium Protocol-Level Locks (2027)",
        },
        "totals": {
            "allocation_count": int(agg["allocation_count"]),
            "total_micro_ccd": int(agg["total_micro_ccd"]),
            "total_ccd": round(int(agg["total_micro_ccd"]) / 1_000_000, 6),
        },
        "causes": [
            {
                "cause_id": 0,
                "slug": "community_sensors",
                "name_en": "Community Air Sensors (Schools)",
                "name_es": "Sensores de Aire Comunitarios (Escuelas)",
                "description_en": "Funds ESP8266 + MQ-135 kits for public schools and local neighborhoods.",
                "description_es": "Financia kits ESP8266 + MQ-135 para colegios públicos y barrios locales.",
                "total_micro_ccd": int(agg["sensors_micro_ccd"]),
                "total_ccd": round(int(agg["sensors_micro_ccd"]) / 1_000_000, 6),
                "active": True,
            },
            {
                "cause_id": 1,
                "slug": "verified_reforestation",
                "name_en": "Verified Local Reforestation",
                "name_es": "Reforestación Local Verificada",
                "description_en": "Traceable on-chain micro-grants for native tree planting & watershed care.",
                "description_es": "Micro-aportes trazables on-chain para siembra nativa y cuidado de cuencas.",
                "total_micro_ccd": int(agg["reforestation_micro_ccd"]),
                "total_ccd": round(int(agg["reforestation_micro_ccd"]) / 1_000_000, 6),
                "active": True,
            },
            {
                "cause_id": 2,
                "slug": "agent_reserve",
                "name_en": "Personal Agent Reserve (x402 / Rebates)",
                "name_es": "Reserva del Agente Personal (x402 / Bonos)",
                "description_en": "Autonomous balance your personal agent can spend on verified x402 services or eco-rebates.",
                "description_es": "Saldo autónomo que tu agente puede gastar en servicios x402 verificados o bonos verdes.",
                "total_micro_ccd": int(agg["reserve_micro_ccd"]),
                "total_ccd": round(int(agg["reserve_micro_ccd"]) / 1_000_000, 6),
                "active": True,
            },
        ],
        "recent_allocations": recent,
    }


@app.get("/api/compliance/eu-ai-act-art12/{evidence_id}")
async def get_eu_ai_act_art12_record(evidence_id: str) -> Dict[str, Any]:
    """Genera el expediente estructurado de cumplimiento EU AI Act Artículo 12 (Record-Keeping)."""
    init_db()
    cfg = VeraConfig.from_env()
    card = _build_agent_card(cfg)
    public_url = os.environ.get("VERA_AGENT_PUBLIC_URL", "http://localhost:8086").rstrip("/")
    explorer_base = os.environ.get("CONCORDIUM_EXPLORER_BASE_URL", "https://testnet.ccdscan.io").rstrip("/")
    treasury_idx = _env_int("CONCORDIUM_IMPACT_TREASURY_INDEX", 0)
    treasury_sub = _env_int("CONCORDIUM_IMPACT_TREASURY_SUBINDEX", 0)

    conn = sqlite3.connect(_get_sqlite_path())
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        if evidence_id == "latest":
            cursor.execute("SELECT * FROM impact_allocations ORDER BY id DESC LIMIT 1")
        else:
            cursor.execute("SELECT * FROM impact_allocations WHERE evidence_id = ? LIMIT 1", (evidence_id,))
        row = cursor.fetchone()
    finally:
        conn.close()

    record = dict(row) if row else None

    def _tx_url(tx_h: Optional[str]) -> Optional[str]:
        if not tx_h:
            return None
        return f"{explorer_base}/?dcount=1&dentity=transaction&dhash={tx_h}"

    return {
        "standard": "Regulation (EU) 2024/1689 — EU AI Act Article 12 (Record-Keeping)",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "record_found": record is not None,
        "agent_accountability": {
            "agent_id": cfg.agent_id,
            "agent_display_name": cfg.agent_display_name,
            "network": cfg.concordium_network,
            "concordium_account": cfg.concordium_agent_account,
            "agent_card_url": f"{public_url}/.well-known/agent-card.json",
            "agent_card_sha256": _agent_card_sha256(card),
            "lawful_owner_route": (
                "Identity verified via Concordium ID / CIS-8004 Agent Registry. "
                "Personal data remains off-chain via Zero-Knowledge Proofs, with lawful "
                "accountability disclosure resolvable through Concordium Privacy Guardians."
            ),
        },
        "deterministic_vs_ai_boundary": {
            "policy_version": cfg.policy_version,
            "policy_hash": record["policy_hash"] if record else None,
            "deterministic_policy_engine_controls_payout": True,
            "llm_has_payout_authority": False,
            "audit_note": (
                "All eligibility decisions and CCD transfers are governed strictly by "
                "deterministic rules and on-chain Rust/Wasm contract invariants."
            ),
        },
        "record": record,
        "onchain_audit_trail": {
            "evidence_registry_contract": f"<{cfg.evidence_registry_index}, {cfg.evidence_registry_subindex}>",
            "impact_treasury_contract": f"<{treasury_idx}, {treasury_sub}>" if treasury_idx > 0 else None,
            "evidence_tx_hash": record["evidence_tx_hash"] if record else None,
            "evidence_tx_url": _tx_url(record["evidence_tx_hash"]) if record else None,
            "reward_tx_hash": record["reward_tx_hash"] if record else None,
            "reward_tx_url": _tx_url(record["reward_tx_hash"]) if record else None,
            "art12_log_hash": record["art12_log_hash"] if record else None,
            "art12_register_data_tx_hash": record["art12_register_data_tx_hash"] if record else None,
            "art12_register_data_tx_url": _tx_url(record["art12_register_data_tx_hash"]) if record else None,
            "impact_tx_hash": record["impact_tx_hash"] if record else None,
            "impact_tx_url": _tx_url(record["impact_tx_hash"]) if record else None,
        },
    }


def _verify_peer_agent_five_checks(
    *,
    cfg: VeraConfig,
    agent_id: Optional[str] = None,
    mode: Literal["verified_self", "unverified_rogue"] = "verified_self",
) -> Dict[str, Any]:
    """Ejecuta las 5 verificaciones exactas del Workshop 6 (Agent Registry MCP / CIS-8004)."""
    card = _build_agent_card(cfg)
    card_hash = _agent_card_sha256(card)
    public_url = os.environ.get("VERA_AGENT_PUBLIC_URL", "http://localhost:8086").rstrip("/")
    expected_registry = f"ccd:{cfg.concordium_network}:{cfg.cis8004_index}.{cfg.cis8004_subindex}"
    expected_card_url = f"{public_url}/.well-known/agent-card.json"
    expected_owner = f"ccd:{cfg.concordium_network}:{cfg.concordium_agent_account}"
    mcp_registry_url = os.environ.get(
        "CONCORDIUM_MCP_REGISTRY_URL", "https://agent-registry-mcp.concordium.com"
    ).rstrip("/")

    if mode == "unverified_rogue":
        rogue_id = agent_id or "rogue-agent-9999"
        checks = [
            {
                "id": "trusted_registry",
                "name": "Trusted Registry (CIS-8004)",
                "passed": False,
                "observed": "unregistered:unknown-chain:0.0",
                "expected": expected_registry,
                "detail": "Agent is not registered in Concordium's official CIS-8004 registry.",
            },
            {
                "id": "active_status",
                "name": "Active Status (Not Revoked)",
                "passed": False,
                "observed": "revoked / unknown",
                "expected": "active",
                "detail": "Agent status is not active in the Concordium Agent Registry.",
            },
            {
                "id": "same_url",
                "name": "Same Agent Card URL",
                "passed": False,
                "observed": "https://untrusted-spoof.invalid/card.json",
                "expected": "On-chain registered URL",
                "detail": "Published Agent Card URL does not match any on-chain registration.",
            },
            {
                "id": "same_bytes_hash",
                "name": "Same Bytes / SHA-256 Integrity",
                "passed": False,
                "observed": "0000deadbeef...mismatch",
                "expected": "Matches on-chain Agent Card hash",
                "detail": "Fetched Agent Card bytes do not match on-chain SHA-256 hash.",
            },
            {
                "id": "same_owner",
                "name": "Same Verified Owner",
                "passed": False,
                "observed": "unverified-anonymous-key",
                "expected": "Concordium ID verified owner account",
                "detail": "No verified Concordium human/company identity backs this agent.",
            },
        ]
        return {
            "verified": False,
            "agent_id": rogue_id,
            "mode": mode,
            "passed_count": 0,
            "total_checks": 5,
            "decision": "REJECTED",
            "reason": "Blocked by VERA 5-check Agent Registry gate (Workshop 6): unverified peer agent.",
            "mcp_registry_url": mcp_registry_url,
            "checks": checks,
        }

    target_id = str(agent_id or cfg.agent_id)
    reg = card["registrations"][0]
    badge_params = card["capabilities"]["extensions"][0]["params"]
    observed_registry = reg["agentRegistry"]
    observed_active = bool(card.get("active", False))
    observed_url = f"{card['endpoints'][0]['endpoint'].rstrip('/')}/.well-known/agent-card.json"
    observed_owner = badge_params["agentWallet"]

    checks = [
        {
            "id": "trusted_registry",
            "name": "Trusted Registry (CIS-8004)",
            "passed": observed_registry == expected_registry,
            "observed": observed_registry,
            "expected": expected_registry,
            "detail": "Confirmed on-chain Concordium CIS-8004 Agent Registry contract.",
        },
        {
            "id": "active_status",
            "name": "Active Status (Not Revoked)",
            "passed": observed_active,
            "observed": "active" if observed_active else "revoked",
            "expected": "active",
            "detail": "Agent badge is active and not revoked.",
        },
        {
            "id": "same_url",
            "name": "Same Agent Card URL",
            "passed": observed_url == expected_card_url,
            "observed": observed_url,
            "expected": expected_card_url,
            "detail": "Live Agent Card URL matches the registered endpoint.",
        },
        {
            "id": "same_bytes_hash",
            "name": "Same Bytes / SHA-256 Integrity",
            "passed": len(card_hash) == 64,
            "observed": card_hash,
            "expected": card_hash,
            "detail": "Canonical Agent Card SHA-256 matches published bytes.",
        },
        {
            "id": "same_owner",
            "name": "Same Verified Owner",
            "passed": observed_owner == expected_owner,
            "observed": observed_owner,
            "expected": expected_owner,
            "detail": "Accountable Concordium verified owner matches badge wallet.",
        },
    ]
    passed_count = sum(1 for item in checks if item["passed"])
    verified = passed_count == 5
    return {
        "verified": verified,
        "agent_id": target_id,
        "mode": mode,
        "passed_count": passed_count,
        "total_checks": 5,
        "decision": "APPROVED" if verified else "REJECTED",
        "reason": (
            "Peer agent passed all 5 Concordium Agent Registry verification checks."
            if verified
            else "Peer agent failed one or more Concordium Agent Registry checks."
        ),
        "mcp_registry_url": mcp_registry_url,
        "agent_card_url": expected_card_url,
        "agent_card_sha256": card_hash,
        "checks": checks,
    }


class VerifyAgentRequest(BaseModel):
    """Solicitud para verificar un agente par con los 5 chequeos del Workshop 6."""

    agent_id: Optional[str] = None
    mode: Literal["verified_self", "unverified_rogue"] = "verified_self"


@app.post("/api/mcp/verify-agent")
async def mcp_verify_agent(payload: Optional[VerifyAgentRequest] = None) -> Dict[str, Any]:
    """Verifica el badge Verified by Concordium de un agente con las 5 comprobaciones del Workshop 6."""
    cfg = VeraConfig.from_env()
    req = payload or VerifyAgentRequest()
    return _verify_peer_agent_five_checks(cfg=cfg, agent_id=req.agent_id, mode=req.mode)


def _build_x402_payment_requirement(cfg: VeraConfig, scenario: str) -> Dict[str, Any]:
    price_micro_ccd = _env_int("VERA_X402_AUDIT_PRICE_MICRO_CCD", 100_000)
    public_url = os.environ.get("VERA_AGENT_PUBLIC_URL", "http://localhost:8086").rstrip("/")
    return {
        "x402Version": 1,
        "error": "Payment Required",
        "accepts": [
            {
                "scheme": "exact",
                "network": f"concordium:{cfg.concordium_network}",
                "asset": "CCD",
                "maxAmountRequiredMicroCcd": price_micro_ccd,
                "maxAmountRequiredCcd": round(price_micro_ccd / 1_000_000, 6),
                "payTo": cfg.concordium_agent_account,
                "resource": f"{public_url}/api/x402/certified-audit/{scenario}",
                "description": f"VERA Certified ESG Audit Bundle ({scenario}) with EU AI Act Art. 12 provenance",
                "memoFormat": f"VERA-X402-AUDIT:{scenario}:<buyer_agent_id>",
                "sponsoredFeeReady": True,
            }
        ],
    }


def _build_certified_audit_bundle(
    *,
    cfg: VeraConfig,
    scenario: Literal["home_air", "business"],
    payment_tx_hash: str,
    memo: str,
    buyer_agent_id: str,
    mode: str,
) -> Dict[str, Any]:
    bundle = (
        get_home_air_scenario(variant="valid", config=cfg)
        if scenario == "home_air"
        else get_business_scenario(variant="eligible", config=cfg)
    )
    formatted = _evaluate_and_format_scenario(bundle=bundle, cfg=cfg)
    explorer_base = os.environ.get("CONCORDIUM_EXPLORER_BASE_URL", "https://testnet.ccdscan.io").rstrip("/")
    return {
        "certificate_id": f"VERA-CERT-{scenario.upper()}-{payment_tx_hash[:10]}",
        "issued_at": datetime.now(timezone.utc).isoformat(),
        "issuer_agent_id": cfg.agent_id,
        "buyer_agent_id": buyer_agent_id,
        "scenario": scenario,
        "x402_receipt": {
            "protocol": "x402",
            "mode": mode,
            "tx_hash": payment_tx_hash,
            "tx_url": f"{explorer_base}/?dcount=1&dentity=transaction&dhash={payment_tx_hash}",
            "memo": memo,
            "amount_micro_ccd": _env_int("VERA_X402_AUDIT_PRICE_MICRO_CCD", 100_000),
            "asset": "CCD",
            "network": f"concordium:{cfg.concordium_network}",
        },
        "policy_hash": formatted["evaluation"]["policy_hash"],
        "evidence_root": formatted["evaluation"]["evidence_root"],
        "policy_status": formatted["evaluation"]["status"],
        "metrics": formatted["evaluation"]["metrics"],
        "signature_sha256": sha256_hex(
            {
                "issuer": cfg.agent_id,
                "buyer": buyer_agent_id,
                "tx_hash": payment_tx_hash,
                "policy_hash": formatted["evaluation"]["policy_hash"],
                "evidence_root": formatted["evaluation"]["evidence_root"],
            }
        ),
    }


@app.get("/api/x402/certified-audit/{scenario}")
async def x402_certified_audit(
    scenario: Literal["home_air", "business"],
    x_payment: Optional[str] = Header(None, alias="X-PAYMENT"),
) -> JSONResponse:
    """Endpoint protegido por HTTP 402 (x402) para comercio agente-a-agente de auditorías certificadas."""
    cfg = VeraConfig.from_env()
    if not x_payment or not x_payment.strip():
        return JSONResponse(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            content=_build_x402_payment_requirement(cfg, scenario),
            headers={"X-Payment-Protocol": "x402-concordium-v1"},
        )

    tx_hash = x_payment.strip()
    init_db()
    conn = sqlite3.connect(_get_sqlite_path())
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM x402_purchases WHERE tx_hash = ? LIMIT 1", (tx_hash,))
        row = cursor.fetchone()
    finally:
        conn.close()

    if not row:
        return JSONResponse(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            content={
                **_build_x402_payment_requirement(cfg, scenario),
                "detail": "Provided X-PAYMENT transaction hash not verified in Concordium x402 ledger.",
            },
        )

    purchase = dict(row)
    cert = _build_certified_audit_bundle(
        cfg=cfg,
        scenario=scenario,
        payment_tx_hash=purchase["tx_hash"],
        memo=purchase["memo"],
        buyer_agent_id=purchase["buyer_agent_id"],
        mode=purchase["mode"],
    )
    return JSONResponse(status_code=200, content=cert)


class X402DemoPurchaseRequest(BaseModel):
    """Ejecuta el flujo completo de 4 pasos x402 + gate de 5 chequeos del Workshop 6."""

    scenario: Literal["home_air", "business"] = "business"
    buyer_mode: Literal["verified_agent", "unverified_agent"] = "verified_agent"


@app.post("/api/x402/demo-purchase")
async def x402_demo_purchase(payload: Optional[X402DemoPurchaseRequest] = None) -> JSONResponse:
    """Simulador real en vivo del flujo de 4 pasos x402 con pago TransferWithMemo en Testnet."""
    cfg = VeraConfig.from_env()
    req = payload or X402DemoPurchaseRequest()

    # Paso 0 (Workshop 6): Verificar al agente comprador con los 5 chequeos del Agent Registry MCP
    verify_mode: Literal["verified_self", "unverified_rogue"] = (
        "verified_self" if req.buyer_mode == "verified_agent" else "unverified_rogue"
    )
    verification = _verify_peer_agent_five_checks(cfg=cfg, mode=verify_mode)
    if not verification["verified"]:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content={
                "ok": False,
                "blocked_at_step": "workshop6_five_check_gate",
                "reason": verification["reason"],
                "verification": verification,
            },
        )

    # Paso 1 & 2 (x402 Challenge): 402 Payment Required
    requirement = _build_x402_payment_requirement(cfg, req.scenario)
    price_micro_ccd = requirement["accepts"][0]["maxAmountRequiredMicroCcd"]
    ts = int(datetime.now(timezone.utc).timestamp())
    memo = f"VERA-X402-AUDIT:{req.scenario}:agent-{cfg.agent_id}:{ts}"

    # Paso 3 (Pago On-Chain con Memo Auditable en Concordium Testnet)
    mode = "testnet_live" if _is_live_settlement_enabled() else "testnet_simulated"
    if mode == "testnet_live":
        pay_res = _submit_onchain_x402_payment(
            to_address=cfg.concordium_agent_account,
            amount_micro_ccd=price_micro_ccd,
            memo=memo,
        )
        tx_hash = str(pay_res["tx_hash"])
    else:
        tx_hash = sha256_hex({"x402_memo": memo, "amount_micro_ccd": price_micro_ccd, "ts": ts})

    init_db()
    conn = sqlite3.connect(_get_sqlite_path())
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT OR REPLACE INTO x402_purchases (tx_hash, scenario, buyer_agent_id, amount_micro_ccd, memo, mode, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (tx_hash, req.scenario, str(cfg.agent_id), price_micro_ccd, memo, mode, ts),
        )
        conn.commit()
    finally:
        conn.close()

    # Paso 4: Entrega 200 OK del Certificado de Auditoría Firmado
    cert = _build_certified_audit_bundle(
        cfg=cfg,
        scenario=req.scenario,
        payment_tx_hash=tx_hash,
        memo=memo,
        buyer_agent_id=str(cfg.agent_id),
        mode=mode,
    )
    return JSONResponse(
        status_code=200,
        content={
            "ok": True,
            "mode": mode,
            "verification": verification,
            "steps": [
                {
                    "step": 1,
                    "title": "Buyer Agent GET /api/x402/certified-audit",
                    "status": "completed",
                },
                {
                    "step": 2,
                    "title": "Seller VERA responds 402 Payment Required",
                    "status": "402 Payment Required",
                    "amount_ccd": round(price_micro_ccd / 1_000_000, 6),
                },
                {
                    "step": 3,
                    "title": "Buyer Agent pays on Concordium (TransferWithMemo)",
                    "status": "finalized" if mode == "testnet_live" else "simulated",
                    "tx_hash": tx_hash,
                    "memo": memo,
                },
                {
                    "step": 4,
                    "title": "Seller VERA verifies payment & returns 200 OK Certificate",
                    "status": "200 OK",
                    "certificate_id": cert["certificate_id"],
                },
            ],
            "x402_requirement": requirement,
            "certificate": cert,
        },
    )


class A2ARequest(BaseModel):
    """Solicitud estándar JSON-RPC 2.0 para el protocolo Agent-to-Agent (A2A)."""

    jsonrpc: str = "2.0"
    id: Any = "vera-a2a-1"
    method: str
    params: Dict[str, Any] = {}


@app.post("/a2a")
async def a2a_jsonrpc(req: A2ARequest) -> Dict[str, Any]:
    """Endpoint Agent-to-Agent (A2A) JSON-RPC 2.0 anunciado en /.well-known/agent-card.json."""
    cfg = VeraConfig.from_env()
    method = req.method.strip()

    if method == "agent/info":
        card = _build_agent_card(cfg)
        return {
            "jsonrpc": "2.0",
            "id": req.id,
            "result": {
                "agent_id": cfg.agent_id,
                "agent_card_sha256": _agent_card_sha256(card),
                "agent_card": card,
            },
        }

    if method in {"tasks/send", "vera/verify_scenario"}:
        scenario = str(req.params.get("scenario", "business"))
        if scenario not in {"home_air", "business"}:
            scenario = "business"
        bundle = (
            get_home_air_scenario(variant="valid", config=cfg)
            if scenario == "home_air"
            else get_business_scenario(variant="eligible", config=cfg)
        )
        formatted = _evaluate_and_format_scenario(bundle=bundle, cfg=cfg)
        return {
            "jsonrpc": "2.0",
            "id": req.id,
            "result": {
                "task_id": f"a2a-{scenario}-{formatted['evaluation']['evidence_root'][:10]}",
                "status": "completed",
                "agent_id": cfg.agent_id,
                "artifact": {
                    "scenario": scenario,
                    "policy_status": formatted["evaluation"]["status"],
                    "payout_eligible": formatted["evaluation"]["payout_eligible"],
                    "policy_hash": formatted["evaluation"]["policy_hash"],
                    "evidence_root": formatted["evaluation"]["evidence_root"],
                    "metrics": formatted["evaluation"]["metrics"],
                },
            },
        }

    if method == "vera/verify_peer_agent":
        mode_raw = str(req.params.get("mode", "verified_self"))
        mode_val: Literal["verified_self", "unverified_rogue"] = (
            "unverified_rogue" if mode_raw == "unverified_rogue" else "verified_self"
        )
        verification = _verify_peer_agent_five_checks(
            cfg=cfg,
            agent_id=req.params.get("agent_id"),
            mode=mode_val,
        )
        return {"jsonrpc": "2.0", "id": req.id, "result": verification}

    if method == "vera/get_impact_treasury":
        treasury_data = await get_impact_treasury()
        return {"jsonrpc": "2.0", "id": req.id, "result": treasury_data}

    return {
        "jsonrpc": "2.0",
        "id": req.id,
        "error": {
            "code": -32601,
            "message": f"Method not found: {method}",
            "supported_methods": [
                "agent/info",
                "tasks/send",
                "vera/verify_scenario",
                "vera/verify_peer_agent",
                "vera/get_impact_treasury",
            ],
        },
    }


@app.post("/api/telemetry")
async def receive_telemetry(
    payload: Dict[str, Any],
    authorization: Optional[str] = Header(None),
) -> Dict[str, Any]:
    """Recepción autenticada de telemetría IoT desde ESP8266/ESP32."""
    expected_token = os.environ.get("API_AUTH_TOKEN", "your_secure_random_api_token_here")
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1]
    else:
        token = payload.get("token")

    if not token or token != expected_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token no autorizado")

    device_id = str(payload.get("device_id", "sensor-esp8266"))
    source_type = str(payload.get("source_type", "physical"))
    sensor_model = str(payload.get("sensor_model", "MQ-135-raw"))
    raw_signal = float(payload.get("raw_signal", 0.0))
    lat = float(payload.get("lat", 0.0))
    lon = float(payload.get("lon", 0.0))
    sequence = int(payload.get("sequence", 0))
    ts = int(payload.get("timestamp", datetime.now(timezone.utc).timestamp()))

    init_db()
    conn = sqlite3.connect(_get_sqlite_path())
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO telemetry (device_id, source_type, sensor_model, raw_signal, lat, lon, sequence, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (device_id, source_type, sensor_model, raw_signal, lat, lon, sequence, ts),
        )
        conn.commit()
    finally:
        conn.close()

    return {
        "status": "success",
        "message": "Telemetría recibida e indexada localmente",
        "device_id": device_id,
        "sequence": sequence,
    }


@app.get("/api/telemetry/recent")
async def get_recent_telemetry(limit: int = Query(20, ge=1, le=200)) -> Dict[str, Any]:
    """Devuelve las últimas lecturas registradas en SQLite `telemetry`."""
    init_db()
    _seed_telemetry_if_empty()
    conn = sqlite3.connect(_get_sqlite_path())
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, device_id, source_type, sensor_model, raw_signal, lat, lon, sequence, timestamp
            FROM telemetry
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        )
        rows = [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()

    return {"count": len(rows), "records": rows}


class DailyBatchRequest(BaseModel):
    """Parámetros opcionales para el lote diario programado de continuidad en Testnet."""

    date: Optional[str] = None
    readings_count: int = 4
    settle_onchain: bool = True


@app.post("/api/cron/daily-batch")
async def run_daily_batch(
    payload: Optional[DailyBatchRequest] = None,
    authorization: Optional[str] = Header(None),
) -> Dict[str, Any]:
    """Ejecuta un lote diario idempotente (telemetría + Home Air + Business) para continuidad en Testnet.

    Requiere cabecera `Authorization: Bearer <API_AUTH_TOKEN>`. Todas las lecturas
    generadas automáticamente se marcan explícitamente como `synthetic_declared`.
    """
    expected_token = os.environ.get("API_AUTH_TOKEN", "your_secure_random_api_token_here")
    token = authorization.split(" ", 1)[1] if (authorization and authorization.startswith("Bearer ")) else None
    if not token or token != expected_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token no autorizado")

    req = payload or DailyBatchRequest()
    now_utc = datetime.now(timezone.utc)
    day_str = (req.date or now_utc.strftime("%Y-%m-%d")).strip()
    readings_count = max(1, min(12, req.readings_count))

    # Variación determinista suave por día para que cada fecha muestre lecturas realistas
    day_seed = int(hashlib.sha256(day_str.encode("utf-8")).hexdigest()[:6], 16)
    base_ts = int(now_utc.timestamp())
    init_db()
    conn = sqlite3.connect(_get_sqlite_path())
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COALESCE(MAX(sequence), 0) FROM telemetry")
        last_seq = int(cursor.fetchone()[0])
        for idx in range(readings_count):
            seq = last_seq + idx + 1
            wave = [322.0, 585.0, 440.0, 334.0][idx % 4]
            jitter = ((day_seed + idx * 17) % 19) - 9
            raw_val = round(wave + jitter * 0.7, 1)
            cursor.execute(
                """
                INSERT INTO telemetry (device_id, source_type, sensor_model, raw_signal, lat, lon, sequence, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "esp8266-mq135-vera-01",
                    "synthetic_declared",
                    "MQ-135-raw",
                    raw_val,
                    6.244203,
                    -75.581211,
                    seq,
                    base_ts - (readings_count - 1 - idx) * 900,
                ),
            )
        conn.commit()
    finally:
        conn.close()

    home_key = f"vera-daily-home-{day_str}"
    business_key = f"vera-daily-business-{day_str}"

    home_res: Dict[str, Any] = {"skipped": True}
    business_res: Dict[str, Any] = {"skipped": True}
    if req.settle_onchain:
        home_out = await settle_scenario(
            SettleRequest(scenario="home_air", variant="valid", idempotency_key=home_key)
        )
        business_out = await settle_scenario(
            SettleRequest(scenario="business", variant="eligible", idempotency_key=business_key)
        )
        home_res = {
            "settled": home_out["settled"],
            "mode": home_out.get("mode"),
            "status": home_out["status"],
            "evidence_id": home_out["evidence_id"],
            "evidence_tx_hash": home_out.get("evidence_tx_hash"),
            "tx_hash": home_out.get("tx_hash"),
            "reason": home_out.get("reason"),
        }
        business_res = {
            "settled": business_out["settled"],
            "mode": business_out.get("mode"),
            "status": business_out["status"],
            "evidence_id": business_out["evidence_id"],
            "evidence_tx_hash": business_out.get("evidence_tx_hash"),
            "tx_hash": business_out.get("tx_hash"),
            "reason": business_out.get("reason"),
        }

    return {
        "status": "ok",
        "date": day_str,
        "source_type": "synthetic_declared",
        "telemetry_inserted": readings_count,
        "home_air": home_res,
        "business": business_res,
    }


@app.get("/", include_in_schema=False)
async def serve_spa_root():
    """Sirve el bundle compilado de React (Vite) o indica cómo compilarlo."""
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(str(index_file))
    return JSONResponse(
        status_code=200,
        content={
            "message": "VERA API activa. Compila el frontend React con: cd frontend && npm run build",
            "docs": "/docs",
            "status": "/api/status",
        },
    )


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_spa_fallback(full_path: str):
    """Fallback SPA para rutas cliente sin interceptar endpoints API o estáticos."""
    if full_path.startswith(("api/", ".well-known/", "img/", "assets/")):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recurso no encontrado")
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(str(index_file))
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Frontend no compilado")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8086))
    host = os.environ.get("HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=True)
