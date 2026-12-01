import { createHash } from 'node:crypto';
import { AccountAddress, ContractAddress } from '@concordium/web-sdk';
import {
  createConcordiumClient,
  loadConcordiumConfig,
  submitContractUpdate,
} from './client.js';

export interface SettleCliInput {
  evidence_id: string;
  evidence_root: string;
  policy_hash: string;
  source_type: 'physical' | 'synthetic';
  calibration_expires_at_ms: number;
  metadata_uri: string;
  recipient: string;
  amount_micro_ccd: number;
  register_evidence?: boolean;
  reward_pool_index?: number;
  reward_pool_subindex?: number;
}

function toFixed32Bytes(hexOrText: string): Buffer {
  const clean = hexOrText.startsWith('0x') ? hexOrText.slice(2) : hexOrText;
  if (/^[0-9a-fA-F]{64}$/.test(clean)) {
    return Buffer.from(clean, 'hex');
  }
  return createHash('sha256').update(hexOrText, 'utf8').digest();
}

function writeU64LE(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value, 0);
  return buf;
}

function writeU32LE(value: number): Buffer {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(value, 0);
  return buf;
}

/**
 * Serializes `evidence_registry::RegisterEvidenceParams` in Concordium binary format.
 */
export function encodeRegisterEvidenceParams(input: SettleCliInput): Uint8Array {
  const evidenceId = toFixed32Bytes(input.evidence_id);
  const evidenceRoot = toFixed32Bytes(input.evidence_root);
  const sourceTag = Buffer.from([input.source_type === 'physical' ? 0 : 1]);
  const calibrationExpiry = writeU64LE(BigInt(Math.trunc(input.calibration_expires_at_ms)));
  const uriBytes = Buffer.from(input.metadata_uri, 'utf8');
  const uriLen = writeU32LE(uriBytes.length);

  return Buffer.concat([
    evidenceId,
    evidenceRoot,
    sourceTag,
    calibrationExpiry,
    uriLen,
    uriBytes,
  ]);
}

/**
 * Serializes `reward_pool::SettleRewardParams` in Concordium binary format.
 */
export function encodeSettleRewardParams(input: SettleCliInput): Uint8Array {
  const recipient = Buffer.from(AccountAddress.fromBase58(input.recipient).decodedAddress);
  const evidenceId = toFixed32Bytes(input.evidence_id);
  const policyHash = toFixed32Bytes(input.policy_hash);
  const amount = writeU64LE(BigInt(Math.trunc(input.amount_micro_ccd)));
  const calibrationExpiry = writeU64LE(BigInt(Math.trunc(input.calibration_expires_at_ms)));

  return Buffer.concat([recipient, evidenceId, policyHash, amount, calibrationExpiry]);
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8').trim();
}

async function main() {
  const raw = await readStdin();
  if (!raw) {
    throw new Error('Empty JSON input on stdin');
  }
  const input = JSON.parse(raw) as SettleCliInput;
  const cfg = loadConcordiumConfig();
  const client = createConcordiumClient({
    host: cfg.grpcHost,
    port: cfg.grpcPort,
    useTls: cfg.useTls,
    timeoutMs: cfg.timeoutMs,
  });

  let evidenceTxHash: string | undefined;

  if (input.register_evidence !== false && cfg.contracts.evidenceRegistry) {
    const regBytes = encodeRegisterEvidenceParams(input);
    const regResult = await submitContractUpdate(client, {
      contract: cfg.contracts.evidenceRegistry,
      receiveName: 'evidence_registry.register_evidence',
      parameterBytes: regBytes,
      waitForFinalization: true,
    });
    evidenceTxHash = regResult.transactionHash.toString();
  }

  const targetRewardPool =
    input.reward_pool_index !== undefined
      ? ContractAddress.create(
          BigInt(input.reward_pool_index),
          BigInt(input.reward_pool_subindex ?? 0)
        )
      : cfg.contracts.rewardPool;

  if (!targetRewardPool) {
    throw new Error('CONCORDIUM_REWARD_POOL_INDEX is not configured in environment');
  }

  const settleBytes = encodeSettleRewardParams(input);
  const settleResult = await submitContractUpdate(client, {
    contract: targetRewardPool,
    receiveName: 'reward_pool.settle_reward',
    parameterBytes: settleBytes,
    waitForFinalization: true,
  });

  process.stdout.write(
    JSON.stringify({
      ok: true,
      mode: 'testnet_live',
      evidence_tx_hash: evidenceTxHash,
      tx_hash: settleResult.transactionHash.toString(),
    })
  );
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  process.argv[1].replace(/\\/g, '/').endsWith('/settleCli.js');

if (isMainModule) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stdout.write(JSON.stringify({ ok: false, error: message }));
    process.exitCode = 1;
  });
}
