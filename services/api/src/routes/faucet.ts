/**
 * Test-network faucet: 1,000 test USDC per wallet, once an hour. Replaces the pm-AMM devnet
 * faucet the frontend's "Add funds" used to call (set MUSDC_FAUCET_URL to <api>/faucet).
 *
 * Pays out of a dedicated `faucet` key (keys/faucet.json or KEY_FAUCET), pre-funded with test
 * USDC and a little SOL for new token-account rent. It never holds the admin/mint authority.
 *
 * Responses match what /api/funds expects: 200 sent, 429 already paid this hour.
 */
import type { FastifyInstance } from "fastify";
import { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { MUSDC_DECIMALS, MUSDC_FAUCET_AMOUNT, MUSDC_FAUCET_COOLDOWN_S, MUSDC_MINT_DEVNET } from "@desk/shared";
import { roleBytes, type Deps } from "../deps.js";

const cooldownKey = (wallet: string) => `faucet:${wallet}`;

function parseWallet(v: unknown): PublicKey | null {
  if (typeof v !== "string") return null;
  try {
    return new PublicKey(v);
  } catch {
    return null;
  }
}

export async function faucetRoutes(app: FastifyInstance, deps: Deps) {
  const bytes = roleBytes("faucet");
  const payer = bytes ? Keypair.fromSecretKey(bytes) : null;
  const conn = new Connection(process.env.RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
  const mint = new PublicKey(process.env.MUSDC_MINT ?? MUSDC_MINT_DEVNET);
  const amount = BigInt(MUSDC_FAUCET_AMOUNT) * 10n ** BigInt(MUSDC_DECIMALS);

  app.post("/faucet", async (req, reply) => {
    if (!payer) return reply.code(503).send({ error: "Faucet is not configured." });
    const owner = parseWallet((req.body as { wallet?: unknown } | undefined)?.wallet);
    if (!owner) return reply.code(400).send({ error: "That isn't a Solana address." });

    // Claim the hour first (NX), so two quick requests can't both pay out.
    const key = cooldownKey(owner.toBase58());
    const claimed = await deps.redis.set(key, "1", "EX", MUSDC_FAUCET_COOLDOWN_S, "NX");
    if (claimed !== "OK") return reply.code(429).send({ error: "Already sent this hour." });

    try {
      const from = getAssociatedTokenAddressSync(mint, payer.publicKey);
      const to = getAssociatedTokenAddressSync(mint, owner, true);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, to, owner, mint),
        createTransferCheckedInstruction(from, mint, to, payer.publicKey, amount, MUSDC_DECIMALS),
      );
      const sig = await sendAndConfirmTransaction(conn, tx, [payer], { commitment: "confirmed" });
      return { ok: true, amount: MUSDC_FAUCET_AMOUNT, sig };
    } catch (e) {
      await deps.redis.del(key).catch(() => {});
      req.log.error({ err: e }, "faucet transfer failed");
      return reply.code(502).send({ error: "Faucet transfer failed. Try again in a minute." });
    }
  });
}
