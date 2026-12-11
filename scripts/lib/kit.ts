/**
 * @solana/kit send helpers. Confirms by polling getSignatureStatuses: kit's websocket
 * confirmation never resolved against the Helius devnet endpoint (the tx landed, the
 * promise hung), so scripts don't depend on subscriptions.
 */
import "dotenv/config";
import {
  appendTransactionMessageInstructions,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type KeyPairSigner,
  type Signature,
} from "@solana/kit";

export const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const baseTransport = createDefaultRpcTransport({ url: RPC_URL });
/** Public devnet RPC rate-limits bursts (HTTP 429): back off and retry instead of failing. */
const retryingTransport: typeof baseTransport = async (req) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await baseTransport(req);
    } catch (e) {
      const is429 = /429|Too Many Requests/i.test(String((e as Error)?.message ?? e)) ||
        (e as { context?: { __code?: number } })?.context?.__code === 8100002;
      if (!is429 || attempt >= 8) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
};
export const rpc = createSolanaRpcFromTransport(retryingTransport);

export async function message(ixs: Instruction[], payer: KeyPairSigner) {
  const { value: blockhash } = await rpc.getLatestBlockhash().send();
  return pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
  );
}

/** Sign, send and wait for `confirmed`. Throws with the program logs on failure. */
export async function sendMessage(msg: Parameters<typeof signTransactionMessageWithSigners>[0]): Promise<Signature> {
  const tx = await signTransactionMessageWithSigners(msg);
  const sig = getSignatureFromTransaction(tx);
  await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: "base64", preflightCommitment: "confirmed" }).send();
  for (let i = 0; i < 120; i++) {
    const { value } = await rpc.getSignatureStatuses([sig]).send();
    const st = value[0];
    if (st?.err) throw new Error(`tx ${sig} failed: ${JSON.stringify(st.err, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
    if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return sig;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`tx ${sig} not confirmed after 60 s`);
}

export async function send(ixs: Instruction[], payer: KeyPairSigner): Promise<Signature> {
  return sendMessage(await message(ixs, payer));
}
