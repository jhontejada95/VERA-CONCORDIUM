import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  AccountAddress,
  AccountTransaction,
  AccountTransactionType,
  CcdAmount,
  ContractAddress,
  ContractName,
  DeployModulePayload,
  Energy,
  InitContractPayload,
  ModuleReference,
  Parameter,
  TransactionExpiry,
} from '@concordium/web-sdk';
import {
  createConcordiumClient,
  loadAccountSignerFromEnv,
  loadConcordiumConfig,
  requireEnv,
  signAndSendTransaction,
  submitContractUpdate,
  TransactionRejectedError,
} from './client.js';

function writeU64LE(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value, 0);
  return buf;
}

/**
 * Serializes `impact_treasury::InitParams`:
 *   max_single_allocation: Amount (u64 microCCD)
 *   total_budget_cap: Amount (u64 microCCD)
 *   expires_at: Timestamp (u64 ms)
 */
function encodeImpactTreasuryInitParams(
  maxSingleMicroCcd: bigint,
  totalCapMicroCcd: bigint,
  expiresAtMs: bigint
): Parameter.Type {
  const out = Buffer.concat([
    writeU64LE(maxSingleMicroCcd),
    writeU64LE(totalCapMicroCcd),
    writeU64LE(expiresAtMs),
  ]);
  return Parameter.fromBuffer(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
}

function computeVersionedModuleRef(versionedWasm: Buffer): ModuleReference.Type {
  const hashHex = createHash('sha256').update(versionedWasm).digest('hex');
  return ModuleReference.fromHexString(hashHex);
}

async function main() {
  const cfg = loadConcordiumConfig();
  const loaded = loadAccountSignerFromEnv();
  const sender =
    loaded.address ?? AccountAddress.fromBase58(requireEnv('CONCORDIUM_AGENT_ACCOUNT_ADDRESS'));

  const wasmPath =
    process.env.CONCORDIUM_IMPACT_TREASURY_WASM_PATH?.trim() || './keys/impact_treasury.wasm.v1';
  const maxSingleCcd = BigInt(process.env.VERA_IMPACT_MAX_SINGLE_CCD?.trim() || '25');
  const totalCapCcd = BigInt(process.env.VERA_IMPACT_TOTAL_CAP_CCD?.trim() || '500');
  const expiryDays = BigInt(process.env.VERA_IMPACT_EXPIRY_DAYS?.trim() || '365');
  const explorerBase = (
    process.env.CONCORDIUM_EXPLORER_BASE_URL?.trim() || 'https://testnet.ccdscan.io'
  ).replace(/\/+$/, '');

  const client = createConcordiumClient({
    host: cfg.grpcHost,
    port: cfg.grpcPort,
    useTls: cfg.useTls,
    timeoutMs: cfg.timeoutMs,
  });

  console.log(`Conectado a ${cfg.grpcHost}:${cfg.grpcPort} (${cfg.network})`);
  console.log(`Cuenta desplegadora: ${sender.address}`);

  const absPath = resolve(process.cwd(), wasmPath);
  const wasmBuf = readFileSync(absPath);
  const moduleRef = computeVersionedModuleRef(wasmBuf);

  console.log('\n[1/2] Desplegando módulo impact_treasury...');
  const { nonce: deployNonce } = await client.getNextAccountNonce(sender);
  const deployPayload: DeployModulePayload = {
    source: new Uint8Array(wasmBuf.buffer, wasmBuf.byteOffset, wasmBuf.byteLength),
  };
  const deployTx: AccountTransaction = {
    type: AccountTransactionType.DeployModule,
    header: {
      sender,
      nonce: deployNonce,
      expiry: TransactionExpiry.futureMinutes(10),
    },
    payload: deployPayload,
  };
  // signAndSendTransaction lanza TransactionRejectedError si la tx finaliza como 'failed'.
  // Un módulo ya desplegado (ModuleHashAlreadyExists) no es un error para este script.
  let deployTxHash: string;
  try {
    const deployResult = await signAndSendTransaction(client, deployTx, loaded.signer, true);
    deployTxHash = deployResult.transactionHash.toString();
  } catch (err) {
    if (!(err instanceof TransactionRejectedError) || err.rejectTag !== 'ModuleHashAlreadyExists') {
      throw err;
    }
    deployTxHash = err.transactionHash;
  }
  console.log(`  ModuleRef: ${moduleRef.moduleRef}`);
  console.log(`  TxHash:    ${deployTxHash}`);

  console.log('\n[2/2] Inicializando contrato impact_treasury (Bounded Spends)...');
  const expiresAtMs = BigInt(Date.now()) + expiryDays * 86_400_000n;
  const param = encodeImpactTreasuryInitParams(
    maxSingleCcd * 1_000_000n,
    totalCapCcd * 1_000_000n,
    expiresAtMs
  );

  const { nonce: initNonce } = await client.getNextAccountNonce(sender);
  const initPayload: InitContractPayload = {
    amount: CcdAmount.fromMicroCcd(0n),
    moduleRef,
    initName: ContractName.fromString('impact_treasury'),
    param,
    maxContractExecutionEnergy: Energy.create(30000n),
  };
  const initTx: AccountTransaction = {
    type: AccountTransactionType.InitContract,
    header: {
      sender,
      nonce: initNonce,
      expiry: TransactionExpiry.futureMinutes(10),
    },
    payload: initPayload,
  };
  const initResult = await signAndSendTransaction(client, initTx, loaded.signer, true);
  const initTxHash = initResult.transactionHash.toString();
  const rawInitSummary = initResult.summary as unknown as Record<string, unknown> | undefined;
  const initSummary =
    (rawInitSummary?.summary as Record<string, unknown> | undefined) ?? rawInitSummary;

  if (!initSummary || initSummary.transactionType === 'failed') {
    throw new Error(
      `InitContract(impact_treasury) failed (${initTxHash}): ${JSON.stringify(initSummary?.rejectReason)}`
    );
  }

  const contractInitialized = initSummary.contractInitialized as
    | { address?: { index: bigint | string | number; subindex: bigint | string | number } }
    | undefined;
  const addr = contractInitialized?.address;
  if (!addr) {
    throw new Error(`Could not extract initialized contract address from summary (${initTxHash})`);
  }

  const contractAddress = ContractAddress.create(BigInt(addr.index), BigInt(addr.subindex));
  console.log(`  Contract:  <${contractAddress.index},${contractAddress.subindex}>`);
  console.log(`  TxHash:    ${initTxHash}`);

  // TODO-4: delegación opcional del rol operativo `agent` a una cuenta caliente
  const hotAgentRaw = process.env.CONCORDIUM_HOT_AGENT_ADDRESS?.trim();
  let setAgentTx: string | undefined;
  if (hotAgentRaw) {
    const hotAgent = AccountAddress.fromBase58(hotAgentRaw);
    console.log(`\n[3/3] Delegando rol agent de impact_treasury a cuenta caliente: ${hotAgent.address}...`);
    const delRes = await submitContractUpdate(client, {
      contract: contractAddress,
      receiveName: 'impact_treasury.set_agent',
      parameterBytes: new Uint8Array(hotAgent.decodedAddress),
      sender,
      signer: loaded.signer,
      waitForFinalization: true,
    });
    setAgentTx = delRes.transactionHash.toString();
    console.log(`  TxHash:    ${setAgentTx}`);
  }

  console.log(
    JSON.stringify(
      {
        network: cfg.network,
        deployer: sender.address,
        impact_treasury: {
          module_ref: moduleRef.moduleRef,
          deploy_tx: deployTxHash,
          init_tx: initTxHash,
          index: Number(contractAddress.index),
          subindex: Number(contractAddress.subindex),
          max_single_ccd: Number(maxSingleCcd),
          total_cap_ccd: Number(totalCapCcd),
          expires_at_ms: Number(expiresAtMs),
          ccdscan_url: `${explorerBase}/?dcount=1&dentity=contract&dcontractAddressIndex=${contractAddress.index}&dcontractAddressSubIndex=${contractAddress.subindex}`,
        },
      },
      null,
      2
    )
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
