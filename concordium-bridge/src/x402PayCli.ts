import { AccountAddress } from '@concordium/web-sdk';
import type { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import {
  TransactionRejectedError,
  createConcordiumClient,
  loadConcordiumConfig,
  sanitizeErrorMessage,
  submitTransferWithMemo,
} from './client.js';

export interface X402PayCliInput {
  to_address: string;
  amount_micro_ccd: number;
  memo: string;
}

export interface X402PayCliSuccessOutput {
  ok: true;
  mode: 'testnet_live';
  tx_hash: string;
  memo: string;
  amount_micro_ccd: number;
}

export interface X402PayCliFailureOutput {
  ok: false;
  error: string;
  /** Hash de la transferencia rechazada on-chain, si llegó a enviarse. */
  failed_tx_hash?: string;
}

export type X402PayCliOutput = X402PayCliSuccessOutput | X402PayCliFailureOutput;

export interface X402PayCliDeps {
  client: ConcordiumGRPCNodeClient;
  submitTransferWithMemo?: typeof submitTransferWithMemo;
}

/**
 * Ejecuta el pago x402 (TransferWithMemo). Un rechazo on-chain o cualquier
 * fallo devuelve `ok:false` con un mensaje saneado.
 */
export async function runX402Pay(
  input: X402PayCliInput,
  deps: X402PayCliDeps
): Promise<X402PayCliOutput> {
  const submit = deps.submitTransferWithMemo ?? submitTransferWithMemo;
  try {
    const result = await submit(deps.client, {
      toAddress: AccountAddress.fromBase58(input.to_address),
      amountMicroCcd: BigInt(Math.trunc(input.amount_micro_ccd)),
      memoText: input.memo,
      waitForFinalization: true,
    });
    return {
      ok: true,
      mode: 'testnet_live',
      tx_hash: result.transactionHash.toString(),
      memo: input.memo,
      amount_micro_ccd: input.amount_micro_ccd,
    };
  } catch (err) {
    if (err instanceof TransactionRejectedError) {
      const tag = err.rejectTag ? ` (${err.rejectTag})` : '';
      return {
        ok: false,
        error: `TransferWithMemo rechazada on-chain${tag}`,
        failed_tx_hash: err.transactionHash,
      };
    }
    return { ok: false, error: `TransferWithMemo falló: ${sanitizeErrorMessage(err)}` };
  }
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8').trim();
}

function parseInput(raw: string): X402PayCliInput {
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
  return parsed as X402PayCliInput;
}

async function main(): Promise<X402PayCliOutput> {
  const input = parseInput(await readStdin());
  const cfg = loadConcordiumConfig();
  const client = createConcordiumClient({
    host: cfg.grpcHost,
    port: cfg.grpcPort,
    useTls: cfg.useTls,
    timeoutMs: cfg.timeoutMs,
  });
  return runX402Pay(input, { client });
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  process.argv[1].replace(/\\/g, '/').endsWith('/x402PayCli.js');

if (isMainModule) {
  main()
    .then((output) => {
      process.stdout.write(JSON.stringify(output));
      process.exitCode = output.ok ? 0 : 1;
    })
    .catch((err: unknown) => {
      // Nunca se imprime el stack: solo un mensaje saneado.
      const failure: X402PayCliFailureOutput = { ok: false, error: sanitizeErrorMessage(err) };
      process.stdout.write(JSON.stringify(failure));
      process.exitCode = 1;
    });
}
