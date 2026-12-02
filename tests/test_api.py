"""Pruebas de integración de la API FastAPI y servicio del frontend React."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import shutil
import tempfile
import time
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional
from unittest import mock

import httpx
from fastapi.testclient import TestClient

import main

# Fixture Node que imita al puente: lee stdin, espera y devuelve lo configurado por entorno.
_FAKE_BRIDGE_JS = r"""
let input = '';
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  const delay = Number(process.env.VERA_TEST_BRIDGE_DELAY_MS || '0');
  setTimeout(() => {
    if (process.env.VERA_TEST_BRIDGE_STDERR) {
      process.stderr.write(process.env.VERA_TEST_BRIDGE_STDERR);
    }
    process.stdout.write(process.env.VERA_TEST_BRIDGE_STDOUT || '');
    process.exitCode = Number(process.env.VERA_TEST_BRIDGE_EXIT || '0');
  }, delay);
});
"""

_HAS_NODE = shutil.which(os.environ.get("NODE_BIN", "node")) is not None


def _today_utc() -> str:
    return datetime.now(timezone.utc).date().isoformat()


class TestVeraFastApi(unittest.TestCase):
    """Cubre endpoints REST, PolicyEngine vía HTTP, anti-replay SQLite y SPA React."""

    def setUp(self) -> None:
        self._tmp_dir = tempfile.TemporaryDirectory()
        self._prev_db = os.environ.get("SQLITE_DB_PATH")
        self._prev_token = os.environ.get("API_AUTH_TOKEN")
        self.db_path = str(Path(self._tmp_dir.name) / "test_vera.db")
        os.environ["SQLITE_DB_PATH"] = self.db_path
        os.environ["API_AUTH_TOKEN"] = "test_secret_token_only"
        main.init_db(self.db_path)
        self.client = TestClient(main.app)

    def tearDown(self) -> None:
        if self._prev_db is None:
            os.environ.pop("SQLITE_DB_PATH", None)
        else:
            os.environ["SQLITE_DB_PATH"] = self._prev_db

        if self._prev_token is None:
            os.environ.pop("API_AUTH_TOKEN", None)
        else:
            os.environ["API_AUTH_TOKEN"] = self._prev_token

        self._tmp_dir.cleanup()

    def test_status_and_agent_card(self) -> None:
        status_res = self.client.get("/api/status")
        self.assertEqual(status_res.status_code, 200)
        status_json = status_res.json()
        self.assertIn("contracts", status_json)
        self.assertIn("policy_hashes", status_json)
        self.assertIn("home_air", status_json["policy_hashes"])
        self.assertIn("business", status_json["policy_hashes"])
        self.assertEqual(len(status_json["agent_card_hash"]), 64)

        card_res = self.client.get("/.well-known/agent-card.json")
        self.assertEqual(card_res.status_code, 200)
        card_hash = card_res.headers.get("X-Agent-Card-Hash", "")
        self.assertEqual(len(card_hash), 64)
        self.assertEqual(card_hash, status_json["agent_card_hash"])
        card_json = card_res.json()
        self.assertEqual(card_json["type"], "https://eips.ethereum.org/EIPS/eip-8004#registration-v1")

    def test_home_air_four_cases(self) -> None:
        cases = [
            ("", "ELIGIBLE", True, 48),
            ("?expired=true", "BLOCKED", False, 48),
            ("?incomplete=true", "INCOMPLETE", False, None),
            ("?tampered=true", "TAMPERED", False, 48),
        ]
        for query, expected_status, expected_payout, expected_len in cases:
            res = self.client.get(f"/api/scenarios/home-air{query}")
            self.assertEqual(res.status_code, 200, msg=f"Falló {query}")
            body = res.json()
            self.assertEqual(body["scenario"], "home_air")
            self.assertEqual(body["evaluation"]["status"], expected_status)
            self.assertEqual(body["evaluation"]["payout_eligible"], expected_payout)
            if expected_len is not None:
                self.assertEqual(len(body["readings"]), expected_len)

    def test_business_four_cases(self) -> None:
        cases = [
            ("", "ELIGIBLE", True, 4),
            ("?blocked=true", "BLOCKED", False, 4),
            ("?incomplete=true", "INCOMPLETE", False, 3),
            ("?tampered=true", "TAMPERED", False, 4),
        ]
        for query, expected_status, expected_payout, expected_zones in cases:
            res = self.client.get(f"/api/scenarios/business{query}")
            self.assertEqual(res.status_code, 200, msg=f"Falló {query}")
            body = res.json()
            self.assertEqual(body["scenario"], "business")
            self.assertEqual(body["evaluation"]["status"], expected_status)
            self.assertEqual(body["evaluation"]["payout_eligible"], expected_payout)
            self.assertEqual(len(body["zones"]), expected_zones)

    def test_settle_idempotency_and_anti_replay(self) -> None:
        payload = {
            "scenario": "home_air",
            "variant": "valid",
            "idempotency_key": "test-home-air-replay-001",
        }
        first = self.client.post("/api/settle", json=payload)
        self.assertEqual(first.status_code, 200)
        first_json = first.json()
        self.assertTrue(first_json["settled"])
        self.assertEqual(first_json["status"], "ELIGIBLE")
        self.assertEqual(len(first_json["lineage"]), 7)
        self.assertTrue(first_json["tx_hash"])

        second = self.client.post("/api/settle", json=payload)
        self.assertEqual(second.status_code, 200)
        second_json = second.json()
        self.assertFalse(second_json["settled"])
        self.assertEqual(second_json["status"], "BLOCKED")

    def test_telemetry_auth_and_recent(self) -> None:
        sample = {
            "device_id": "esp8266-test-01",
            "source_type": "physical",
            "sensor_model": "MQ-135-raw",
            "raw_signal": 342.5,
            "lat": 4.6144,
            "lon": -74.1106,
            "sequence": 1,
        }
        unauthorized = self.client.post("/api/telemetry", json=sample)
        self.assertEqual(unauthorized.status_code, 401)

        authorized = self.client.post(
            "/api/telemetry",
            json=sample,
            headers={"Authorization": "Bearer test_secret_token_only"},
        )
        self.assertEqual(authorized.status_code, 200)
        self.assertEqual(authorized.json()["status"], "success")

        recent = self.client.get("/api/telemetry/recent?limit=5")
        self.assertEqual(recent.status_code, 200)
        recent_json = recent.json()
        self.assertEqual(recent_json["count"], 1)
        self.assertEqual(recent_json["records"][0]["device_id"], "esp8266-test-01")

    def test_daily_batch_cron_auth_and_idempotency(self) -> None:
        today = _today_utc()
        unauth = self.client.post("/api/cron/daily-batch", json={"date": today})
        self.assertEqual(unauth.status_code, 401)

        headers = {"Authorization": "Bearer test_secret_token_only"}
        first = self.client.post("/api/cron/daily-batch", json={"date": today}, headers=headers)
        self.assertEqual(first.status_code, 200)
        d1 = first.json()
        self.assertEqual(d1["status"], "ok")
        self.assertEqual(d1["source_type"], "synthetic_declared")
        self.assertEqual(d1["telemetry_inserted"], 4)
        self.assertTrue(d1["home_air"]["settled"])
        self.assertTrue(d1["business"]["settled"])

        # Segundo llamado el mismo día debe ser bloqueado por anti-replay sin volver a pagar
        second = self.client.post("/api/cron/daily-batch", json={"date": today}, headers=headers)
        self.assertEqual(second.status_code, 200)
        d2 = second.json()
        self.assertFalse(d2["home_air"]["settled"])
        self.assertFalse(d2["business"]["settled"])

    def test_impact_treasury_and_eu_ai_act_art12(self) -> None:
        # Invalid basis points sum must fail with 422
        bad = self.client.post(
            "/api/settle",
            json={
                "scenario": "home_air",
                "variant": "valid",
                "idempotency_key": "impact-bad-bps-01",
                "impact_split": {"sensors_bps": 5000, "reforestation_bps": 3000, "reserve_bps": 1000},
            },
        )
        self.assertEqual(bad.status_code, 422)

        # Valid custom split (60% sensors / 30% reforestation / 10% reserve)
        ok = self.client.post(
            "/api/settle",
            json={
                "scenario": "home_air",
                "variant": "valid",
                "idempotency_key": "impact-valid-01",
                "impact_split": {"sensors_bps": 6000, "reforestation_bps": 3000, "reserve_bps": 1000},
            },
        )
        self.assertEqual(ok.status_code, 200)
        body = ok.json()
        self.assertTrue(body["settled"])
        self.assertTrue(body.get("art12_log_hash"))
        self.assertTrue(body.get("art12_register_data_tx_hash"))
        self.assertTrue(body.get("impact_tx_hash"))
        self.assertEqual(body["impact_allocation"]["sensors_bps"], 6000)

        # Treasury ledger must reflect the allocation
        treasury = self.client.get("/api/impact-treasury")
        self.assertEqual(treasury.status_code, 200)
        t_json = treasury.json()
        self.assertEqual(t_json["totals"]["allocation_count"], 1)
        self.assertEqual(len(t_json["causes"]), 3)
        self.assertEqual(t_json["causes"][0]["total_micro_ccd"], 600_000)
        self.assertEqual(t_json["causes"][1]["total_micro_ccd"], 300_000)
        self.assertEqual(t_json["causes"][2]["total_micro_ccd"], 100_000)

        # EU AI Act Article 12 compliance bundle
        art12 = self.client.get("/api/compliance/eu-ai-act-art12/impact-valid-01")
        self.assertEqual(art12.status_code, 200)
        a_json = art12.json()
        self.assertTrue(a_json["record_found"])
        self.assertIn("Article 12", a_json["standard"])
        self.assertTrue(a_json["deterministic_vs_ai_boundary"]["deterministic_policy_engine_controls_payout"])
        self.assertFalse(a_json["deterministic_vs_ai_boundary"]["llm_has_payout_authority"])
        self.assertEqual(a_json["onchain_audit_trail"]["art12_log_hash"], body["art12_log_hash"])

    def test_a2a_mcp_five_checks_and_x402_commerce(self) -> None:
        # 1. Workshop 6: 5-check verification (Verified vs Rogue)
        ok_verify = self.client.post("/api/mcp/verify-agent", json={"mode": "verified_self"})
        self.assertEqual(ok_verify.status_code, 200)
        v1 = ok_verify.json()
        self.assertTrue(v1["verified"])
        self.assertEqual(v1["passed_count"], 5)
        self.assertEqual(v1["total_checks"], 5)

        rogue_verify = self.client.post("/api/mcp/verify-agent", json={"mode": "unverified_rogue"})
        self.assertEqual(rogue_verify.status_code, 200)
        v2 = rogue_verify.json()
        self.assertFalse(v2["verified"])
        self.assertEqual(v2["decision"], "REJECTED")

        # 2. Workshop 3: x402 endpoint without X-PAYMENT returns HTTP 402
        challenge = self.client.get("/api/x402/certified-audit/business")
        self.assertEqual(challenge.status_code, 402)
        c_json = challenge.json()
        self.assertEqual(c_json["x402Version"], 1)
        self.assertEqual(c_json["accepts"][0]["asset"], "CCD")

        # 3. x402 demo-purchase blocks unverified rogue agent with 403
        blocked = self.client.post(
            "/api/x402/demo-purchase",
            json={"scenario": "business", "buyer_mode": "unverified_agent"},
        )
        self.assertEqual(blocked.status_code, 403)
        self.assertEqual(blocked.json()["blocked_at_step"], "workshop6_five_check_gate")

        # 4. x402 demo-purchase succeeds for verified agent & unlocks GET with X-PAYMENT
        paid = self.client.post(
            "/api/x402/demo-purchase",
            json={"scenario": "business", "buyer_mode": "verified_agent"},
        )
        self.assertEqual(paid.status_code, 200)
        p_json = paid.json()
        self.assertTrue(p_json["ok"])
        self.assertEqual(len(p_json["steps"]), 4)
        tx_hash = p_json["certificate"]["x402_receipt"]["tx_hash"]

        unlocked = self.client.get(
            "/api/x402/certified-audit/business",
            headers={"X-PAYMENT": tx_hash},
        )
        self.assertEqual(unlocked.status_code, 200)
        self.assertEqual(unlocked.json()["x402_receipt"]["tx_hash"], tx_hash)

        # 5. A2A JSON-RPC 2.0 endpoint
        a2a_info = self.client.post("/a2a", json={"jsonrpc": "2.0", "id": "1", "method": "agent/info"})
        self.assertEqual(a2a_info.status_code, 200)
        self.assertIn("agent_card", a2a_info.json()["result"])

        a2a_task = self.client.post(
            "/a2a",
            json={"jsonrpc": "2.0", "id": "2", "method": "tasks/send", "params": {"scenario": "business"}},
        )
        self.assertEqual(a2a_task.status_code, 200)
        self.assertEqual(a2a_task.json()["result"]["status"], "completed")

    # ------------------------------------------------------------------
    # Endurecimiento de seguridad (C1, C2, §5 de SECURITY-AUDIT-REPORT.md)
    # ------------------------------------------------------------------

    def _live_bridge_env(
        self,
        *,
        stdout: Dict[str, Any] | str,
        delay_ms: int = 0,
        exit_code: int = 0,
        stderr: str = "",
        extra_env: Optional[Dict[str, str]] = None,
    ) -> Any:
        """Activa el modo live con un puente falso (sin red ni claves reales)."""
        fixture = Path(self._tmp_dir.name) / "fake_bridge.js"
        fixture.write_text(_FAKE_BRIDGE_JS, encoding="utf-8")
        env = {
            "CONCORDIUM_LIVE_SETTLEMENT": "true",
            # Valor ficticio solo para que `_has_agent_credentials` sea True; el fixture lo ignora.
            "CONCORDIUM_AGENT_PRIVATE_KEY": "00" * 32,
            "VERA_TEST_BRIDGE_STDOUT": stdout if isinstance(stdout, str) else json.dumps(stdout),
            "VERA_TEST_BRIDGE_DELAY_MS": str(delay_ms),
            "VERA_TEST_BRIDGE_EXIT": str(exit_code),
            "VERA_TEST_BRIDGE_STDERR": stderr,
            "CONCORDIUM_BRIDGE_TIMEOUT_SECONDS": "30",
        }
        env.update(extra_env or {})
        stack = mock.patch.dict(os.environ, env)
        settle_patch = mock.patch.object(main, "BRIDGE_SETTLE_CLI", fixture)
        x402_patch = mock.patch.object(main, "BRIDGE_X402_PAY_CLI", fixture)
        return stack, settle_patch, x402_patch

    def _enter(self, patches: Any) -> None:
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)

    @staticmethod
    def _ok_settle_output(**overrides: Any) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "ok": True,
            "mode": "testnet_live",
            "evidence_tx_hash": "e" * 64,
            "tx_hash": "a" * 64,
            "art12_status": "success",
            "art12_register_data_tx_hash": "b" * 64,
            "impact_status": "success",
            "impact_tx_hash": "c" * 64,
        }
        out.update(overrides)
        return out

    @staticmethod
    async def _concurrent(first: Dict[str, Any], second_delay: float, second: Dict[str, Any]) -> Any:
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:

            async def call(spec: Dict[str, Any]) -> Any:
                started = time.perf_counter()
                res = await client.request(spec["method"], spec["url"], json=spec.get("json"))
                return res, time.perf_counter() - started

            async def delayed() -> Any:
                await asyncio.sleep(second_delay)
                return await call(second)

            return await asyncio.gather(call(first), delayed())

    @unittest.skipUnless(_HAS_NODE, "requiere node")
    def test_bridge_call_does_not_block_event_loop(self) -> None:
        self._enter(self._live_bridge_env(stdout=self._ok_settle_output(), delay_ms=1200))
        cases = [
            {
                "method": "POST",
                "url": "/api/settle",
                "json": {"scenario": "home_air", "variant": "valid", "idempotency_key": "nonblock-live-01"},
            },
            {"method": "POST", "url": "/api/x402/demo-purchase", "json": {"scenario": "business"}},
        ]
        for slow in cases:
            (slow_res, slow_elapsed), (status_res, status_elapsed) = asyncio.run(
                self._concurrent(slow, 0.2, {"method": "GET", "url": "/api/status"})
            )
            self.assertEqual(slow_res.status_code, 200, msg=slow_res.text)
            self.assertGreaterEqual(slow_elapsed, 1.0)
            self.assertEqual(status_res.status_code, 200)
            # Con subprocess.run en el loop, /api/status esperaría ~1 s.
            self.assertLess(status_elapsed, 0.5, msg=f"{slow['url']} bloqueó el event loop")

    @unittest.skipUnless(_HAS_NODE, "requiere node")
    def test_bridge_semaphore_returns_429_when_busy(self) -> None:
        self._enter(self._live_bridge_env(stdout=self._ok_settle_output(), delay_ms=1000))
        first = {
            "method": "POST",
            "url": "/api/settle",
            "json": {"scenario": "home_air", "variant": "valid", "idempotency_key": "sem-live-01"},
        }
        second = {
            "method": "POST",
            "url": "/api/settle",
            "json": {"scenario": "home_air", "variant": "valid", "idempotency_key": "sem-live-02"},
        }
        (r1, _), (r2, _) = asyncio.run(self._concurrent(first, 0.2, second))
        self.assertEqual(r1.status_code, 200, msg=r1.text)
        self.assertEqual(r2.status_code, 429, msg=r2.text)
        self.assertIn("Retry-After", r2.headers)

        # x402 comparte el mismo semáforo.
        x402 = {"method": "POST", "url": "/api/x402/demo-purchase", "json": {"scenario": "business"}}
        third = dict(first, json={**first["json"], "idempotency_key": "sem-live-03"})
        (r3, _), (r4, _) = asyncio.run(self._concurrent(third, 0.2, x402))
        self.assertEqual(r3.status_code, 200, msg=r3.text)
        self.assertEqual(r4.status_code, 429, msg=r4.text)

    def test_idempotency_key_hex_alias_normalized(self) -> None:
        lower = self.client.post(
            "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": "a" * 64}
        )
        self.assertEqual(lower.status_code, 200)
        self.assertTrue(lower.json()["settled"])
        self.assertEqual(lower.json()["evidence_id"], "a" * 64)

        # `0X…` (mayúscula) no es alias: el puente solo quita `0x` y lo trata como texto.
        for alias in ("A" * 64, "0x" + "a" * 64, "0x" + "A" * 64, "aA" * 32):
            res = self.client.post(
                "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": alias}
            )
            self.assertEqual(res.status_code, 200, msg=alias)
            body = res.json()
            self.assertFalse(body["settled"], msg=alias)
            self.assertEqual(body["status"], "BLOCKED", msg=alias)
            self.assertEqual(body["evidence_id"], "a" * 64)

        # Una clave de texto y su sha256 en hex son el mismo id on-chain.
        text_key = "alias-text-key-01"
        self.assertTrue(
            self.client.post(
                "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": text_key}
            ).json()["settled"]
        )
        hashed = self.client.post(
            "/api/settle",
            json={
                "scenario": "home_air",
                "variant": "valid",
                "idempotency_key": hashlib.sha256(text_key.encode()).hexdigest(),
            },
        ).json()
        self.assertFalse(hashed["settled"])
        self.assertEqual(hashed["status"], "BLOCKED")

    def test_idempotency_key_format_and_variant_whitelist(self) -> None:
        for bad_key in ("con espacio", "x" * 129, "clave/ruta", "ñandú", "a#b"):
            res = self.client.post(
                "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": bad_key}
            )
            self.assertEqual(res.status_code, 422, msg=bad_key)

        # Formato que genera el frontend (useVera.ts): `${scenario}-${variant}-${root12}-${base36}`.
        scenario = self.client.get("/api/scenarios/business?variant=eligible").json()
        frontend_key = f"{scenario['idempotency_key']}-{int(time.time() * 1000):x}"
        ok = self.client.post(
            "/api/settle", json={"scenario": "business", "variant": "eligible", "idempotency_key": frontend_key}
        )
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.json()["settled"])

        for scenario_name, bad_variant in (("home_air", "eligible"), ("business", "valid"), ("business", "x")):
            res = self.client.post(
                "/api/settle",
                json={"scenario": scenario_name, "variant": bad_variant, "idempotency_key": "variant-test-01"},
            )
            self.assertEqual(res.status_code, 422, msg=f"{scenario_name}/{bad_variant}")

    def test_reserved_cron_prefix_rejected_on_public_settle(self) -> None:
        today = _today_utc()
        reserved = [
            f"vera-daily-home-{today}",
            f"VERA-DAILY-business-{today}",
            hashlib.sha256(f"vera-daily-home-{today}".encode()).hexdigest().upper(),
        ]
        for key in reserved:
            res = self.client.post(
                "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": key}
            )
            self.assertEqual(res.status_code, 422, msg=key)

        # El cron sigue pudiendo usar el prefijo internamente.
        cron = self.client.post(
            "/api/cron/daily-batch",
            json={"date": today},
            headers={"Authorization": "Bearer test_secret_token_only"},
        )
        self.assertEqual(cron.status_code, 200)
        self.assertTrue(cron.json()["home_air"]["settled"])
        self.assertEqual(cron.json()["home_air"]["evidence_id"], f"vera-daily-home-{today}")

    def test_cron_rejects_invalid_dates(self) -> None:
        headers = {"Authorization": "Bearer test_secret_token_only"}
        today = datetime.now(timezone.utc).date()
        invalid = [
            "2026/12/01",
            "2026-13-01",
            "2026-02-30",
            "26-12-01",
            "2026-12-01T00:00:00",
            "../../etc",
            (today + timedelta(days=3)).isoformat(),
            (today - timedelta(days=30)).isoformat(),
        ]
        for value in invalid:
            res = self.client.post(
                "/api/cron/daily-batch", json={"date": value, "settle_onchain": False}, headers=headers
            )
            self.assertEqual(res.status_code, 422, msg=value)

        for value in ((today + timedelta(days=1)).isoformat(), (today - timedelta(days=7)).isoformat()):
            res = self.client.post(
                "/api/cron/daily-batch", json={"date": value, "settle_onchain": False}, headers=headers
            )
            self.assertEqual(res.status_code, 200, msg=value)

        # Sin fecha usa la de hoy.
        res = self.client.post("/api/cron/daily-batch", json={"settle_onchain": False}, headers=headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["date"], today.isoformat())

    @unittest.skipUnless(_HAS_NODE, "requiere node")
    def test_bridge_502_hides_stderr_and_bridge_error(self) -> None:
        secret_stderr = "Error: ENOENT /home/operador/keys/agent.export\n    at Object.<anonymous> (settleCli.js:1:1)"
        self._enter(
            self._live_bridge_env(
                stdout={"ok": False, "error": "detalle-interno-del-puente /home/operador/keys"},
                stderr=secret_stderr,
                exit_code=1,
            )
        )
        with self.assertLogs("vera.api", level="ERROR") as logs:
            res = self.client.post(
                "/api/settle",
                json={"scenario": "home_air", "variant": "valid", "idempotency_key": "bridge-502-01"},
            )
        self.assertEqual(res.status_code, 502)
        self.assertNotIn("/home/operador", res.text)
        self.assertNotIn("detalle-interno", res.text)
        self.assertNotIn("at Object", res.text)
        detail = res.json()["detail"]
        error_id = detail["error_id"]
        self.assertEqual(len(error_id), 36)
        # El detalle sí queda en el log del servidor, correlacionado por error_id.
        self.assertTrue(any(error_id in line and "detalle-interno" in line for line in logs.output))
        # No se persistió SETTLED: la misma clave no queda bloqueada.
        self.assertFalse(main._is_evidence_settled_in_db("bridge-502-01"))

        with self.assertLogs("vera.api", level="ERROR"):
            x402 = self.client.post("/api/x402/demo-purchase", json={"scenario": "business"})
        self.assertEqual(x402.status_code, 502)
        self.assertNotIn("/home/operador", x402.text)
        self.assertIn("error_id", x402.json()["detail"])

    @unittest.skipUnless(_HAS_NODE, "requiere node")
    def test_live_optional_step_failures_are_not_counted_as_allocations(self) -> None:
        self._enter(
            self._live_bridge_env(
                stdout=self._ok_settle_output(
                    impact_status="failed",
                    impact_tx_hash=None,
                    impact_error="allocate_impact rechazada on-chain (RejectedReceive)",
                ),
                extra_env={"CONCORDIUM_IMPACT_TREASURY_INDEX": "1005"},
            )
        )
        res = self.client.post(
            "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": "impact-fail-01"}
        )
        self.assertEqual(res.status_code, 200, msg=res.text)
        body = res.json()
        self.assertTrue(body["settled"])
        self.assertEqual(body["tx_hash"], "a" * 64)
        self.assertEqual(body["impact_status"], "failed")
        self.assertIsNone(body["impact_tx_hash"])
        # La fila se conserva para el dossier Art. 12, pero sin hash de reparto confirmado.
        self.assertIsNotNone(body["impact_allocation"])
        self.assertIsNone(body["impact_allocation"]["impact_tx_hash"])
        dossier = self.client.get("/api/compliance/eu-ai-act-art12/impact-fail-01").json()
        self.assertTrue(dossier["record_found"])
        self.assertEqual(body["art12_status"], "success")
        self.assertNotIn("RejectedReceive", res.text)
        self.assertEqual(self.client.get("/api/impact-treasury").json()["totals"]["allocation_count"], 0)

        # Art. 12 fallido: no se guarda su hash aunque el impacto sí se persista.
        os.environ["VERA_TEST_BRIDGE_STDOUT"] = json.dumps(
            self._ok_settle_output(art12_status="failed", art12_register_data_tx_hash=None)
        )
        res2 = self.client.post(
            "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": "art12-fail-01"}
        ).json()
        self.assertEqual(res2["art12_status"], "failed")
        self.assertIsNone(res2["art12_register_data_tx_hash"])
        self.assertIsNotNone(res2["impact_allocation"])
        art12 = self.client.get("/api/compliance/eu-ai-act-art12/art12-fail-01").json()
        self.assertIsNone(art12["onchain_audit_trail"]["art12_register_data_tx_hash"])

        # Puente antiguo sin campos de estado → se tratan como `skipped`: sin hashes confirmados.
        os.environ["VERA_TEST_BRIDGE_STDOUT"] = json.dumps(
            {"ok": True, "mode": "testnet_live", "tx_hash": "d" * 64, "impact_tx_hash": "c" * 64}
        )
        res3 = self.client.post(
            "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": "legacy-01"}
        ).json()
        self.assertTrue(res3["settled"])
        self.assertEqual(res3["impact_status"], "skipped")
        self.assertEqual(res3["art12_status"], "skipped")
        self.assertIsNone(res3["impact_allocation"]["impact_tx_hash"])
        self.assertIsNone(res3["impact_allocation"]["art12_register_data_tx_hash"])

        # Sin tesoro configurado (índice 0) no cuenta como reparto aunque el puente diga success.
        os.environ["CONCORDIUM_IMPACT_TREASURY_INDEX"] = "0"
        os.environ["VERA_TEST_BRIDGE_STDOUT"] = json.dumps(self._ok_settle_output())
        res4 = self.client.post(
            "/api/settle", json={"scenario": "home_air", "variant": "valid", "idempotency_key": "no-treasury-01"}
        ).json()
        self.assertIsNone(res4["impact_allocation"]["impact_tx_hash"])
        self.assertEqual(self.client.get("/api/impact-treasury").json()["totals"]["allocation_count"], 1)

    def test_telemetry_gps_decimals_and_validation(self) -> None:
        headers = {"Authorization": "Bearer test_secret_token_only"}
        sample = {
            "device_id": "esp8266-gps-01",
            "raw_signal": 333.3,
            "lat": 6.2442031,
            "lon": -75.5812119,
            "sequence": 7,
        }
        res = self.client.post("/api/telemetry", json=sample, headers=headers)
        self.assertEqual(res.status_code, 200)
        record = self.client.get("/api/telemetry/recent?limit=1").json()["records"][0]
        self.assertEqual(record["lat"], 6.2442)
        self.assertEqual(record["lon"], -75.5812)

        with mock.patch.dict(os.environ, {"VERA_TELEMETRY_PUBLIC_DECIMALS": "2"}):
            record = self.client.get("/api/telemetry/recent?limit=1").json()["records"][0]
        self.assertEqual(record["lat"], 6.24)
        self.assertEqual(record["lon"], -75.58)

        # El campo JSON `token` sigue aceptándose.
        body_token = self.client.post(
            "/api/telemetry", json={**sample, "token": "test_secret_token_only", "sequence": 8}
        )
        self.assertEqual(body_token.status_code, 200)
        self.assertEqual(
            self.client.post("/api/telemetry", json={**sample, "token": "otro"}).status_code, 401
        )

        invalid_payloads = [
            {**sample, "device_id": "x" * 65},
            {**sample, "lat": 91.0},
            {**sample, "lon": -181.0},
            {**sample, "sequence": -1},
            {**sample, "raw_signal": "no-numerico"},
        ]
        for payload in invalid_payloads:
            self.assertEqual(
                self.client.post("/api/telemetry", json=payload, headers=headers).status_code, 422, msg=payload
            )
        nan_body = json.dumps({**sample, "raw_signal": float("nan")})
        res_nan = self.client.post(
            "/api/telemetry", content=nan_body, headers={**headers, "Content-Type": "application/json"}
        )
        self.assertEqual(res_nan.status_code, 422)
        # Un anónimo recibe 401 antes que errores de esquema.
        self.assertEqual(
            self.client.post("/api/telemetry", json={"device_id": "x" * 500}).status_code, 401
        )

    def test_x402_payment_header_format_and_cors_credentials(self) -> None:
        bad = self.client.get("/api/x402/certified-audit/business", headers={"X-PAYMENT": "' OR 1=1 --"})
        self.assertEqual(bad.status_code, 400)

        paid = self.client.post("/api/x402/demo-purchase", json={"scenario": "business"})
        self.assertEqual(paid.status_code, 200)
        tx_hash = paid.json()["certificate"]["x402_receipt"]["tx_hash"]
        unlocked = self.client.get(
            "/api/x402/certified-audit/business", headers={"X-PAYMENT": "0x" + tx_hash.upper()}
        )
        self.assertEqual(unlocked.status_code, 200)

        origin = main._get_cors_origins()[0]
        card = self.client.get("/.well-known/agent-card.json", headers={"Origin": origin})
        self.assertNotEqual(card.headers.get("access-control-allow-credentials"), "true")
        preflight = self.client.options(
            "/api/settle",
            headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
        )
        self.assertNotEqual(preflight.headers.get("access-control-allow-credentials"), "true")

    def test_api_docs_toggle(self) -> None:
        with mock.patch.dict(os.environ, {"APP_ENV": "production", "VERA_ENABLE_API_DOCS": "false"}):
            self.assertFalse(main._api_docs_enabled())
        with mock.patch.dict(os.environ, {"APP_ENV": "development", "VERA_ENABLE_API_DOCS": "false"}):
            self.assertTrue(main._api_docs_enabled())
        env = {k: v for k, v in os.environ.items() if k not in {"APP_ENV", "VERA_ENABLE_API_DOCS"}}
        with mock.patch.dict(os.environ, env, clear=True):
            # Por defecto se mantiene el comportamiento actual (la landing enlaza /docs).
            self.assertTrue(main._api_docs_enabled())

    def test_token_comparison_constant_time_helper(self) -> None:
        self.assertTrue(main._token_matches("abc", "abc"))
        self.assertFalse(main._token_matches("abc", "abd"))
        self.assertFalse(main._token_matches("", "abc"))
        self.assertFalse(main._token_matches(None, "abc"))
        self.assertTrue(main._token_matches("ñ", "ñ"))

    def test_n1_fail_closed_api_and_cron_tokens(self) -> None:
        sample = {
            "device_id": "esp8266-n1-01",
            "raw_signal": 310.0,
            "lat": 6.2442,
            "lon": -75.5812,
            "sequence": 1,
        }
        # 1. Sin API_AUTH_TOKEN ni CRON_AUTH_TOKEN → 503 fail-closed
        env_without_tokens = {
            k: v for k, v in os.environ.items() if k not in {"API_AUTH_TOKEN", "CRON_AUTH_TOKEN"}
        }
        with mock.patch.dict(os.environ, env_without_tokens, clear=True):
            res_tel = self.client.post(
                "/api/telemetry",
                json=sample,
                headers={"Authorization": f"Bearer {main._API_AUTH_TOKEN_PLACEHOLDER}"},
            )
            res_cron = self.client.post(
                "/api/cron/daily-batch",
                json={"settle_onchain": False},
                headers={"Authorization": f"Bearer {main._API_AUTH_TOKEN_PLACEHOLDER}"},
            )
        self.assertEqual(res_tel.status_code, 503)
        self.assertEqual(res_cron.status_code, 503)

        # 2. API_AUTH_TOKEN igual al placeholder público → 503 fail-closed
        with mock.patch.dict(
            os.environ,
            {"API_AUTH_TOKEN": main._API_AUTH_TOKEN_PLACEHOLDER, "CRON_AUTH_TOKEN": ""},
        ):
            res_tel_ph = self.client.post(
                "/api/telemetry",
                json=sample,
                headers={"Authorization": f"Bearer {main._API_AUTH_TOKEN_PLACEHOLDER}"},
            )
            res_cron_ph = self.client.post(
                "/api/cron/daily-batch",
                json={"settle_onchain": False},
                headers={"Authorization": f"Bearer {main._API_AUTH_TOKEN_PLACEHOLDER}"},
            )
        self.assertEqual(res_tel_ph.status_code, 503)
        self.assertEqual(res_cron_ph.status_code, 503)

        # 3. API_AUTH_TOKEN válido → 200 con token correcto, 401 con token incorrecto
        with mock.patch.dict(
            os.environ,
            {"API_AUTH_TOKEN": "valid_api_token_1234567890", "CRON_AUTH_TOKEN": ""},
        ):
            self.assertEqual(
                self.client.post(
                    "/api/telemetry",
                    json=sample,
                    headers={"Authorization": "Bearer wrong_token"},
                ).status_code,
                401,
            )
            self.assertEqual(
                self.client.post(
                    "/api/telemetry",
                    json=sample,
                    headers={"Authorization": "Bearer valid_api_token_1234567890"},
                ).status_code,
                200,
            )
            self.assertEqual(
                self.client.post(
                    "/api/cron/daily-batch",
                    json={"settle_onchain": False},
                    headers={"Authorization": "Bearer wrong_token"},
                ).status_code,
                401,
            )
            self.assertEqual(
                self.client.post(
                    "/api/cron/daily-batch",
                    json={"settle_onchain": False},
                    headers={"Authorization": "Bearer valid_api_token_1234567890"},
                ).status_code,
                200,
            )

        # 4. TODO-3: VERA_CRON_ID_SECRET genera IDs HMAC no predecibles en /api/cron/daily-batch
        with mock.patch.dict(
            os.environ,
            {
                "API_AUTH_TOKEN": "valid_api_token_1234567890",
                "VERA_CRON_ID_SECRET": "test_hmac_secret_xyz",
            },
        ):
            cron_res = self.client.post(
                "/api/cron/daily-batch",
                json={"date": "2026-12-02", "settle_onchain": True},
                headers={"Authorization": "Bearer valid_api_token_1234567890"},
            )
            self.assertEqual(cron_res.status_code, 200)
            c_body = cron_res.json()
            home_id = c_body["home_air"]["evidence_id"]
            self.assertTrue(home_id.startswith("vera-daily-home-2026-12-02-"))
            self.assertEqual(len(home_id), len("vera-daily-home-2026-12-02-") + 16)
            # Prefijo reservado sigue bloqueado en /api/settle público
            self.assertEqual(
                self.client.post(
                    "/api/settle",
                    json={"scenario": "home_air", "variant": "valid", "idempotency_key": home_id},
                ).status_code,
                422,
            )

        # 5. TODO-5: VERA_LIVE_REQUIRE_OPERATOR_TOKEN protege /api/settle y /api/x402/demo-purchase en modo live
        with mock.patch.dict(
            os.environ,
            {
                "CONCORDIUM_LIVE_SETTLEMENT": "true",
                "CONCORDIUM_AGENT_PRIVATE_KEY": "a" * 64,
                "VERA_LIVE_REQUIRE_OPERATOR_TOKEN": "true",
                "API_AUTH_TOKEN": "valid_op_token_1234567890",
            },
        ):
            self.assertTrue(self.client.get("/api/status").json()["live_requires_operator_token"])
            # Sin cabecera Authorization → 401
            self.assertEqual(
                self.client.post(
                    "/api/settle",
                    json={"scenario": "home_air", "variant": "valid", "idempotency_key": "op-live-01"},
                ).status_code,
                401,
            )
            self.assertEqual(
                self.client.post(
                    "/api/x402/demo-purchase",
                    json={"scenario": "business", "buyer_mode": "verified_agent"},
                ).status_code,
                401,
            )
            # Con token de operador válido → pasa el gate de auth (falla o avanza según payload, nunca 401)
            res_x402_rogue = self.client.post(
                "/api/x402/demo-purchase",
                json={"scenario": "business", "buyer_mode": "unverified_agent"},
                headers={"Authorization": "Bearer valid_op_token_1234567890"},
            )
            self.assertEqual(res_x402_rogue.status_code, 403)

    def test_todo7_mcp_rejects_unknown_agent_and_x402_binds_scenario_and_hmac(self) -> None:
        # 1. MCP verify-agent ya no aprueba un agent_id arbitrario en autoverificación local
        unknown = self.client.post("/api/mcp/verify-agent", json={"agent_id": "99999", "mode": "verified_self"})
        self.assertEqual(unknown.status_code, 200)
        self.assertFalse(unknown.json()["verified"])
        self.assertEqual(unknown.json()["decision"], "REJECTED")

        # 2. Pago x402 para `business` NO desbloquea `home_air` (402) y firma con HMAC-SHA256 si hay secreto
        with mock.patch.dict(os.environ, {"VERA_X402_SIGNING_SECRET": "test_x402_hmac_key_01"}):
            paid = self.client.post(
                "/api/x402/demo-purchase",
                json={"scenario": "business", "buyer_mode": "verified_agent"},
            )
            self.assertEqual(paid.status_code, 200)
            cert = paid.json()["certificate"]
            self.assertEqual(cert["signature_algorithm"], "HMAC-SHA256")
            tx_hash = cert["x402_receipt"]["tx_hash"]

            wrong_scenario = self.client.get(
                "/api/x402/certified-audit/home_air",
                headers={"X-PAYMENT": tx_hash},
            )
            self.assertEqual(wrong_scenario.status_code, 402)

            right_scenario = self.client.get(
                "/api/x402/certified-audit/business",
                headers={"X-PAYMENT": tx_hash},
            )
            self.assertEqual(right_scenario.status_code, 200)
            self.assertEqual(right_scenario.json()["signature_algorithm"], "HMAC-SHA256")

    def test_root_serves_react_spa_when_built(self) -> None:
        dist_index = main.FRONTEND_DIST_DIR / "index.html"
        res = self.client.get("/")
        self.assertEqual(res.status_code, 200)
        if dist_index.is_file():
            self.assertIn("text/html", res.headers.get("content-type", ""))
            self.assertIn("VERA", res.text)


if __name__ == "__main__":
    unittest.main()
