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
  getContractInstanceInfo,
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
 * Serializes `reward_pool::InitParams`:
 *   policy_hash: [u8; 32]
 *   evidence_registry: Option<ContractAddress>
 */
function encodeRewardPoolInitParams(
  policyHashHex: string,
  evidenceRegistry?: ContractAddress.Type
): Parameter.Type {
  const clean = policyHashHex.startsWith('0x') ? policyHashHex.slice(2) : policyHashHex;
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error(`VERA_INITIAL_POLICY_HASH must be a 64-char hex string, got: ${policyHashHex}`);
  }
  const hashBuf = Buffer.from(clean, 'hex');
  if (!evidenceRegistry) {
    const out = Buffer.concat([hashBuf, Buffer.from([0])]);
    return Parameter.fromBuffer(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
  }
  const out = Buffer.concat([
    hashBuf,
    Buffer.from([1]),
    writeU64LE(evidenceRegistry.index),
    writeU64LE(evidenceRegistry.subindex),
  ]);
  return Parameter.fromBuffer(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
}

function computeVersionedModuleRef(versionedWasm: Buffer): ModuleReference.Type {
  const hashHex = createHash('sha256').update(versionedWasm).digest('hex');
  return ModuleReference.fromHexString(hashHex);
}

async function deployModule(
  client: ReturnType<typeof createConcordiumClient>,
  sender: AccountAddress.Type,
  signer: ReturnType<typeof loadAccountSignerFromEnv>['signer'],
  wasmPath: string
): Promise<{ moduleRef: ModuleReference.Type; txHash: string }> {
  const absPath = resolve(process.cwd(), wasmPath);
  const wasmBuf = readFileSync(absPath);
  const expectedRef = computeVersionedModuleRef(wasmBuf);

  const { nonce } = await client.getNextAccountNonce(sender);
  const payload: DeployModulePayload = {
    source: new Uint8Array(wasmBuf.buffer, wasmBuf.byteOffset, wasmBuf.byteLength),
  };
  const tx: AccountTransaction = {
    type: AccountTransactionType.DeployModule,
    header: {
      sender,
      nonce,
      expiry: TransactionExpiry.futureMinutes(10),
    },
    payload,
  };

  // signAndSendTransaction lanza TransactionRejectedError si la tx finaliza como 'failed'.
  // Un módulo ya desplegado (ModuleHashAlreadyExists) no es un error para este script.
  try {
    const result = await signAndSendTransaction(client, tx, signer, true);
    return { moduleRef: expectedRef, txHash: result.transactionHash.toString() };
  } catch (err) {
    if (err instanceof TransactionRejectedError && err.rejectTag === 'ModuleHashAlreadyExists') {
      return { moduleRef: expectedRef, txHash: err.transactionHash };
    }
    throw err;
  }
}

async function initContract(
  client: ReturnType<typeof createConcordiumClient>,
  sender: AccountAddress.Type,
  signer: ReturnType<typeof loadAccountSignerFromEnv>['signer'],
  moduleRef: ModuleReference.Type,
  contractName: string,
  param: Parameter.Type,
  amountCcd: bigint
): Promise<{ contractAddress: ContractAddress.Type; txHash: string }> {
  const { nonce } = await client.getNextAccountNonce(sender);
  const payload: InitContractPayload = {
    amount: CcdAmount.fromCcd(amountCcd),
    moduleRef,
    initName: ContractName.fromString(contractName),
    param,
    maxContractExecutionEnergy: Energy.create(30000n),
  };
  const tx: AccountTransaction = {
    type: AccountTransactionType.InitContract,
    header: {
      sender,
      nonce,
      expiry: TransactionExpiry.futureMinutes(10),
    },
    payload,
  };

  const result = await signAndSendTransaction(client, tx, signer, true);
  const txHash = result.transactionHash.toString();
  const rawSummary = result.summary as unknown as Record<string, unknown> | undefined;
  const summary =
    (rawSummary?.summary as Record<string, unknown> | undefined) ?? rawSummary;

  if (!summary || summary.transactionType === 'failed') {
    throw new Error(
      `InitContract(${contractName}) failed (${txHash}): ${JSON.stringify(summary?.rejectReason)}`
    );
  }

  const contractInitialized = summary.contractInitialized as
    | { address?: { index: bigint | string | number; subindex: bigint | string | number } }
    | undefined;
  const addr = contractInitialized?.address;
  if (!addr) {
    throw new Error(`Could not extract initialized contract address from summary (${txHash})`);
  }

  return {
    contractAddress: ContractAddress.create(BigInt(addr.index), BigInt(addr.subindex)),
    txHash,
  };
}

async function main() {
  const cfg = loadConcordiumConfig();
  const loaded = loadAccountSignerFromEnv();
  const sender =
    loaded.address ?? AccountAddress.fromBase58(requireEnv('CONCORDIUM_AGENT_ACCOUNT_ADDRESS'));

  const policyHashHex = requireEnv('VERA_INITIAL_POLICY_HASH');
  const evidenceWasmPath =
    process.env.CONCORDIUM_EVIDENCE_WASM_PATH?.trim() || './keys/evidence_registry.wasm.v1';
  const rewardPoolWasmPath =
    process.env.CONCORDIUM_REWARD_POOL_WASM_PATH?.trim() || './keys/reward_pool.wasm.v1';
  const poolInitCcd = BigInt(process.env.VERA_REWARD_POOL_INIT_CCD?.trim() || '50');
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

  let evModRef = '';
  let evDeployTx = '';
  let evInitTx = '';
  let evContractAddr: ContractAddress.Type;

  const existingEvIdx = process.env.CONCORDIUM_EXISTING_EVIDENCE_INDEX?.trim();
  if (existingEvIdx) {
    evContractAddr = ContractAddress.create(BigInt(existingEvIdx), 0n);
    // TODO-4: verificar que la instancia reutilizada realmente sea init_evidence_registry
    const evInfo = await getContractInstanceInfo(client, evContractAddr);
    if (evInfo.name.value !== 'init_evidence_registry') {
      throw new Error(
        `CONCORDIUM_EXISTING_EVIDENCE_INDEX=<${evContractAddr.index},0> no es init_evidence_registry (es ${evInfo.name.value})`
      );
    }
    console.log(`\n[1-2/4] Reutilizando evidence_registry verificado: <${evContractAddr.index},${evContractAddr.subindex}>`);
  } else {
    console.log('\n[1/4] Desplegando módulo evidence_registry...');
    const evMod = await deployModule(client, sender, loaded.signer, evidenceWasmPath);
    evModRef = evMod.moduleRef.moduleRef;
    evDeployTx = evMod.txHash;
    console.log(`  ModuleRef: ${evModRef}`);
    console.log(`  TxHash:    ${evDeployTx}`);

    console.log('\n[2/4] Inicializando contrato evidence_registry...');
    const evInit = await initContract(
      client,
      sender,
      loaded.signer,
      evMod.moduleRef,
      'evidence_registry',
      Parameter.empty(),
      0n
    );
    evContractAddr = evInit.contractAddress;
    evInitTx = evInit.txHash;
    console.log(`  Contract:  <${evContractAddr.index},${evContractAddr.subindex}>`);
    console.log(`  TxHash:    ${evInitTx}`);
  }

  console.log('\n[3/4] Desplegando módulo reward_pool...');
  const rpMod = await deployModule(client, sender, loaded.signer, rewardPoolWasmPath);
  console.log(`  ModuleRef: ${rpMod.moduleRef.moduleRef}`);
  console.log(`  TxHash:    ${rpMod.txHash}`);

  console.log(`\n[4/4] Inicializando contrato reward_pool (fondeado con ${poolInitCcd} CCD)...`);
  const rpParam = encodeRewardPoolInitParams(policyHashHex, evContractAddr);
  const rpInit = await initContract(
    client,
    sender,
    loaded.signer,
    rpMod.moduleRef,
    'reward_pool',
    rpParam,
    poolInitCcd
  );
  console.log(`  Contract:  <${rpInit.contractAddress.index},${rpInit.contractAddress.subindex}>`);
  console.log(`  TxHash:    ${rpInit.txHash}`);

  // TODO-4: delegación opcional del rol operativo `settler` a una cuenta caliente
  const hotSettlerRaw = process.env.CONCORDIUM_HOT_SETTLER_ADDRESS?.trim();
  let setSettlerTx: string | undefined;
  if (hotSettlerRaw) {
    const hotSettler = AccountAddress.fromBase58(hotSettlerRaw);
    console.log(`\n[5/5] Delegando rol settler de reward_pool a cuenta caliente: ${hotSettler.address}...`);
    const delRes = await submitContractUpdate(client, {
      contract: rpInit.contractAddress,
      receiveName: 'reward_pool.set_settler',
      parameterBytes: new Uint8Array(hotSettler.decodedAddress),
      sender,
      signer: loaded.signer,
      waitForFinalization: true,
    });
    setSettlerTx = delRes.transactionHash.toString();
    console.log(`  TxHash:    ${setSettlerTx}`);
  }

  const summaryOut = {
    network: cfg.network,
    deployer: sender.address,
    policy_hash: policyHashHex,
    evidence_registry: {
      module_ref: evModRef || undefined,
      deploy_tx: evDeployTx || undefined,
      init_tx: evInitTx || undefined,
      index: Number(evContractAddr.index),
      subindex: Number(evContractAddr.subindex),
      ccdscan_url: `${explorerBase}/?dcount=1&dentity=contract&dcontractAddressIndex=${evContractAddr.index}&dcontractAddressSubIndex=${evContractAddr.subindex}`,
    },
    reward_pool: {
      module_ref: rpMod.moduleRef.moduleRef,
      deploy_tx: rpMod.txHash,
      init_tx: rpInit.txHash,
      index: Number(rpInit.contractAddress.index),
      subindex: Number(rpInit.contractAddress.subindex),
      funded_ccd: Number(poolInitCcd),
      ccdscan_url: `${explorerBase}/?dcount=1&dentity=contract&dcontractAddressIndex=${rpInit.contractAddress.index}&dcontractAddressSubIndex=${rpInit.contractAddress.subindex}`,
    },
  };

  console.log('\n=== DESPLIEGUE COMPLETADO ===');
  console.log(JSON.stringify(summaryOut, null, 2));
}

main().catch((err: unknown) => {
  console.error('Error desplegando en Concordium Testnet:', err);
  process.exitCode = 1;
});
