import { AccountAddress } from '@concordium/web-sdk';
import {
  createConcordiumClient,
  loadConcordiumConfig,
  submitTransferWithMemo,
} from './client.js';

export interface X402PayCliInput {
  to_address: string;
  amount_micro_ccd: number;
  memo: string;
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
  const input = JSON.parse(raw) as X402PayCliInput;
  const cfg = loadConcordiumConfig();
  const client = createConcordiumClient({
    host: cfg.grpcHost,
    port: cfg.grpcPort,
    useTls: cfg.useTls,
    timeoutMs: cfg.timeoutMs,
  });

  const result = await submitTransferWithMemo(client, {
    toAddress: AccountAddress.fromBase58(input.to_address),
    amountMicroCcd: BigInt(Math.trunc(input.amount_micro_ccd)),
    memoText: input.memo,
    waitForFinalization: true,
  });

  process.stdout.write(
    JSON.stringify({
      ok: true,
      mode: 'testnet_live',
      tx_hash: result.transactionHash.toString(),
      memo: input.memo,
      amount_micro_ccd: input.amount_micro_ccd,
    })
  );
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  process.argv[1].replace(/\\/g, '/').endsWith('/x402PayCli.js');

if (isMainModule) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stdout.write(JSON.stringify({ ok: false, error: message }));
    process.exitCode = 1;
  });
}
