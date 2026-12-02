import { createHash } from 'node:crypto';
import { AccountAddress, ContractAddress } from '@concordium/web-sdk';
import type { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import {
  TransactionRejectedError,
  createConcordiumClient,
  loadConcordiumConfig,
  sanitizeErrorMessage,
  submitContractUpdate,
  submitRegisterData,
  type ConcordiumBridgeConfig,
} from './client.js';

export interface ImpactSplitInput {
  sensors_bps: number;
  reforestation_bps: number;
  reserve_bps: number;
}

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
  art12_log_hash?: string;
  impact_split?: ImpactSplitInput;
  impact_treasury_index?: number;
  impact_treasury_subindex?: number;
}

export function toFixed32Bytes(hexOrText: string): Buffer {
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

function writeU16LE(value: number): Buffer {
  const buf = Buffer.alloc(2);
  buf.writeUInt16LE(value, 0);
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

/**
 * Serializes `impact_treasury::AllocateImpactParams` in Concordium binary format (38 bytes).
 */
export function encodeAllocateImpactParams(
  evidenceIdHexOrText: string,
  split: ImpactSplitInput
): Uint8Array {
  const evidenceId = toFixed32Bytes(evidenceIdHexOrText);
  return Buffer.concat([
    evidenceId,
    writeU16LE(Math.trunc(split.sensors_bps)),
    writeU16LE(Math.trunc(split.reforestation_bps)),
    writeU16LE(Math.trunc(split.reserve_bps)),
  ]);
}

export type OptionalStepStatus = 'success' | 'failed' | 'skipped';

/** Salida de éxito de settleCli (los pasos opcionales pueden haber fallado sin abortar). */
export interface SettleCliSuccessOutput {
  ok: true;
  mode: 'testnet_live';
  evidence_tx_hash: string | null;
  tx_hash: string;
  art12_status: OptionalStepStatus;
  art12_register_data_tx_hash: string | null;
  art12_error?: string;
  impact_status: OptionalStepStatus;
  impact_tx_hash: string | null;
  impact_error?: string;
}

/** Salida de fallo de settleCli: un paso obligatorio fue rechazado o falló. */
export interface SettleCliFailureOutput {
  ok: false;
  error: string;
  failed_step?: 'input' | 'config' | 'register_evidence' | 'settle_reward';
  /** Hash de la tx rechazada on-chain, si llegó a enviarse. */
  failed_tx_hash?: string;
  /** Hash de register_evidence si ya se había finalizado antes del fallo. */
  evidence_tx_hash?: string | null;
}

export type SettleCliOutput = SettleCliSuccessOutput | SettleCliFailureOutput;

/** Dependencias inyectables (los tests pasan un cliente gRPC simulado). */
export interface SettleCliDeps {
  client: ConcordiumGRPCNodeClient;
  cfg: ConcordiumBridgeConfig;
  submitContractUpdate?: typeof submitContractUpdate;
  submitRegisterData?: typeof submitRegisterData;
}

/** Error interno que marca qué paso obligatorio falló. */
class RequiredStepError extends Error {
  readonly step: NonNullable<SettleCliFailureOutput['failed_step']>;
  readonly original: unknown;
  constructor(step: NonNullable<SettleCliFailureOutput['failed_step']>, cause: unknown) {
    super(sanitizeErrorMessage(cause));
    this.name = 'RequiredStepError';
    this.step = step;
    this.original = cause;
  }
}

function describeStepError(step: string, err: unknown): string {
  if (err instanceof TransactionRejectedError) {
    const tag = err.rejectTag ? ` (${err.rejectTag})` : '';
    return `${step} rechazada on-chain${tag}`;
  }
  return `${step} falló: ${sanitizeErrorMessage(err)}`;
}

/**
 * Ejecuta la liquidación completa. Los pasos obligatorios (`register_evidence`,
 * `settle_reward`) devuelven `ok:false` si fallan; los opcionales (RegisterData
 * Art. 12 y `allocate_impact`) informan su estado sin abortar, porque el pago
 * ya se realizó.
 */
export async function runSettle(input: SettleCliInput, deps: SettleCliDeps): Promise<SettleCliOutput> {
  const { client, cfg } = deps;
  const submitUpdate = deps.submitContractUpdate ?? submitContractUpdate;
  const submitData = deps.submitRegisterData ?? submitRegisterData;

  let evidenceTxHash: string | null = null;

  try {
    if (input.register_evidence !== false && cfg.contracts.evidenceRegistry) {
      const regBytes = encodeRegisterEvidenceParams(input);
      try {
        const regResult = await submitUpdate(client, {
          contract: cfg.contracts.evidenceRegistry,
          receiveName: 'evidence_registry.register_evidence',
          parameterBytes: regBytes,
          waitForFinalization: true,
        });
        evidenceTxHash = regResult.transactionHash.toString();
      } catch (err) {
        throw new RequiredStepError('register_evidence', err);
      }
    }

    const targetRewardPool =
      input.reward_pool_index !== undefined
        ? ContractAddress.create(
            BigInt(input.reward_pool_index),
            BigInt(input.reward_pool_subindex ?? 0)
          )
        : cfg.contracts.rewardPool;

    if (!targetRewardPool) {
      throw new RequiredStepError(
        'config',
        new Error('CONCORDIUM_REWARD_POOL_INDEX no está configurado')
      );
    }

    let settleTxHash: string;
    try {
      const settleBytes = encodeSettleRewardParams(input);
      const settleResult = await submitUpdate(client, {
        contract: targetRewardPool,
        receiveName: 'reward_pool.settle_reward',
        parameterBytes: settleBytes,
        waitForFinalization: true,
      });
      settleTxHash = settleResult.transactionHash.toString();
    } catch (err) {
      throw new RequiredStepError('settle_reward', err);
    }

    // Paso opcional: RegisterData nativo que ancla el hash del log EU AI Act Art. 12.
    let art12Status: OptionalStepStatus = 'skipped';
    let art12TxHash: string | null = null;
    let art12Error: string | undefined;
    if (input.art12_log_hash) {
      try {
        const registerDataResult = await submitData(client, {
          dataBytes: toFixed32Bytes(input.art12_log_hash),
          waitForFinalization: true,
        });
        art12TxHash = registerDataResult.transactionHash.toString();
        art12Status = 'success';
      } catch (err) {
        art12Status = 'failed';
        art12Error = describeStepError('RegisterData (Art. 12)', err);
      }
    }

    // Paso opcional: enrutado de impacto en impact_treasury (Bounded Spends).
    let impactStatus: OptionalStepStatus = 'skipped';
    let impactTxHash: string | null = null;
    let impactError: string | undefined;
    const targetImpactTreasury =
      input.impact_treasury_index !== undefined
        ? ContractAddress.create(
            BigInt(input.impact_treasury_index),
            BigInt(input.impact_treasury_subindex ?? 0)
          )
        : cfg.contracts.impactTreasury;

    if (input.impact_split && targetImpactTreasury) {
      try {
        const impactBytes = encodeAllocateImpactParams(input.evidence_id, input.impact_split);
        const impactResult = await submitUpdate(client, {
          contract: targetImpactTreasury,
          receiveName: 'impact_treasury.allocate_impact',
          parameterBytes: impactBytes,
          amountMicroCcd: BigInt(Math.trunc(input.amount_micro_ccd)),
          waitForFinalization: true,
        });
        impactTxHash = impactResult.transactionHash.toString();
        impactStatus = 'success';
      } catch (err) {
        impactStatus = 'failed';
        impactError = describeStepError('allocate_impact', err);
      }
    }

    const output: SettleCliSuccessOutput = {
      ok: true,
      mode: 'testnet_live',
      evidence_tx_hash: evidenceTxHash,
      tx_hash: settleTxHash,
      art12_status: art12Status,
      art12_register_data_tx_hash: art12TxHash,
      impact_status: impactStatus,
      impact_tx_hash: impactTxHash,
    };
    if (art12Error) output.art12_error = art12Error;
    if (impactError) output.impact_error = impactError;
    return output;
  } catch (err) {
    if (err instanceof RequiredStepError) {
      const failure: SettleCliFailureOutput = {
        ok: false,
        error: describeStepError(err.step, err.original),
        failed_step: err.step,
        evidence_tx_hash: evidenceTxHash,
      };
      if (err.original instanceof TransactionRejectedError) {
        failure.failed_tx_hash = err.original.transactionHash;
      }
      return failure;
    }
    return { ok: false, error: sanitizeErrorMessage(err) };
  }
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8').trim();
}

function parseInput(raw: string): SettleCliInput {
  if (!raw) {
    throw new Error('Entrada JSON vacía en stdin');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Entrada JSON inválida en stdin');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Entrada JSON inválida en stdin');
  }
  return parsed as SettleCliInput;
}

async function main(): Promise<SettleCliOutput> {
  const input = parseInput(await readStdin());
  const cfg = loadConcordiumConfig();
  const client = createConcordiumClient({
    host: cfg.grpcHost,
    port: cfg.grpcPort,
    useTls: cfg.useTls,
    timeoutMs: cfg.timeoutMs,
  });
  return runSettle(input, { client, cfg });
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  process.argv[1].replace(/\\/g, '/').endsWith('/settleCli.js');

if (isMainModule) {
  main()
    .then((output) => {
      process.stdout.write(JSON.stringify(output));
      process.exitCode = output.ok ? 0 : 1;
    })
    .catch((err: unknown) => {
      // Nunca se imprime el stack: solo un mensaje saneado.
      const failure: SettleCliFailureOutput = { ok: false, error: sanitizeErrorMessage(err) };
      process.stdout.write(JSON.stringify(failure));
      process.exitCode = 1;
    });
}
