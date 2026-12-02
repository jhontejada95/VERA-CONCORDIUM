import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import {
  AccountAddress,
  AccountTransaction,
  AccountTransactionHeader,
  AccountTransactionType,
  BlockHash,
  BlockItemSummaryInBlock,
  CcdAmount,
  ContractAddress,
  ContractContext,
  DataBlob,
  Energy,
  InstanceInfo,
  InvokeContractResult,
  Parameter,
  ReceiveName,
  RegisterDataPayload,
  SequenceNumber,
  SimpleTransferWithMemoPayload,
  TransactionExpiry,
  TransactionHash,
  UpdateContractPayload,
  buildAccountSigner,
  buildBasicAccountSigner,
  parseWallet,
  signTransaction,
  type AccountSigner,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

// Load root .env if present (does not override already defined environment variables).
// VERA_BRIDGE_SKIP_DOTENV=true lo desactiva (lo usan los tests para no cargar credenciales reales).
if (process.env.VERA_BRIDGE_SKIP_DOTENV?.trim().toLowerCase() !== 'true') {
  dotenv.config({ path: resolve(process.cwd(), '.env') });
  dotenv.config({ path: resolve(process.cwd(), '..', '.env') });
}

/**
 * Error tipado: la transacción se finalizó on-chain pero fue rechazada
 * (`transactionType === 'failed'`). Incluye el hash y el `rejectReason`
 * serializado (bigint → string) para que los CLI devuelvan `ok:false`.
 */
export class TransactionRejectedError extends Error {
  readonly transactionHash: string;
  /** `rejectReason` serializado en JSON (bigint convertidos a string). */
  readonly rejectReason: string;
  /** Etiqueta del rechazo (p. ej. `RejectedReceive`, `ModuleHashAlreadyExists`), si existe. */
  readonly rejectTag?: string;

  constructor(transactionHash: string, rejectReasonRaw: unknown) {
    const serialized = safeJsonStringify(rejectReasonRaw);
    super(`Transacción rechazada on-chain (${transactionHash}): ${serialized}`);
    this.name = 'TransactionRejectedError';
    this.transactionHash = transactionHash;
    this.rejectReason = serialized;
    const tag =
      rejectReasonRaw && typeof rejectReasonRaw === 'object'
        ? (rejectReasonRaw as Record<string, unknown>).tag
        : undefined;
    this.rejectTag = typeof tag === 'string' ? tag : undefined;
  }
}

/**
 * JSON.stringify tolerante a bigint (se serializan como string).
 */
export function safeJsonStringify(value: unknown): string {
  try {
    const out = JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v));
    return out === undefined ? 'null' : out;
  } catch {
    return '"<rejectReason no serializable>"';
  }
}

/**
 * Lanza TransactionRejectedError si el summary finalizado corresponde a una
 * transacción de cuenta rechazada. Acepta tanto `BlockItemSummaryInBlock`
 * como el `BlockItemSummary` interno.
 */
export function assertTransactionSucceeded(
  transactionHash: string,
  summaryInBlock: BlockItemSummaryInBlock | undefined
): void {
  const raw = summaryInBlock as unknown as Record<string, unknown> | undefined;
  const inner = (raw?.summary as Record<string, unknown> | undefined) ?? raw;
  if (!inner) {
    return;
  }
  const isAccountTx = inner.type === undefined || inner.type === 'accountTransaction';
  if (isAccountTx && inner.transactionType === 'failed') {
    throw new TransactionRejectedError(transactionHash, inner.rejectReason);
  }
}

const MAX_ERROR_MESSAGE_LENGTH = 300;

/**
 * Devuelve un mensaje de error apto para la salida de los CLI: solo `message`
 * (nunca el stack), primera línea, rutas absolutas de ficheros ocultas y
 * longitud acotada.
 */
export function sanitizeErrorMessage(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const firstLine = (rawMessage.split(/\r?\n/)[0] ?? '').trim();
  // Oculta rutas absolutas tipo /home/x/y o C:\x\y (no afecta a URLs con "://").
  const redacted = firstLine
    .replace(/(^|[\s'"(=])\/(?:[^\s'"()/]+\/)+[^\s'"()]*/g, '$1<ruta>')
    .replace(/(^|[\s'"(=])[A-Za-z]:\\[^\s'"()]*/g, '$1<ruta>');
  const message = redacted || 'Error desconocido en el puente Concordium';
  return message.length > MAX_ERROR_MESSAGE_LENGTH
    ? `${message.slice(0, MAX_ERROR_MESSAGE_LENGTH)}…`
    : message;
}

export interface ConcordiumBridgeConfig {
  grpcHost: string;
  grpcPort: number;
  useTls: boolean;
  timeoutMs: number;
  network: string;
  agentAccountAddress?: string;
  agentPrivateKeyPath?: string;
  agentPrivateKeyHex?: string;
  contracts: {
    evidenceRegistry?: ContractAddress.Type;
    rewardPool?: ContractAddress.Type;
    impactTreasury?: ContractAddress.Type;
    cis8004?: ContractAddress.Type;
    cis8?: ContractAddress.Type;
  };
}

export interface ConcordiumClientOptions {
  host?: string;
  port?: number;
  useTls?: boolean;
  timeoutMs?: number;
}

/**
 * Parses a required non-empty environment variable.
 */
export function requireEnv(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Parses an integer environment variable with validation.
 */
function parseIntegerEnv(name: string, raw: string | undefined, fallback?: number): number {
  const value = raw?.trim();
  if (!value) {
    if (fallback !== undefined) {
      return fallback;
    }
    throw new Error(`Missing required integer environment variable: ${name}`);
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid integer value for ${name}: ${value}`);
  }
  return parsed;
}

/**
 * Parses a ContractAddress from index and subindex values.
 */
export function parseContractAddress(
  index: string | number | bigint,
  subindex: string | number | bigint = 0
): ContractAddress.Type {
  const idx = typeof index === 'bigint' ? index : BigInt(index);
  const sub = typeof subindex === 'bigint' ? subindex : BigInt(subindex);
  return ContractAddress.create(idx, sub);
}

/**
 * Reads a ContractAddress from `<PREFIX>_INDEX` and `<PREFIX>_SUBINDEX` environment variables.
 */
export function getContractAddressFromEnv(
  prefix: string,
  env: NodeJS.ProcessEnv = process.env
): ContractAddress.Type | undefined {
  const indexRaw = env[`${prefix}_INDEX`]?.trim();
  if (!indexRaw) {
    return undefined;
  }
  const subindexRaw = env[`${prefix}_SUBINDEX`]?.trim() ?? '0';
  return parseContractAddress(indexRaw, subindexRaw);
}

/**
 * Loads Concordium bridge configuration exclusively from environment variables.
 */
export function loadConcordiumConfig(
  env: NodeJS.ProcessEnv = process.env
): ConcordiumBridgeConfig {
  const grpcHost = requireEnv('CONCORDIUM_GRPC_HOST', env);
  const grpcPort = parseIntegerEnv('CONCORDIUM_GRPC_PORT', env.CONCORDIUM_GRPC_PORT);
  const network = requireEnv('CONCORDIUM_NETWORK', env);

  const tlsEnv = env.CONCORDIUM_GRPC_TLS?.trim().toLowerCase();
  const useTls =
    tlsEnv !== undefined && tlsEnv !== ''
      ? tlsEnv === 'true' || tlsEnv === '1'
      : grpcPort === 20000 || network.toLowerCase() !== 'local';

  const timeoutMs = parseIntegerEnv(
    'CONCORDIUM_GRPC_TIMEOUT_MS',
    env.CONCORDIUM_GRPC_TIMEOUT_MS,
    15000
  );

  return {
    grpcHost,
    grpcPort,
    useTls,
    timeoutMs,
    network,
    agentAccountAddress: env.CONCORDIUM_AGENT_ACCOUNT_ADDRESS?.trim() || undefined,
    agentPrivateKeyPath: env.CONCORDIUM_AGENT_PRIVATE_KEY_PATH?.trim() || undefined,
    agentPrivateKeyHex: env.CONCORDIUM_AGENT_PRIVATE_KEY?.trim() || undefined,
    contracts: {
      evidenceRegistry: getContractAddressFromEnv('CONCORDIUM_EVIDENCE_REGISTRY', env),
      rewardPool: getContractAddressFromEnv('CONCORDIUM_REWARD_POOL', env),
      impactTreasury: getContractAddressFromEnv('CONCORDIUM_IMPACT_TREASURY', env),
      cis8004: getContractAddressFromEnv('CONCORDIUM_CIS8004', env),
      cis8: getContractAddressFromEnv('CONCORDIUM_CIS8', env),
    },
  };
}

/**
 * Initializes a ConcordiumGRPCNodeClient pointing to CONCORDIUM_GRPC_HOST and CONCORDIUM_GRPC_PORT.
 */
export function createConcordiumClient(
  options: ConcordiumClientOptions = {}
): ConcordiumGRPCNodeClient {
  const host = options.host ?? requireEnv('CONCORDIUM_GRPC_HOST');
  const port =
    options.port ??
    parseIntegerEnv('CONCORDIUM_GRPC_PORT', process.env.CONCORDIUM_GRPC_PORT);

  const tlsEnv = process.env.CONCORDIUM_GRPC_TLS?.trim().toLowerCase();
  const useTls =
    options.useTls ??
    (tlsEnv !== undefined && tlsEnv !== ''
      ? tlsEnv === 'true' || tlsEnv === '1'
      : port === 20000);

  const timeout =
    options.timeoutMs ??
    parseIntegerEnv('CONCORDIUM_GRPC_TIMEOUT_MS', process.env.CONCORDIUM_GRPC_TIMEOUT_MS, 15000);

  const channelCredentials = useTls
    ? credentials.createSsl()
    : credentials.createInsecure();

  return new ConcordiumGRPCNodeClient(host, port, channelCredentials, { timeout });
}

/**
 * Queries node consensus status and latest finalized block info.
 */
export async function getNodeStatus(client: ConcordiumGRPCNodeClient) {
  const [consensusStatus, blockInfo] = await Promise.all([
    client.getConsensusStatus(),
    client.getBlockInfo(),
  ]);
  return { consensusStatus, blockInfo };
}

/**
 * Queries metadata and exposed entrypoints of a deployed smart contract instance.
 */
export async function getContractInstanceInfo(
  client: ConcordiumGRPCNodeClient,
  contractAddress: ContractAddress.Type,
  blockHash?: BlockHash.Type
): Promise<InstanceInfo> {
  return client.getInstanceInfo(contractAddress, blockHash);
}

export interface InvokeContractViewParams {
  contract: ContractAddress.Type;
  receiveName: string;
  parameterHex?: string;
  parameterBytes?: Uint8Array;
  invoker?: AccountAddress.Type;
  amountMicroCcd?: bigint;
  energy?: bigint;
  blockHash?: BlockHash.Type;
}

/**
 * Converts a Uint8Array/Buffer or hex string into a Concordium Parameter.Type.
 */
export function buildContractParameter(
  parameterHex?: string,
  parameterBytes?: Uint8Array
): Parameter.Type {
  if (parameterBytes !== undefined) {
    const copy = new Uint8Array(parameterBytes.byteLength);
    copy.set(parameterBytes);
    return Parameter.fromBuffer(copy.buffer);
  }
  if (parameterHex !== undefined && parameterHex.length > 0) {
    const cleanHex = parameterHex.startsWith('0x') ? parameterHex.slice(2) : parameterHex;
    return Parameter.fromHexString(cleanHex);
  }
  return Parameter.empty();
}

/**
 * Performs a read-only / dry-run smart contract invocation against the node state.
 */
export async function invokeContractView(
  client: ConcordiumGRPCNodeClient,
  params: InvokeContractViewParams
): Promise<InvokeContractResult> {
  const context: ContractContext = {
    contract: params.contract,
    method: ReceiveName.fromString(params.receiveName),
    parameter: buildContractParameter(params.parameterHex, params.parameterBytes),
    amount: CcdAmount.fromMicroCcd(params.amountMicroCcd ?? 0n),
    invoker: params.invoker,
    energy: params.energy !== undefined ? Energy.create(params.energy) : undefined,
  };

  return client.invokeContract(context, params.blockHash);
}

export interface LoadedSigner {
  signer: AccountSigner;
  address?: AccountAddress.Type;
}

/**
 * Loads an AccountSigner from CONCORDIUM_AGENT_PRIVATE_KEY_PATH (wallet export JSON)
 * or CONCORDIUM_AGENT_PRIVATE_KEY (hex Ed25519 key).
 */
export function loadAccountSignerFromEnv(
  env: NodeJS.ProcessEnv = process.env
): LoadedSigner {
  const walletPath = env.CONCORDIUM_AGENT_PRIVATE_KEY_PATH?.trim();
  const addressEnv = env.CONCORDIUM_AGENT_ACCOUNT_ADDRESS?.trim();

  // Los errores de esta función son fijos a propósito: nunca incluyen la ruta
  // del wallet ni fragmentos de su contenido (p. ej. el JSON.parse de V8
  // revelaría los primeros caracteres de una clave hex en bruto).
  const address = parseAgentAddress(addressEnv);

  if (walletPath) {
    let signer: AccountSigner;
    let walletAddress: string;
    try {
      const resolvedPath = resolve(process.cwd(), walletPath);
      const rawWallet = readFileSync(resolvedPath, 'utf8');
      const parsed = parseWallet(rawWallet);
      signer = buildAccountSigner(parsed);
      walletAddress = parsed.value.address;
    } catch {
      throw new Error('wallet export inválido o ilegible');
    }
    // Verificación offline: si el wallet export trae su dirección y también se
    // configuró CONCORDIUM_AGENT_ACCOUNT_ADDRESS, deben coincidir.
    let walletAccount: AccountAddress.Type;
    try {
      walletAccount = AccountAddress.fromBase58(walletAddress);
    } catch {
      throw new Error('wallet export inválido o ilegible');
    }
    if (address && !AccountAddress.equals(address, walletAccount)) {
      throw new Error(
        'CONCORDIUM_AGENT_ACCOUNT_ADDRESS no coincide con la cuenta del wallet export'
      );
    }
    return { signer, address: address ?? walletAccount };
  }

  const privateKeyHex = env.CONCORDIUM_AGENT_PRIVATE_KEY?.trim();
  if (privateKeyHex) {
    // Nota: con una clave Ed25519 en bruto no se puede comprobar sin red que
    // corresponda a CONCORDIUM_AGENT_ACCOUNT_ADDRESS (habría que consultar las
    // credenciales de la cuenta con getAccountInfo). El nodo rechazará la firma.
    if (!/^(0x)?[0-9a-fA-F]{64}$/.test(privateKeyHex)) {
      throw new Error('clave del agente inválida');
    }
    let signer: AccountSigner;
    try {
      signer = buildBasicAccountSigner(privateKeyHex.replace(/^0x/, ''));
    } catch {
      throw new Error('clave del agente inválida');
    }
    return { signer, address };
  }

  throw new Error(
    'Missing agent credentials in environment: set CONCORDIUM_AGENT_PRIVATE_KEY_PATH or CONCORDIUM_AGENT_PRIVATE_KEY'
  );
}

/**
 * Parsea CONCORDIUM_AGENT_ACCOUNT_ADDRESS con un error fijo (sin eco del valor).
 */
function parseAgentAddress(addressEnv: string | undefined): AccountAddress.Type | undefined {
  if (!addressEnv) {
    return undefined;
  }
  try {
    return AccountAddress.fromBase58(addressEnv);
  } catch {
    throw new Error('CONCORDIUM_AGENT_ACCOUNT_ADDRESS no es una dirección Concordium válida');
  }
}

export interface BuildUpdateContractTxParams {
  sender: AccountAddress.Type;
  nonce: SequenceNumber.Type | bigint | number;
  contract: ContractAddress.Type;
  receiveName: string;
  parameterHex?: string;
  parameterBytes?: Uint8Array;
  amountMicroCcd?: bigint;
  maxContractExecutionEnergy?: bigint;
  expiryMinutes?: number;
}

/**
 * Builds an unsigned Concordium AccountTransaction for updating a smart contract.
 */
export function buildUpdateContractTransaction(
  params: BuildUpdateContractTxParams
): AccountTransaction {
  const header: AccountTransactionHeader = {
    sender: params.sender,
    nonce:
      typeof params.nonce === 'bigint' || typeof params.nonce === 'number'
        ? SequenceNumber.create(params.nonce)
        : params.nonce,
    expiry: TransactionExpiry.futureMinutes(params.expiryMinutes ?? 5),
  };

  const payload: UpdateContractPayload = {
    amount: CcdAmount.fromMicroCcd(params.amountMicroCcd ?? 0n),
    address: params.contract,
    receiveName: ReceiveName.fromString(params.receiveName),
    message: buildContractParameter(params.parameterHex, params.parameterBytes),
    maxContractExecutionEnergy: Energy.create(params.maxContractExecutionEnergy ?? 30000n),
  };

  return {
    type: AccountTransactionType.Update,
    header,
    payload,
  };
}

export interface SubmittedTransactionResult {
  transactionHash: TransactionHash.Type;
  summary?: BlockItemSummaryInBlock;
}

/**
 * Signs and submits an AccountTransaction to the Concordium node, optionally waiting for finalization.
 */
export async function signAndSendTransaction(
  client: ConcordiumGRPCNodeClient,
  transaction: AccountTransaction,
  signer: AccountSigner,
  waitForFinalization = true,
  finalizationTimeoutMs?: number
): Promise<SubmittedTransactionResult> {
  const signature = await signTransaction(transaction, signer);
  const transactionHash = await client.sendAccountTransaction(transaction, signature);

  if (!waitForFinalization) {
    return { transactionHash };
  }

  const summary = await client.waitForTransactionFinalization(
    transactionHash,
    finalizationTimeoutMs
  );
  // C2: una tx finalizada puede haber sido rechazada por el contrato o el nodo.
  assertTransactionSucceeded(transactionHash.toString(), summary);
  return { transactionHash, summary };
}

export interface SubmitContractUpdateParams {
  contract: ContractAddress.Type;
  receiveName: string;
  parameterHex?: string;
  parameterBytes?: Uint8Array;
  amountMicroCcd?: bigint;
  maxContractExecutionEnergy?: bigint;
  expiryMinutes?: number;
  sender?: AccountAddress.Type;
  signer?: AccountSigner;
  waitForFinalization?: boolean;
}

/**
 * Convenience helper that fetches the next nonce, builds, signs, and submits a contract update.
 */
export async function submitContractUpdate(
  client: ConcordiumGRPCNodeClient,
  params: SubmitContractUpdateParams
): Promise<SubmittedTransactionResult> {
  const loaded = params.signer ? { signer: params.signer, address: params.sender } : loadAccountSignerFromEnv();
  const senderAddress =
    params.sender ??
    loaded.address ??
    AccountAddress.fromBase58(requireEnv('CONCORDIUM_AGENT_ACCOUNT_ADDRESS'));

  const { nonce } = await client.getNextAccountNonce(senderAddress);
  const tx = buildUpdateContractTransaction({
    sender: senderAddress,
    nonce,
    contract: params.contract,
    receiveName: params.receiveName,
    parameterHex: params.parameterHex,
    parameterBytes: params.parameterBytes,
    amountMicroCcd: params.amountMicroCcd,
    maxContractExecutionEnergy: params.maxContractExecutionEnergy,
    expiryMinutes: params.expiryMinutes,
  });

  return signAndSendTransaction(
    client,
    tx,
    loaded.signer,
    params.waitForFinalization ?? true
  );
}

export interface SubmitRegisterDataParams {
  dataBytes: Uint8Array;
  expiryMinutes?: number;
  sender?: AccountAddress.Type;
  signer?: AccountSigner;
  waitForFinalization?: boolean;
}

/**
 * Anchors raw bytes (e.g. a 32-byte SHA-256 EU AI Act Art. 12 audit log hash)
 * directly on-chain using Concordium's native `RegisterData` transaction.
 */
export async function submitRegisterData(
  client: ConcordiumGRPCNodeClient,
  params: SubmitRegisterDataParams
): Promise<SubmittedTransactionResult> {
  const loaded = params.signer
    ? { signer: params.signer, address: params.sender }
    : loadAccountSignerFromEnv();
  const senderAddress =
    params.sender ??
    loaded.address ??
    AccountAddress.fromBase58(requireEnv('CONCORDIUM_AGENT_ACCOUNT_ADDRESS'));

  const { nonce } = await client.getNextAccountNonce(senderAddress);
  const copy = new Uint8Array(params.dataBytes.byteLength);
  copy.set(params.dataBytes);

  const payload: RegisterDataPayload = {
    data: new DataBlob(copy.buffer),
  };

  const tx: AccountTransaction = {
    type: AccountTransactionType.RegisterData,
    header: {
      sender: senderAddress,
      nonce,
      expiry: TransactionExpiry.futureMinutes(params.expiryMinutes ?? 5),
    },
    payload,
  };

  return signAndSendTransaction(
    client,
    tx,
    loaded.signer,
    params.waitForFinalization ?? true
  );
}

export interface SubmitTransferWithMemoParams {
  toAddress: AccountAddress.Type;
  amountMicroCcd: bigint;
  memoText: string;
  expiryMinutes?: number;
  sender?: AccountAddress.Type;
  signer?: AccountSigner;
  waitForFinalization?: boolean;
}

/**
 * Executes a native Concordium TransferWithMemo transaction for auditable x402
 * agent-to-agent micropayments (Workshop 3: Auditable Purchase Log).
 */
export async function submitTransferWithMemo(
  client: ConcordiumGRPCNodeClient,
  params: SubmitTransferWithMemoParams
): Promise<SubmittedTransactionResult> {
  const loaded = params.signer
    ? { signer: params.signer, address: params.sender }
    : loadAccountSignerFromEnv();
  const senderAddress =
    params.sender ??
    loaded.address ??
    AccountAddress.fromBase58(requireEnv('CONCORDIUM_AGENT_ACCOUNT_ADDRESS'));

  const { nonce } = await client.getNextAccountNonce(senderAddress);
  const memoUtf8 = Buffer.from(params.memoText, 'utf8').subarray(0, 250);
  const copy = new Uint8Array(memoUtf8.byteLength);
  copy.set(memoUtf8);

  const payload: SimpleTransferWithMemoPayload = {
    amount: CcdAmount.fromMicroCcd(params.amountMicroCcd),
    toAddress: params.toAddress,
    memo: new DataBlob(copy.buffer),
  };

  const tx: AccountTransaction = {
    type: AccountTransactionType.TransferWithMemo,
    header: {
      sender: senderAddress,
      nonce,
      expiry: TransactionExpiry.futureMinutes(params.expiryMinutes ?? 5),
    },
    payload,
  };

  return signAndSendTransaction(
    client,
    tx,
    loaded.signer,
    params.waitForFinalization ?? true
  );
}
