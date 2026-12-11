/**
 * price-relay (devnet). Posts the Phoenix mainnet mark price of every active sim market
 * on-chain via `post_prices`, signed by the oracle key. Each entry carries Phoenix's
 * stats timestamp and the mainnet slot observed in the same round, as public evidence.
 *
 *   tsx src/price-relay.ts          # loop forever
 *   tsx src/price-relay.ts --once   # one round
 */
import type { PublicKey } from "@solana/web3.js";
import { MAX_PRICE_AGE_S } from "@desk/shared";
import { Redis } from "ioredis";
import { configurePhoenixCache, PhoenixClient, redisPhoenixStore, toPriceE8, type RelayEntry } from "@desk/venues";
import { chunk, connect, loadRole, log, sendTx, simClient, sleep } from "./lib/chain.js";

/** Post often enough that a price is never older than MAX_PRICE_AGE_S (60 s) on-chain. */
const INTERVAL_MS = Number(process.env.PRICE_RELAY_INTERVAL_MS ?? 20_000);
/** Each entry adds 56 bytes (32 account + 24 data); 18 hit 1,296 raw bytes on devnet, over the
 *  1,232 limit. 15 leaves margin. (An address lookup table would allow ~40.) */
const MARKETS_PER_TX = 15;
const MARKET_REFRESH_MS = 5 * 60_000;

// Lazy: the serverless tick imports this module; keys load on first use.
let io: { conn: ReturnType<typeof connect>; oracle: ReturnType<typeof loadRole>; sim: ReturnType<typeof simClient>; phx: PhoenixClient } | null = null;
function relayIo() {
  if (!io) {
    const conn = connect();
    const oracle = loadRole("oracle");
    const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 2, lazyConnect: true });
    configurePhoenixCache(redisPhoenixStore(redis));
    io = { conn, oracle, sim: simClient(conn, oracle), phx: new PhoenixClient() };
  }
  return io;
}

let markets: { symbol: string; address: PublicKey; lastTs: number }[] = [];
let marketsLoadedAt = 0;

async function refreshMarkets() {
  const { sim } = relayIo();
  const all = await sim.fetchMarkets();
  markets = all
    .filter((m) => m.active && m.priceSource === "relay")
    .map((m) => ({ symbol: m.symbol, address: m.address, lastTs: m.relayPublishTs }));
  marketsLoadedAt = Date.now();
}

export async function relayRound(): Promise<{ posted: number; txs: string[] }> {
  const { conn, oracle, sim, phx } = relayIo();
  if (Date.now() - marketsLoadedAt > MARKET_REFRESH_MS) await refreshMarkets();
  if (!markets.length) return { posted: 0, txs: [] };

  const [stats, observed] = await Promise.all([phx.latestStats(), phx.markPrice(markets[0]!.symbol)]);
  const bySymbol = new Map(stats.map((s) => [s.symbol, s]));
  const entries: (RelayEntry & { i: number })[] = [];
  markets.forEach((m, i) => {
    const s = bySymbol.get(m.symbol);
    if (!s || !(s.mark_price > 0)) return;
    const publishTs = Math.floor(Number(s.timestamp_ms) / 1000);
    if (publishTs <= m.lastTs) return; // nothing new
    entries.push({ i, market: m.address, priceE8: toPriceE8(s.mark_price), publishTs, sourceSlot: BigInt(observed.slot) });
  });

  // Batches are independent: one that fails (e.g. its blockhash expired before landing) is
  // retried once with a fresh blockhash and never sinks the others. A retry that double-lands
  // is harmless: the program skips a post that isn't newer than what it has.
  const txs: string[] = [];
  const failed: string[] = [];
  let posted = 0;
  for (const batch of chunk(entries, MARKETS_PER_TX)) {
    const ix = await sim.postPrices(oracle.publicKey, batch);
    let sig: string | null = null;
    for (let attempt = 0; attempt < 2 && !sig; attempt++) {
      try {
        sig = await sendTx(conn, [ix], [oracle], { cuLimit: 60_000, cuPriceMicroLamports: 1_000 });
      } catch (e) {
        if (attempt === 1) failed.push(`${batch.map((b) => markets[b.i]!.symbol).join(",")}: ${(e as Error).message.slice(0, 160)}`);
      }
    }
    if (!sig) continue;
    txs.push(sig);
    posted += batch.length;
    for (const e of batch) markets[e.i]!.lastTs = e.publishTs;
  }
  if (failed.length) throw new Error(`price-relay: ${failed.length} batch(es) failed twice (${posted} posted): ${failed.join(" | ")}`);
  return { posted, txs };
}

async function main() {
  const once = process.argv.includes("--once");
  log("price-relay", "start", { oracle: relayIo().oracle.publicKey.toBase58(), intervalMs: INTERVAL_MS, maxAgeS: MAX_PRICE_AGE_S });
  for (;;) {
    const t0 = Date.now();
    try {
      const r = await relayRound();
      log("price-relay", "round", { posted: r.posted, txs: r.txs.length, ms: Date.now() - t0 });
    } catch (e) {
      log("price-relay", "round failed", { error: (e as Error).message });
    }
    if (once) return;
    await sleep(Math.max(0, INTERVAL_MS - (Date.now() - t0)));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    () => process.exit(0),
    (e) => {
      log("price-relay", "fatal", { error: (e as Error).message });
      process.exit(1);
    },
  );
}
