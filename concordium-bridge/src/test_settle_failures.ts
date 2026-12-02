/**
 * Tests offline (sin red) del contrato de salida de settleCli / x402PayCli ante
 * transacciones finalizadas como `failed` (hallazgo C2). Usa un cliente gRPC
 * simulado: nunca se contacta Concordium Testnet.
 *
 * Ejecutar: npm run test:failures
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import {
  AccountAddress,
  SequenceNumber,
  TransactionHash,
  type BlockItemSummaryInBlock,
} from '@concordium/web-sdk';
import type { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';

// Credenciales efímeras generadas en memoria: no se carga ningún .env real.
process.env.VERA_BRIDGE_SKIP_DOTENV = 'true';
const fakeAddressBytes = new Uint8Array(randomBytes(32));
const fakeAddress = AccountAddress.toBase58(AccountAddress.fromBuffer(fakeAddressBytes.buffer));
process.env.CONCORDIUM_AGENT_ACCOUNT_ADDRESS = fakeAddress;
process.env.CONCORDIUM_AGENT_PRIVATE_KEY = randomBytes(32).toString('hex');
delete process.env.CONCORDIUM_AGENT_PRIVATE_KEY_PATH;

type Outcome = 'success' | 'failed';

interface MockClientState {
  outcomes: Outcome[];
  sent: number;
}

function failedSummary(hash: string): BlockItemSummaryInBlock {
  return {
    blockHash: 'bb'.repeat(32),
    summary: {
      type: 'accountTransaction',
      transactionType: 'failed',
      hash,
      index: 0n,
      energyCost: 1000n,
      cost: 1000n,
      sender: fakeAddress,
      failedTransactionType: 'update',
      rejectReason: { tag: 'RejectedReceive', rejectReason: -7, receiveName: 'x.y', parameter: '', contractAddress: { index: 1001n, subindex: 0n } },
    },
  } as unknown as BlockItemSummaryInBlock;
}

function successSummary(hash: string): BlockItemSummaryInBlock {
  return {
    blockHash: 'bb'.repeat(32),
    summary: {
      type: 'accountTransaction',
      transactionType: 'update',
      hash,
      index: 0n,
      energyCost: 1000n,
      cost: 1000n,
      sender: fakeAddress,
      events: [],
    },
  } as unknown as BlockItemSummaryInBlock;
}

/** Cliente gRPC simulado: cada tx enviada consume el siguiente resultado de la cola. */
function createMockClient(outcomes: Outcome[]): { client: ConcordiumGRPCNodeClient; state: MockClientState } {
  const state: MockClientState = { outcomes: [...outcomes], sent: 0 };
  const results = new Map<string, Outcome>();
  const mock = {
    async getNextAccountNonce() {
      return { nonce: SequenceNumber.create(BigInt(state.sent + 1)), allFinal: true };
    },
    async sendAccountTransaction() {
      state.sent += 1;
      const hex = createHash('sha256').update(`mock-tx-${state.sent}`).digest('hex');
      const outcome = state.outcomes.shift() ?? 'success';
      results.set(hex, outcome);
      return TransactionHash.fromHexString(hex);
    },
    async waitForTransactionFinalization(hash: TransactionHash.Type) {
      const hex = TransactionHash.toHexString(hash);
      return results.get(hex) === 'failed' ? failedSummary(hex) : successSummary(hex);
    },
  };
  return { client: mock as unknown as ConcordiumGRPCNodeClient, state };
}

async function main() {
  // Import dinámico: client.ts lee VERA_BRIDGE_SKIP_DOTENV al cargarse.
  const { runSettle } = await import('./settleCli.js');
  const { runX402Pay } = await import('./x402PayCli.js');
  const { assertTransactionSucceeded, TransactionRejectedError, loadAccountSignerFromEnv, sanitizeErrorMessage } =
    await import('./client.js');
  const { ContractAddress } = await import('@concordium/web-sdk');

  const cfg = {
    grpcHost: 'mock.invalid',
    grpcPort: 20000,
    useTls: true,
    timeoutMs: 1000,
    network: 'testnet',
    contracts: {
      evidenceRegistry: ContractAddress.create(1000n, 0n),
      rewardPool: ContractAddress.create(1001n, 0n),
      impactTreasury: undefined,
    },
  };

  const input = {
    evidence_id: 'home_air-valid-0123456789ab-test',
    evidence_root: 'ab'.repeat(32),
    policy_hash: 'cd'.repeat(32),
    source_type: 'physical' as const,
    calibration_expires_at_ms: Date.now() + 3_600_000,
    metadata_uri: 'http://localhost/.well-known/agent-card.json#test',
    recipient: fakeAddress,
    amount_micro_ccd: 1_000_000,
    register_evidence: true,
    art12_log_hash: 'ef'.repeat(32),
    impact_split: { sensors_bps: 5000, reforestation_bps: 3000, reserve_bps: 2000 },
    impact_treasury_index: 1005,
    impact_treasury_subindex: 0,
  };

  let passed = 0;
  const check = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`   ok - ${name}`);
  };

  console.log('=== concordium-bridge: tests de rechazo on-chain (C2) ===');

  await check('assertTransactionSucceeded lanza TransactionRejectedError con bigint serializado', () => {
    const hex = '11'.repeat(32);
    assert.throws(
      () => assertTransactionSucceeded(hex, failedSummary(hex)),
      (err: unknown) =>
        err instanceof TransactionRejectedError &&
        err.transactionHash === hex &&
        err.rejectTag === 'RejectedReceive' &&
        err.rejectReason.includes('"index":"1001"')
    );
    assert.doesNotThrow(() => assertTransactionSucceeded(hex, successSummary(hex)));
  });

  await check('todo correcto -> ok:true y los 4 pasos en success', async () => {
    const { client, state } = createMockClient(['success', 'success', 'success', 'success']);
    const out = await runSettle(input, { client, cfg });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(state.sent, 4);
    assert.equal(out.art12_status, 'success');
    assert.equal(out.impact_status, 'success');
    assert.ok(out.tx_hash && out.evidence_tx_hash && out.art12_register_data_tx_hash && out.impact_tx_hash);
  });

  await check('register_evidence failed -> ok:false sin enviar settle_reward', async () => {
    const { client, state } = createMockClient(['failed']);
    const out = await runSettle(input, { client, cfg });
    assert.equal(out.ok, false);
    if (out.ok) return;
    assert.equal(out.failed_step, 'register_evidence');
    assert.equal(state.sent, 1);
    assert.match(out.error, /rechazada on-chain/);
  });

  await check('settle_reward failed -> ok:false con evidence_tx_hash', async () => {
    const { client, state } = createMockClient(['success', 'failed']);
    const out = await runSettle(input, { client, cfg });
    assert.equal(out.ok, false);
    if (out.ok) return;
    assert.equal(out.failed_step, 'settle_reward');
    assert.equal(state.sent, 2);
    assert.ok(out.evidence_tx_hash);
    assert.ok(out.failed_tx_hash);
  });

  await check('RegisterData failed -> ok:true, art12_status=failed y hash null', async () => {
    const { client } = createMockClient(['success', 'success', 'failed', 'success']);
    const out = await runSettle(input, { client, cfg });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.art12_status, 'failed');
    assert.equal(out.art12_register_data_tx_hash, null);
    assert.ok(out.art12_error);
    assert.equal(out.impact_status, 'success');
  });

  await check('allocate_impact failed -> ok:true, impact_status=failed y hash null', async () => {
    const { client } = createMockClient(['success', 'success', 'success', 'failed']);
    const out = await runSettle(input, { client, cfg });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.impact_status, 'failed');
    assert.equal(out.impact_tx_hash, null);
    assert.ok(out.impact_error);
  });

  await check('sin art12 ni tesoro -> estados skipped', async () => {
    const { client, state } = createMockClient([]);
    const { art12_log_hash: _a, impact_treasury_index: _b, ...minimal } = input;
    const out = await runSettle(minimal, { client, cfg });
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(state.sent, 2);
    assert.equal(out.art12_status, 'skipped');
    assert.equal(out.impact_status, 'skipped');
  });

  await check('x402 TransferWithMemo failed -> ok:false', async () => {
    const { client } = createMockClient(['failed']);
    const out = await runX402Pay(
      { to_address: fakeAddress, amount_micro_ccd: 100_000, memo: 'VERA-X402-AUDIT:test' },
      { client }
    );
    assert.equal(out.ok, false);
    if (out.ok) return;
    assert.match(out.error, /rechazada on-chain/);
  });

  await check('loadAccountSignerFromEnv devuelve un error fijo sin ruta ni contenido', () => {
    const secretPath = '/tmp/ruta-secreta-inexistente/agent.export';
    assert.throws(
      () =>
        loadAccountSignerFromEnv({
          CONCORDIUM_AGENT_PRIVATE_KEY_PATH: secretPath,
          CONCORDIUM_AGENT_ACCOUNT_ADDRESS: fakeAddress,
        }),
      (err: unknown) =>
        err instanceof Error &&
        err.message === 'wallet export inválido o ilegible' &&
        !err.message.includes('ruta-secreta')
    );
  });

  await check('sanitizeErrorMessage oculta rutas y no incluye stack', () => {
    const msg = sanitizeErrorMessage(new Error("ENOENT: open '/home/user/keys/agent.export'\n    at foo (bar.js:1:1)"));
    assert.ok(!msg.includes('/home/user'));
    assert.ok(!msg.includes('at foo'));
  });

  console.log(`\n${passed} tests OK`);
}

main().catch((err: unknown) => {
  console.error('FALLO en test_settle_failures:', err instanceof Error ? err.message : err);
  process.exit(1);
});
