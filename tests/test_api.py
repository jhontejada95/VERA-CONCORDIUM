"""Pruebas de integración de la API FastAPI y servicio del frontend React."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

import main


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
        unauth = self.client.post("/api/cron/daily-batch", json={"date": "2026-12-01"})
        self.assertEqual(unauth.status_code, 401)

        headers = {"Authorization": "Bearer test_secret_token_only"}
        first = self.client.post("/api/cron/daily-batch", json={"date": "2026-12-01"}, headers=headers)
        self.assertEqual(first.status_code, 200)
        d1 = first.json()
        self.assertEqual(d1["status"], "ok")
        self.assertEqual(d1["source_type"], "synthetic_declared")
        self.assertEqual(d1["telemetry_inserted"], 4)
        self.assertTrue(d1["home_air"]["settled"])
        self.assertTrue(d1["business"]["settled"])

        # Segundo llamado el mismo día debe ser bloqueado por anti-replay sin volver a pagar
        second = self.client.post("/api/cron/daily-batch", json={"date": "2026-12-01"}, headers=headers)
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

    def test_root_serves_react_spa_when_built(self) -> None:
        dist_index = main.FRONTEND_DIST_DIR / "index.html"
        res = self.client.get("/")
        self.assertEqual(res.status_code, 200)
        if dist_index.is_file():
            self.assertIn("text/html", res.headers.get("content-type", ""))
            self.assertIn("VERA", res.text)


if __name__ == "__main__":
    unittest.main()
