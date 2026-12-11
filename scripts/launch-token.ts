/**
 * Launch $DESK on pump.fun (Solana MAINNET) at the pre-ground vanity mint, through
 * PumpPortal's Local Transaction API: the transaction is built by PumpPortal but signed
 * here, so neither the mint key nor the wallet key ever leaves this machine.
 *
 *   pnpm tsx scripts/launch-token.ts            # dry run: upload metadata, build, sign, SIMULATE
 *   pnpm tsx scripts/launch-token.ts --send     # the real launch (asks you to type LAUNCH)
 *
 * Environment (put them in .env, which git ignores, or prefix the command):
 *   MAINNET_RPC_URL   mainnet RPC, e.g. https://mainnet.helius-rpc.com/?api-key=...   (required)
 *   PINATA_JWT        Pinata API JWT, for the IPFS image + metadata upload             (required once)
 *   LAUNCH_WALLET     creator wallet keypair JSON        default keys/launch-wallet.json
 *   MINT_KEYPAIR      vanity mint keypair JSON           default keys/12uY…DESK.json
 *   TOKEN_IMAGE       square PNG                         default ~/Downloads/deskdotsol-logo/x-profile-1000.png
 *   DEV_BUY_SOL       creator's first buy, in SOL        default 10
 *   IPFS_GATEWAY      gateway for the image + metadata links  default https://gateway.pinata.cloud/ipfs
 *
 * The metadata URI is cached in scripts/.launch-state.json, so re-runs don't re-upload.
 * Delete that file if you change the name, description, links or image.
 */
import "dotenv/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Connection, Keypair, LAMPORTS_PER_SOL, VersionedTransaction } from "@solana/web3.js";

// ---- What gets launched -------------------------------------------------------------
const TOKEN = {
  name: "desk",
  symbol: "DESK",
  description: "Perps that pay you back. Long Nvidia, short Tesla, and get paid if you're liquidated. On Solana.",
  twitter: "https://x.com/deskdotsol",
  website: "https://deskdotsol.xyz",
};
const EXPECTED_MINT = "12uYjZJQH6dczLtowBpfC163MVmdmqG3EpZawMWwDESK";
const SLIPPAGE_PCT = 10;
const PRIORITY_FEE_SOL = 0.0005;
/** Rent + network fees for the create, on top of the dev buy and pump.fun's 1% fee on it. */
const CREATE_OVERHEAD_SOL = 0.05;
/** ipfs.io now serves a notice page instead of files, so links use a gateway that serves them. */
const GATEWAY = (process.env.IPFS_GATEWAY ?? "https://gateway.pinata.cloud/ipfs").replace(/\/$/, "");
const MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
// --------------------------------------------------------------------------------------

const ROOT = join(import.meta.dirname, "..");
const STATE_FILE = join(import.meta.dirname, ".launch-state.json");
const SEND = process.argv.includes("--send");

const fail = (msg: string): never => {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
};
const step = (msg: string) => console.log(`• ${msg}`);

function loadKeypair(path: string, what: string): Keypair {
  if (!existsSync(path)) fail(`${what} keypair not found at ${path}`);
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]));
  } catch {
    return fail(`${what} keypair at ${path} is not a JSON byte array`);
  }
}

async function pinataUpload(jwt: string, file: Blob, name: string): Promise<string> {
  const form = new FormData();
  form.append("network", "public");
  form.append("file", file, name);
  const res = await fetch("https://uploads.pinata.cloud/v3/files", { method: "POST", headers: { Authorization: `Bearer ${jwt}` }, body: form });
  if (!res.ok) fail(`Pinata upload of ${name} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  const cid = ((await res.json()) as { data?: { cid?: string } }).data?.cid;
  if (!cid) fail(`Pinata returned no CID for ${name}`);
  const url = `${GATEWAY}/${cid}`;
  // The link must actually serve the file: pump.fun and wallets read it from here.
  const check = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!check?.ok) fail(`${name} uploaded (CID ${cid}) but ${url} doesn't serve it (HTTP ${check?.status ?? "timeout"}); try another IPFS_GATEWAY`);
  return url;
}

async function metadataUri(): Promise<string> {
  const image = process.env.TOKEN_IMAGE ?? join(homedir(), "Downloads/deskdotsol-logo/x-profile-1000.png");
  if (existsSync(STATE_FILE)) {
    const s = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { uri?: string; token?: unknown };
    if (s.uri?.startsWith(`${GATEWAY}/`) && JSON.stringify(s.token) === JSON.stringify(TOKEN)) {
      step(`metadata already uploaded: ${s.uri}`);
      return s.uri;
    }
  }
  const jwt = process.env.PINATA_JWT ?? fail("PINATA_JWT is not set (needed once, to upload the image and metadata)");
  if (!existsSync(image)) fail(`token image not found at ${image}`);
  step(`uploading image ${basename(image)} to IPFS…`);
  const imageUrl = await pinataUpload(jwt, new Blob([readFileSync(image)], { type: "image/png" }), basename(image));
  step(`image: ${imageUrl}`);
  const meta = { ...TOKEN, image: imageUrl, showName: true };
  const uri = await pinataUpload(jwt, new Blob([JSON.stringify(meta)], { type: "application/json" }), "metadata.json");
  step(`metadata: ${uri}`);
  writeFileSync(STATE_FILE, JSON.stringify({ uri, image: imageUrl, token: TOKEN, at: new Date().toISOString() }, null, 2));
  return uri;
}

async function main() {
  console.log(`\n$${TOKEN.symbol} launch — ${SEND ? "LIVE (mainnet)" : "dry run (simulate only)"}\n`);

  // 1. Keys and amounts
  const mint = loadKeypair(process.env.MINT_KEYPAIR ?? join(ROOT, "keys", `${EXPECTED_MINT}.json`), "mint");
  if (mint.publicKey.toBase58() !== EXPECTED_MINT) fail(`mint keypair is ${mint.publicKey.toBase58()}, expected ${EXPECTED_MINT}`);
  const wallet = loadKeypair(process.env.LAUNCH_WALLET ?? join(ROOT, "keys", "launch-wallet.json"), "launch wallet");
  if (wallet.publicKey.equals(mint.publicKey)) fail("launch wallet and mint are the same key");
  const devBuy = Number(process.env.DEV_BUY_SOL ?? 10);
  if (!(devBuy >= 0)) fail(`DEV_BUY_SOL must be a number >= 0, got ${process.env.DEV_BUY_SOL}`);
  step(`mint:        ${mint.publicKey.toBase58()}`);
  step(`creator:     ${wallet.publicKey.toBase58()}`);
  step(`dev buy:     ${devBuy} SOL`);

  // 2. Chain checks: really mainnet, mint unused, enough SOL
  const rpc = process.env.MAINNET_RPC_URL ?? fail("MAINNET_RPC_URL is not set (RPC_URL in .env is devnet and is ignored here)");
  const conn = new Connection(rpc, "confirmed");
  if ((await conn.getGenesisHash()) !== MAINNET_GENESIS) fail("MAINNET_RPC_URL does not point at Solana mainnet");
  if (await conn.getAccountInfo(mint.publicKey)) fail(`mint ${EXPECTED_MINT} already exists on mainnet: it has been launched (or taken)`);
  const balance = (await conn.getBalance(wallet.publicKey)) / LAMPORTS_PER_SOL;
  const need = devBuy * 1.01 + CREATE_OVERHEAD_SOL;
  step(`balance:     ${balance.toFixed(4)} SOL (need about ${need.toFixed(4)})`);
  if (balance < need) fail(`launch wallet needs about ${need.toFixed(4)} SOL, has ${balance.toFixed(4)}`);

  // 3. Metadata on IPFS
  const uri = await metadataUri();

  // 4. PumpPortal builds the create (+ dev buy) transaction; we sign it locally
  step("requesting create transaction from PumpPortal…");
  const res = await fetch("https://pumpportal.fun/api/trade-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      publicKey: wallet.publicKey.toBase58(),
      action: "create",
      tokenMetadata: { name: TOKEN.name, symbol: TOKEN.symbol, uri },
      mint: mint.publicKey.toBase58(), // public key only; the secret stays here
      denominatedInSol: "true",
      amount: devBuy,
      slippage: SLIPPAGE_PCT,
      priorityFee: PRIORITY_FEE_SOL,
      pool: "pump",
    }),
  });
  if (res.status !== 200) fail(`PumpPortal: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  const tx = VersionedTransaction.deserialize(new Uint8Array(await res.arrayBuffer()));
  tx.sign([mint, wallet]);

  // 5. Simulate (always), then send only with --send
  const sim = await conn.simulateTransaction(tx, { sigVerify: true });
  if (sim.value.err) {
    console.error((sim.value.logs ?? []).slice(-15).join("\n"));
    fail(`simulation failed: ${JSON.stringify(sim.value.err)}`);
  }
  step(`simulation OK (${sim.value.unitsConsumed ?? "?"} compute units)`);

  if (!SEND) {
    console.log(`\n✓ Dry run passed. Nothing was sent. To launch for real:\n  pnpm tsx scripts/launch-token.ts --send\n`);
    return;
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\nThis launches ${TOKEN.name} ($${TOKEN.symbol}) on MAINNET and spends ~${need.toFixed(2)} SOL. It cannot be undone.\nType LAUNCH to continue: `);
  rl.close();
  if (answer.trim() !== "LAUNCH") fail("cancelled; nothing was sent");

  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 5 });
  step(`sent: https://solscan.io/tx/${sig}`);
  // PumpPortal picked the blockhash, so poll the signature (~90 s, a blockhash's lifetime).
  for (let i = 0; ; i++) {
    const st = (await conn.getSignatureStatuses([sig])).value[0];
    if (st?.err) fail(`transaction failed on-chain: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") break;
    if (i >= 45) fail(`not confirmed after 90 s; check https://solscan.io/tx/${sig} before retrying`);
    await new Promise((r) => setTimeout(r, 2_000));
  }
  console.log(`\n✓ $${TOKEN.symbol} is live: https://pump.fun/coin/${EXPECTED_MINT}\n`);
}

await main();
