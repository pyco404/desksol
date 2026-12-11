/**
 * Everything the routes touch, behind one object so tests can swap any of it.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { config as loadDotenv } from "dotenv";
import { Redis } from "ioredis";
import { address, createKeyPairFromBytes, createSolanaRpc, getAddressFromPublicKey, type Address } from "@solana/kit";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { createDb, type Db } from "@desk/db";
import { router, sim as simClient } from "@desk/sdk";
import { MUSDC_MINT_DEVNET, PMAMM_PROGRAM_ID } from "@desk/shared";
import { configurePhoenixCache, PhoenixClient, PmAmmVenue, redisPhoenixStore, SimClient, type SimMarketState } from "@desk/venues";
type MarketAccount = Awaited<ReturnType<PmAmmVenue["fetchMarket"]>>;
import { PriceBook } from "./prices.js";

loadDotenv({ path: join(import.meta.dirname, "..", "..", "..", ".env"), quiet: true });

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

export interface Config {
  routerProgram: Address;
  simProgram: Address;
  mint: Address;
  /** pm-AMM market authority (the resolver key); gets half the swap fee. */
  marketCreator: Address;
  /** ISO country codes refused at /trades/build (PRD §8). */
  blockedCountries: Set<string>;
  /** Price-relay key. Co-signs the price post at the front of each open (it can only post prices). */
  oracle: { keyPair: Awaited<ReturnType<typeof createKeyPairFromBytes>>; address: Address } | null;
  /**
   * v2: the market creator (resolver key). Signs only `/refunded/prepare` (touch market +
   * its seed + `set_touch_market`) and the one-time symbol lookup table. Null = prepare off.
   */
  /** S3: the vault keeper; null = touch markets are always seeded by the creator. */
  keeper: { keyPair: Awaited<ReturnType<typeof createKeyPairFromBytes>>; address: Address } | null;
  creator: { keyPair: Awaited<ReturnType<typeof createKeyPairFromBytes>>; address: Address; web3: Keypair } | null;
}

/** v2 extras the hour routes use. */
export interface HourDeps {
  /** pm-AMM client with the creator as authority (touch markets). Null when no creator key. */
  pmCreator: PmAmmVenue | null;
  phx: Pick<PhoenixClient, "markets">;
}

/** Reads that hit the chain, with short caches where a poll would otherwise hammer the RPC. */
export interface Chain {
  rpc: ReturnType<typeof createSolanaRpc>;
  pmMarket(market: string): Promise<MarketAccount | null>;
  eventTrade(pda: string): Promise<router.EventTrade | null>;
  usdcBalance(owner: string): Promise<bigint>;
  /** Entry price of an open sim position; null when closed or missing. */
  entryPrice(position: string): Promise<number | null>;
  /** Every sim market (Trade tab, PRD V8.3), cached a few seconds. */
  simMarkets(): Promise<SimMarketState[]>;
  /** Sim vault balance not reserved for open positions (caps a new position's max profit). */
  simVaultFree(): Promise<bigint>;
  /** An open sim position, or null once closed. */
  simPosition(position: string): ReturnType<SimClient["fetchPosition"]>;
}

export interface Deps {
  db: Db;
  redis: Pick<Redis, "get" | "set" | "del" | "ping">;
  prices: Pick<PriceBook, "get" | "ageS" | "ensureFresh">;
  chain: Chain;
  config: Config;
  now: () => Date;
  hours?: HourDeps;
}

function cached<T>(ttlMs: number, load: (key: string) => Promise<T>) {
  const m = new Map<string, { at: number; v: Promise<T> }>();
  return (key: string) => {
    const hit = m.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.v;
    const v = load(key).catch((e) => {
      m.delete(key);
      throw e;
    });
    m.set(key, { at: Date.now(), v });
    return v;
  };
}

/** KEY_<ROLE> (JSON byte array) in hosted envs, KEYS_DIR/<role>.json locally. */
export function roleBytes(role: string): Uint8Array | null {
  const file = join(import.meta.dirname, "..", "..", "..", process.env.KEYS_DIR ?? "keys", `${role}.json`);
  const raw = process.env[`KEY_${role.toUpperCase()}`] ?? (existsSync(file) ? readFileSync(file, "utf8") : null);
  return raw ? Uint8Array.from(JSON.parse(raw) as number[]) : null;
}

async function loadOracle(): Promise<Config["oracle"]> {
  const bytes = roleBytes("oracle");
  if (!bytes) return null;
  const keyPair = await createKeyPairFromBytes(bytes);
  return { keyPair, address: await getAddressFromPublicKey(keyPair.publicKey) };
}

/** The vault keeper (worker key). Signs the vault's touch-market seed (S3). */
async function loadKeeper(): Promise<Config["oracle"]> {
  const bytes = roleBytes("keeper");
  if (!bytes) return null;
  const keyPair = await createKeyPairFromBytes(bytes);
  return { keyPair, address: await getAddressFromPublicKey(keyPair.publicKey) };
}

async function loadCreator(): Promise<Config["creator"]> {
  const bytes = roleBytes("resolver");
  if (!bytes) return null;
  const keyPair = await createKeyPairFromBytes(bytes);
  return { keyPair, address: await getAddressFromPublicKey(keyPair.publicKey), web3: Keypair.fromSecretKey(bytes) };
}

export async function createDeps(): Promise<Deps & { close: () => Promise<void> }> {
  const rpcUrl = process.env.RPC_URL ?? "https://api.devnet.solana.com";
  const conn = new Connection(rpcUrl, "confirmed");
  const rpc = createSolanaRpc(rpcUrl);
  const mint = process.env.MUSDC_MINT ?? MUSDC_MINT_DEVNET;
  const sim = new SimClient(conn, new PublicKey(required("DESK_PERP_SIM_PROGRAM_ID")), Keypair.generate());
  const pm = new PmAmmVenue({ rpcUrl, programId: PMAMM_PROGRAM_ID, collateralMint: mint });
  const { db, close: closeDb } = createDb();
  const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 2 });
  configurePhoenixCache(redisPhoenixStore(redis));
  const phx = new PhoenixClient();
  const prices = new PriceBook(sim, phx);
  const creator = await loadCreator();

  const routerProgram = address(required("DESK_ROUTER_PROGRAM_ID"));
  // Market creator, sim program and mint come from the router's own Config: the program
  // rejects anything else, so reading them from chain can't drift.
  const [configPda] = await router.findConfigPda({ programAddress: routerProgram }).catch(() => [undefined]);
  const routerConfig = configPda ? (await router.fetchConfig(rpc, configPda)).data : null;
  if (!routerConfig) throw new Error("router Config not found; run scripts/router-bootstrap.ts");
  const chain: Chain = {
    rpc,
    pmMarket: cached(3_000, async (m) => pm.fetchMarket(new PublicKey(m)).catch(() => null)),
    eventTrade: cached(2_000, async (pda) => {
      const a = await router.fetchMaybeEventTrade(rpc, address(pda));
      return a.exists ? a.data : null;
    }),
    // Entry never changes while a position is open, so the cache can be long.
    entryPrice: cached(60_000, async (pos) => {
      const a = await simClient.fetchMaybeSimPosition(rpc, address(pos)).catch(() => null);
      return a?.exists ? Number(a.data.entryPriceE8) / 1e8 : null;
    }),
    simMarkets: (() => {
      const get = cached(5_000, () => sim.fetchMarkets());
      return () => get("all");
    })(),
    simVaultFree: (() => {
      const get = cached(5_000, async () => {
        const [cfg, bal] = await Promise.all([sim.fetchConfig(), conn.getTokenAccountBalance(sim.vault, "confirmed")]);
        const locked = cfg ? BigInt(cfg.locked.toString()) : 0n;
        const amount = BigInt(bal.value.amount);
        return amount > locked ? amount - locked : 0n;
      });
      return () => get("free");
    })(),
    simPosition: (pos) => sim.fetchPosition(new PublicKey(pos)),
    usdcBalance: async (owner) => {
      const r = await conn.getParsedTokenAccountsByOwner(new PublicKey(owner), { mint: new PublicKey(mint) });
      return r.value.reduce((s, a) => s + BigInt(a.account.data.parsed.info.tokenAmount.amount as string), 0n);
    },
  };

  return {
    db,
    redis,
    prices,
    chain,
    config: {
      routerProgram,
      simProgram: routerConfig.simProgram,
      mint: routerConfig.mint,
      marketCreator: routerConfig.marketCreator,
      oracle: await loadOracle(),
      keeper: await loadKeeper(),
      creator,
      blockedCountries: new Set((process.env.BLOCKED_COUNTRIES ?? "US,GB,CA").split(",").map((c) => c.trim().toUpperCase())),
    },
    now: () => new Date(),
    hours: {
      pmCreator: creator ? new PmAmmVenue({ rpcUrl, programId: PMAMM_PROGRAM_ID, collateralMint: mint, authority: creator.web3 }) : null,
      phx,
    },
    close: async () => {
      redis.disconnect();
      await closeDb();
    },
  };
}
