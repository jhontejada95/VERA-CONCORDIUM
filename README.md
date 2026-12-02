# VERA — Verified Environmental Responsibility Agent

**Concordium Trusted Agents Hackathon (Encode Club)**

VERA is an accountable environmental AI agent built natively on **Concordium Layer 1**. It transforms physical IoT telemetry (`ESP8266 + MQ-135 + GPS`) and declared enterprise operational datasets into **cryptographically traceable 7-level attestations**, **deterministic audit verdicts**, and **idempotent CCD incentive settlements** on Concordium Testnet.

> **Core Thesis:** AI explains, diagnoses, and recommends. Deterministic rules (`PolicyEngine`) and Rust/Wasm smart contracts (`evidence_registry` + `reward_pool` + `impact_treasury`) keep full control of the funds — while every audit record is anchored via Concordium's native `RegisterData` (EU AI Act Art. 12) and peer agents transact over `A2A`, `Agent Registry MCP` (5-check gate), and `x402` (`TransferWithMemo`).

---

## Live Production & On-Chain Proof

| Resource | Live Link / Identifier |
|---|---|
| **Live Web App (Vercel)** | https://vera-concordium.vercel.app/ (`/`, `/home`, `/business`) |
| **Backend API (Render Docker)** | https://vera-concordium.onrender.com |
| **Public CIS-8004 Agent Card** | https://vera-concordium.onrender.com/.well-known/agent-card.json |
| **A2A JSON-RPC 2.0 Endpoint** | `POST https://vera-concordium.onrender.com/a2a` |
| **x402 Certified Audit Endpoint** | `GET https://vera-concordium.onrender.com/api/x402/certified-audit/business` (`HTTP 402`) |
| **Concordium Agent Registry** | **`Agent #1598`** (`active`, `native`, Verified by Concordium) · `ccd:4221332d34e1694168c2a0c0b3fd0f27/cis-2:JyP9V4HY61QTTw3BwMsqf` |
| **`evidence_registry` Contract** | **`<13192, 0>`** · [View on CCDScan](https://testnet.ccdscan.io/?dcount=1&dentity=contract&dcontractAddressIndex=13192&dcontractAddressSubIndex=0) |
| **`reward_pool` v2 (VERA Home — 50 CCD, Cold Admin)** | **`<13205, 0>`** · [View on CCDScan](https://testnet.ccdscan.io/?dcount=1&dentity=contract&dcontractAddressIndex=13205&dcontractAddressSubIndex=0) |
| **`reward_pool` v2 (VERA Business — 50 CCD, Cold Admin)** | **`<13206, 0>`** · [View on CCDScan](https://testnet.ccdscan.io/?dcount=1&dentity=contract&dcontractAddressIndex=13206&dcontractAddressSubIndex=0) |
| **`impact_treasury` v2 (Bounded Spends + Withdraw/Upgrade)** | **`<13204, 0>`** · [View on CCDScan](https://testnet.ccdscan.io/?dcount=1&dentity=contract&dcontractAddressIndex=13204&dcontractAddressSubIndex=0) |
| **Live EU AI Act Art. 12 `RegisterData` Tx** | [`c6ae39af...b55d88`](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=c6ae39af4e6627fb0732a878413badf3a736056948abc55b7dbc570bdab55d88) |
| **Live `impact_treasury` Allocation Tx** | [`a2b0c55f...47ec`](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=a2b0c55f1e63b8766f72abf23de57847ee6885b67a79c6e1e42d9ca6846547ec) |
| **Live `x402` `TransferWithMemo` Tx (0.1 CCD)** | [`c3ccf5ce...a531e4`](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=c3ccf5ced9c06894d37f07aaf3c21c4fd11efd6969eadc810c569715a5a531e4) |
| **Demo Video (v2 · 1080p)** | [Watch on YouTube](https://youtu.be/x1gKsOQ_LAk) |
| **Presentation Deck** | [VERA Pitch Deck (PDF)](https://vera-concordium.vercel.app/VERA-Pitch-Deck.pdf) · `/deck` |

---

## Concordium Trusted Agents Stack (All 6 Workshops Integrated)

- **Workshop 1 & 2 — Verified Identity & CIS-8004 Agent Registry:** Live as **`Agent #1598`** (*Verified by Concordium* badge) with privacy-preserving ZK identity in daily operation and lawful accountability via Concordium Privacy Guardians.
- **Workshop 3 — Agent Commerce (`x402` + `TransferWithMemo` Auditable Log):** `GET /api/x402/certified-audit/{scenario}` returns `HTTP 402 Payment Required` (0.1 CCD); verified peer agents pay via Concordium `TransferWithMemo` (`VERA-X402-AUDIT:...`) to unlock signed ESG audit certificates.
- **Workshop 4 — Inside the Rails & the Law (Bounded Spends + EU AI Act Art. 12):**
  - Every settlement anchors the canonical 32-byte SHA-256 EU AI Act Article 12 log hash via Concordium's native **`RegisterData`** transaction, downloadable as a structured compliance bundle (`GET /api/compliance/eu-ai-act-art12/{evidence_id}`).
  - **`impact_treasury` (`<13197, 0>`)** enforces on-chain **Bounded Spends** (max single tx cap, total budget cap, expiry timestamp, whitelisted-only causes), designed to plug directly into Concordium's 2027 Protocol-Level Locks.
- **Workshop 5 — Blockchain Without Crypto (Zero-Wallet UX):** Households and SMEs never install a browser wallet or hold gas. Each user configures an **Autonomous Personal Agent Impact Vault** that custodies earned CCD on-chain per whitelisted cause (*Community Air Sensors for Schools*, *Verified Local Reforestation*, and *Personal Agent Reserve*) under Bounded Spends guardrails, with admin-controlled disbursement (`withdraw`) and upgradeability (`upgrade`).
- **Workshop 6 — Full Agent Stack (`A2A` + `Agent Registry MCP` 5-Check Gate):** Exposes `POST /a2a` (JSON-RPC 2.0) and runs all **5 Concordium verification checks** (`trusted_registry`, `active_status`, `same_url`, `same_bytes_hash`, `same_owner`) via `POST /api/mcp/verify-agent`, automatically blocking unverified rogue agents with `HTTP 403`.

---

## 1. The Problem & VERA's Approach

Traditional environmental reporting and green incentive systems suffer from three structural flaws:

1. **Opacity & Greenwashing:** There is no verifiable proof of where readings came from or whether they were altered before generating a report or claiming a reward.
2. **Opaque AI or Ad-Hoc Scripts Controlling Payouts:** Delegating financial settlements to non-deterministic AI models or unhashed rules makes it impossible to audit why an incentive was approved or rejected.
3. **Mixing Physical & Simulated Data:** Low-cost prototype sensors or synthetic demo datasets are often presented as certified physical measurements.

**VERA** solves this by strictly separating **deterministic cryptographic verification** (canonical JSON, SHA-256 Merkle trees, 7-level attestation lineage, `PolicyEngine`, and Rust/Wasm smart contracts) from **explainable agent guidance** (`VeraAgent` summaries, mitigation recommendations, voluntary reports, and honest-scope disclosures).

---

## 2. System Architecture & Service Topology

VERA runs as a modular, production-deployed multi-service architecture across **Vercel**, **Render (Docker)**, **cron-job.org**, and **Concordium Testnet**:

```mermaid
flowchart TB
    subgraph Client["1. Frontend Experience (Vercel — React 19 + Vite + Tailwind v4 + Three.js)"]
        L["Landing Page (/)<br/>3D WebGL Core · Commercial + Technical Story"]
        H["VERA Home (/home)<br/>Home View ↔ Audit Mode · Story 9:16 PNG"]
        B["VERA Business (/business)<br/>Executive View ↔ Audit Mode · PDF / MD / JSON"]
    end

    subgraph Sources["2. Data & Continuity Sources"]
        HW["Physical IoT Prototype<br/>ESP8266 + MQ-135 + GPS<br/>POST /api/telemetry"]
        CRON["cron-job.org Automation<br/>Keep-Alive (10m) & Daily Batch (09:00)"]
        SEED["Seed / Operational Batches<br/>data/sample_sensor_batch.json"]
    end

    subgraph Backend["3. Backend Container (Render Docker — Python 3.11 + Node.js 22)"]
        API["FastAPI REST API (main.py)<br/>/.well-known/agent-card.json · /api/*"]
        CORE["vera_core (Python)<br/>7-Level AttestationGraph · PolicyEngine · VeraAgent"]
        DB[("SQLite Local Store<br/>telemetry · settlements (anti-replay)")]
        BRIDGE["concordium-bridge (TypeScript)<br/>@concordium/web-sdk · gRPC TLS · settleCli.ts"]
    end

    subgraph Chain["4. Concordium Layer 1 Testnet (grpc.testnet.concordium.com:20000)"]
        REG["Concordium Agent Registry<br/>CIS-8004 · Agent #1598 (Verified Badge)"]
        EV["evidence_registry &lt;13192, 0&gt;<br/>Commitments · Expiry · Anti-Replay · Revocation"]
        RPH["reward_pool Home &lt;13193, 0&gt;<br/>50 CCD · Home Policy Hash · 1 CCD Payout"]
        RPB["reward_pool Business &lt;13194, 0&gt;<br/>50 CCD · Business Policy Hash · 2.5 CCD Payout"]
    end

    L --> API
    H --> API
    B --> API
    HW --> API
    CRON --> API
    SEED --> API

    API --> CORE
    API --> DB
    API --> BRIDGE
    CORE --> API

    BRIDGE -->|"register_evidence"| EV
    BRIDGE -->|"settle_reward (Home)"| RPH
    BRIDGE -->|"settle_reward (Business)"| RPB
    RPH -.->|"cross-contract read-only<br/>get_evidence()"| EV
    RPB -.->|"cross-contract read-only<br/>get_evidence()"| EV
    REG -.->|"metadataUrl"| API
```

---

## 3. End-to-End Verification & Settlement Flow

Every reward or voluntary report can be traced without gaps from the on-chain transaction back to the originating sensor or operational zone:

```mermaid
sequenceDiagram
    participant User as User / Judge / Daily Cron
    participant API as FastAPI + vera_core
    participant Bridge as concordium-bridge (gRPC TLS)
    participant EvReg as evidence_registry <13192,0>
    participant Pool as reward_pool <13193,0> / <13194,0>

    User->>API: Request evaluation or POST /api/settle
    API->>API: Build 7-Level AttestationGraph & SHA-256 Merkle Root
    API->>API: PolicyEngine evaluates integrity, coverage, calibration, replay & thresholds
    alt Verdict is INCOMPLETE / TAMPERED / BLOCKED
        API-->>User: Refuse payout + exact failing rules + VeraAgent mitigation advice
    else Verdict is ELIGIBLE (payout_eligible = true)
        API->>Bridge: Invoke settleCli.js (evidence_id, evidence_root, policy_hash, amount)
        Bridge->>EvReg: register_evidence(evidence_id, evidence_root, source_type, expiry, uri)
        EvReg-->>Bridge: Finalized (evidence_tx_hash) — rejects duplicates & expired calibration
        Bridge->>Pool: settle_reward(recipient, evidence_id, policy_hash, amount, expiry)
        Pool->>EvReg: Cross-contract read-only get_evidence(evidence_id)
        EvReg-->>Pool: Active, non-revoked, valid calibration ✓
        Pool-->>Bridge: Transfer CCD (1.0 or 2.5 CCD) & finalize (tx_hash)
        Bridge-->>API: Return { mode: "testnet_live", evidence_tx_hash, tx_hash }
        API-->>User: Confirmed receipt + CCDScan links + 7-level lineage
    end
```

---

## 4. Two Distinct Product Lines (Dual-Layer UX)

Both applications feature a 1-click **Product / Executive View ↔ Audit / Judge Mode** switch and full **EN / ES** localization so end users see a clean, approachable product while auditors and hackathon judges can inspect every cryptographic proof on demand.

### A. VERA Home (`/home`) — Smart Home Air Wellness
- **Target user:** Households monitoring indoor air quality with an `ESP8266 + MQ-135 + GPS` node.
- **Customer View (`Home View`):** Plain-language air status, recovery orb, 24-hour 48-reading cycle chart (`Baseline → Anomaly Peak → Ventilation Intervention → Recovery`), practical household tips, live sensor status card, 1-click reward claim (`1 CCD`), and a downloadable **9:16 Social Story PNG (`1080×1920`)** showcasing the household's verified commitment.
- **Audit / Judge Mode:** 1-click jury scenario switcher (`Eligible`, `Blocked / Expired Calibration`, `Incomplete`, `Tampered`), `Test Replay Attack` button, interactive 7-level attestation lineage explorer, `policy_hash`, `evidence_root`, CCDScan transaction links, and raw telemetry table.

### B. VERA Business (`/business`) — Enterprise Scope 2 & ESG Compliance
- **Target user:** SMEs, factories, and logistics operators tracking operational energy and Scope 2 emissions across 4 zones (`Offices`, `Production`, `Warehouse`, `Logistics`).
- **Executive View:** Clean B2B ESG KPIs (`kWh` vs. baseline, estimated Scope 2 `kg CO₂e`, carbon intensity `kg/unit`, baseline reduction `%`), multi-zone comparison charts and action table, bilingual (`EN | ES`) **Executive PDF Report**, **Markdown (`.md`)**, and **JSON (`.json`)** exports, plus corporate incentive status (`2.5 CCD`).
- **Audit / Judge Mode:** 4 reproducible audit cases (`Eligible`, `Blocked / Threshold Breach`, `Incomplete / Missing Zones`, `Tampered`), deterministic rule audit matrix (`observed` vs. `expected`), forensic 7-level lineage inspector with upstream tracing, settlement ledger, and `Test Replay Protection`.

### The 4 Reproducible `PolicyEngine` Verdicts

| Verdict | `payout_eligible` | Trigger Condition |
|---|---:|---|
| **`ELIGIBLE`** | `true` | Intact hashes & `evidence_root`, coverage ≥ threshold, valid calibration, no replay, and environmental thresholds met. |
| **`INCOMPLETE`** | `false` | Reading coverage below `VERA_MIN_COVERAGE_RATIO` (Home Air) or missing operational zones (Business). |
| **`TAMPERED`** | `false` | Post-capture alteration breaking `content_hash`, `batch_hash`, or diverging from the anchored `evidence_root`. |
| **`BLOCKED`** | `false` | Expired sensor calibration, unrecovered anomaly peak, Scope 2 intensity/reduction breach, or repeated `idempotency_key` (anti-replay). |

### The 7-Level Attestation Graph (`vera_core/attestations.py`)
1. `device_source` — Sensor / Data Source
2. `calibration` — Calibration Window & Validity
3. `batch` — Raw Telemetry / Zone Batch
4. `dataset` — Aggregated Dataset
5. `analysis` — Environmental Metrics & Calculations
6. `policy_evaluation` — Deterministic Policy Verdict & `policy_hash`
7. `settlement` — On-Chain CCD Settlement (`evidence_tx_hash` & `tx_hash`)

---

## 5. Honest Scope & Anti-Greenwashing Disclosure

- **MQ-135 Raw Signal vs. Certified CO₂:** MQ-135 readings are explicitly recorded and displayed as raw analog ADC signals (`"sensor_model": "MQ-135-raw"`, `unit="adc_raw"`, `is_certified_co2=false`). They detect relative anomalies and ventilation recovery and **do not represent certified CO₂ ppm** or replace NDIR regulatory instruments.
- **Declared Synthetic Datasets:** VERA Business datasets and scheduled daily continuity batches are explicitly tagged `source_classification="synthetic_declared"` (`is_synthetic=true`). Cryptographic attestations prove authorship and tamper-evidence — they never turn synthetic data into physical audits, regulatory certifications, or carbon credits.
- **Network Scope:** Deployed on **Concordium Testnet** for transparent hackathon verification.

---

## 6. Repository Structure & Core Components

- **`contracts/` (Rust / Wasm):**
  - [`evidence_registry`](contracts/evidence_registry/src/lib.rs): Immutable commitments (`evidence_id`, `evidence_root`, `SourceType::Physical | Synthetic`, `calibration_expires_at`, `metadata_uri`), duplicate rejection (`DuplicateEvidenceId`), expiry validation (`CalibrationExpired`), and revocation (`revoke_evidence`).
  - [`reward_pool`](contracts/reward_pool/src/lib.rs): CCD treasury enforcing active `policy_hash`, cross-contract read-only verification against `evidence_registry` (`EvidenceRevoked`, `RegistryCheckFailed`), anti-double-spend (`AlreadySettled`), emergency pause (`pause`/`unpause`), and native CCD payouts.
- **`concordium-bridge/` (TypeScript + `@concordium/web-sdk`):**
  - [`client.ts`](concordium-bridge/src/client.ts): gRPC TLS client, signer loading from env, and contract invocation helpers.
  - [`canonical.ts`](concordium-bridge/src/canonical.ts): Canonical JSON + SHA-256 Merkle tree with bit-for-bit Python parity.
  - [`agentIdentity.ts`](concordium-bridge/src/agentIdentity.ts): CIS-8004 / EIP-8004 Agent Card validation and CIS-8 (`CIS-8/v1/canonical`) external key linking.
  - [`deployTestnet.ts`](concordium-bridge/src/deployTestnet.ts) & [`settleCli.ts`](concordium-bridge/src/settleCli.ts): Binary parameter serialization, Testnet deployment, and live settlement CLI invoked by FastAPI.
- **`vera_core/` (Python):** Deterministic `AttestationGraph`, `PolicyEngine`, `VeraAgent`, reproducible scenarios, and env-only `VeraConfig`.
- **`main.py` (FastAPI):** REST API, CIS-8004 Agent Card endpoint, dual-mode live/simulated settlement, SQLite anti-replay store, telemetry ingestion, and daily continuity batch endpoint.
- **`frontend/` (React 19 + Vite + TypeScript + Tailwind v4):** Landing 3D (`Three.js`), VERA Home, VERA Business, bilingual PDF/MD/JSON exporter, 9:16 Story PNG generator, and Vercel SPA rewrites (`vercel.json`).
- **`data/` & `hardware_files/`:** Replaceable telemetry seed batch (`sample_sensor_batch.json`), ESP8266 + MQ-135 + GPS firmware sketch, and prototype photos (`img/sensor.jpg`, `img/sensor2.jpg`).

---

## 7. API Endpoints Reference

| Method & Path | Description |
|---|---|
| `GET /.well-known/agent-card.json` | Public CIS-8004 / EIP-8004 Agent Card with `X-Agent-Card-Hash` and `concordium-badge/v1` extension. |
| `GET /api/status` | Active agent identity, Concordium contract indices, deterministic `policy_hashes`, and `mode` (`testnet_live` / `testnet_simulated`). |
| `GET /api/scenarios/home-air` | Reproducible 48-reading Home Air scenario (`?variant=valid`, `?expired=true`, `?incomplete=true`, `?tampered=true`, `?replay=true`). |
| `GET /api/scenarios/business` | Reproducible 4-zone Scope 2 Business scenario (`?variant=eligible`, `?blocked=true`, `?incomplete=true`, `?tampered=true`, `?replay=true`). |
| `POST /api/settle` | Evaluates policy and executes idempotent settlement (live Concordium Testnet when `CONCORDIUM_LIVE_SETTLEMENT=true`, or local simulation). |
| `POST /api/telemetry` | Authenticated IoT telemetry ingestion (`Authorization: Bearer <API_AUTH_TOKEN>`). |
| `GET /api/telemetry/recent` | Latest telemetry readings stored in SQLite. |
| `POST /api/cron/daily-batch` | Authenticated (`Authorization: Bearer <API_AUTH_TOKEN>`), date-idempotent daily batch ingestion + Home/Business Testnet continuity settlement. |

---

## 8. Local Setup, Docker & Tests

### Prerequisites
- **Python** `3.10+`
- **Node.js** `20+` & `npm`
- **Rust** (`wasm32v1-none`) & `cargo-concordium` (for smart contract compilation/tests)

### Quick Local Run
```bash
# 1. Configure environment (never commit .env or real keys)
cp .env.example .env

# 2. Install Python dependencies
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install fastapi uvicorn python-dotenv httpx

# 3. Build Concordium TypeScript Bridge
cd concordium-bridge && npm install && npm run build && cd ..

# 4. Build React Frontend
cd frontend && npm install && npm run build && cd ..

# 5. Start FastAPI (serves API + compiled SPA on http://localhost:8086)
python3 main.py
```

### Run Full Test Suite
```bash
# Python unit, API, cron & Python↔Node Merkle parity tests (18 tests)
python3 -m unittest discover -s tests -p "test_*.py" -v

# TypeScript Bridge typecheck & canonical vectors
cd concordium-bridge && npm run typecheck && npm run test:vectors && cd ..

# Frontend typecheck & production build
cd frontend && npm run typecheck && npm run build && cd ..

# Rust / Wasm smart contract tests (8 tests)
cd contracts/evidence_registry && cargo concordium test
cd ../reward_pool && cargo concordium test
```

### Production Deployment (Free Tier)
- **Backend:** Root [`Dockerfile`](Dockerfile) bundles Python 3.11 + Node.js 22 (`FastAPI` + compiled `concordium-bridge`), ready for **Render** or any Docker host (reads `$PORT` and all secrets exclusively from environment variables).
- **Frontend:** Deploy `frontend/` on **Vercel** (`frontend/vercel.json` handles SPA rewrites for `/home` and `/business`), setting `VITE_API_BASE_URL` to the backend URL.

---

## 9. Team

- **Jhon Tejada** — *Project Lead · Web3 Architect & Full-Stack Builder* · [GitHub](https://github.com/jhontejada95) · [LinkedIn](https://www.linkedin.com/in/jhontejada/)
- **Óscar Riojas** — *Data Scientist & AI Engineer* · [GitHub](https://github.com/Oriojas) · [LinkedIn](https://www.linkedin.com/in/oscar-riojas-data-scientist-ml-engineer/)

---

## License

See [`LICENSE`](LICENSE) in the repository root.
