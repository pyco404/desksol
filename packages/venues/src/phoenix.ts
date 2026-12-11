import { PHOENIX_API_URL, type AssetClass, type PhoenixCalendar } from "@desk/shared";
import { phoenixGet, type CachePolicy } from "./phoenix-cache.js";
export { configurePhoenixCache, phoenixGet, redisPhoenixStore, resetPhoenixCache, type CachePolicy, type PhoenixCacheStore } from "./phoenix-cache.js";
export type { AssetClass };

/** Subset of `GET /v1/view/exchange/markets` that desk.sol reads. */
export interface PhoenixMarket {
  symbol: string;
  marketStatus: string;
  marketPubkey: string;
  takerFee: number;
  tickSize?: number;
  isolatedOnly: boolean;
  leverageTiers: { maxLeverage: number; maxSizeBaseLots: number }[];
  riskFactors: { maintenanceBps: number };
  metadata: {
    name: string;
    assetClass: string | null;
    /** e.g. ["etf"], ["fx"]. FX markets carry assetClass null and ["fx"] here. */
    classifications?: string[];
    calendar?: { id: string; calendarUri: string; nextMarketTransitionUtc?: string };
    earningsDatesV2?: { date: string; time: string }[];
  };
}

export interface PhoenixStat {
  symbol: string;
  timestamp_ms: string;
  mark_price: number;
  oracle_price: number;
  /** Funding per hour as a fraction of notional; + = longs pay shorts (read 2026-12-06). */
  current_funding_rate?: number;
  annualized_funding_rate?: number;
}

/** The sim market parameters desk.sol mirrors from one Phoenix market. */
export interface MirroredParams {
  symbol: string;
  maxLeverageBps: number;
  /** Maintenance margin as bps of notional. */
  mmBps: number;
  /** Phoenix taker fee rounded UP to whole bps, so max-loss quotes never under-count fees. */
  takerFeeBps: number;
}

/** desk.sol's asset classes. Phoenix tags equities and ETFs "equities", commodities
 *  "commodities", and FX with assetClass null plus classifications ["fx"] (read 2026-12-05). */
export const LISTED_ASSET_CLASSES = new Set<AssetClass>(["equities", "commodities", "fx"]);

export function assetClassOf(m: PhoenixMarket): AssetClass | null {
  const c = m.metadata.assetClass;
  if (c === "equities" || c === "commodities") return c;
  if (c == null && (m.metadata.classifications ?? []).includes("fx")) return "fx";
  return null;
}

/**
 * Phoenix expresses maintenance as a fraction of initial margin (`maintenanceBps`,
 * e.g. 5_000 = 50%), and initial margin at max leverage is 1/maxLeverage of notional.
 * So maintenance as bps of notional is `maintenanceBps / maxLeverage`
 * (NVDA: 5_000 / 20 = 250 bps = 2.5%).
 */
export function mirrorParams(m: PhoenixMarket): MirroredParams {
  const tier = m.leverageTiers[0];
  if (!tier || !(tier.maxLeverage >= 1)) throw new Error(`${m.symbol}: no leverage tier`);
  const maxLeverageBps = Math.round(tier.maxLeverage * 10_000);
  const mmBps = Math.ceil(m.riskFactors.maintenanceBps / tier.maxLeverage);
  const takerFeeBps = Math.ceil(m.takerFee * 10_000 - 1e-9);
  // The sim rejects markets where a max-leverage position would be born liquidatable.
  if (mmBps * maxLeverageBps >= 10_000 * 10_000) throw new Error(`${m.symbol}: mm >= initial margin`);
  return { symbol: m.symbol, maxLeverageBps, mmBps, takerFeeBps };
}

export function isListed(m: PhoenixMarket): boolean {
  const c = assetClassOf(m);
  return m.marketStatus === "active" && c !== null && LISTED_ASSET_CLASSES.has(c);
}

/** Market listings change rarely; a 6 h fallback keeps sessions and calendars working through an outage. */
const MARKETS_POLICY: CachePolicy = { freshMs: 60_000, keepMs: 6 * 3_600_000 };
/** Prices carry their own timestamps (checked on-chain against MAX_PRICE_AGE_S), so a stale
 *  copy can't pass for a fresh price: it only spares Phoenix the duplicate reads. */
const PRICE_POLICY: CachePolicy = { freshMs: 3_000, keepMs: 10 * 60_000 };

/** Keyless Phoenix REST reader (mainnet). Reads go through the shared cache (phoenix-cache.ts). */
export class PhoenixClient {
  constructor(private readonly baseUrl = PHOENIX_API_URL) {}

  private get<T>(path: string, policy: CachePolicy): Promise<T> {
    return phoenixGet<T>(this.baseUrl, path, policy);
  }

  markets(): Promise<PhoenixMarket[]> {
    return this.get<PhoenixMarket[]>("/v1/view/exchange/markets", MARKETS_POLICY);
  }

  async latestStats(): Promise<PhoenixStat[]> {
    return (await this.get<{ markets: PhoenixStat[] }>("/v1/markets/stats/latest", PRICE_POLICY)).markets;
  }

  /** Mark price plus the mainnet slot it was read at. */
  async markPrice(symbol: string): Promise<{ price: number; slot: number }> {
    const r = await this.get<{ markPrice: { price: number; slot: number } }>(
      `/v1/market/${encodeURIComponent(symbol)}/mark-price`,
      PRICE_POLICY,
    );
    return r.markPrice;
  }
}

/** Decimal USD price -> 8-dp integer, exact for prices with <= 8 decimals. */
export function toPriceE8(price: number): bigint {
  if (!Number.isFinite(price) || price <= 0) throw new RangeError(`bad price ${price}`);
  const [w = "0", f = ""] = price.toFixed(8).split(".");
  return BigInt(w) * 100_000_000n + BigInt(f.padEnd(8, "0").slice(0, 8));
}

const calendarCache = new Map<string, { at: number; cal: PhoenixCalendar }>();
const CALENDAR_TTL_MS = 6 * 3_600_000;

/** A Phoenix session calendar (`metadata.calendar.calendarUri`), cached for 6 h. */
export async function fetchPhoenixCalendar(uri: string, fetchImpl: typeof fetch = fetch): Promise<PhoenixCalendar> {
  const hit = calendarCache.get(uri);
  if (hit && Date.now() - hit.at < CALENDAR_TTL_MS) return hit.cal;
  const res = await fetchImpl(uri, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`calendar ${uri}: HTTP ${res.status}`);
  const cal = (await res.json()) as PhoenixCalendar;
  calendarCache.set(uri, { at: Date.now(), cal });
  return cal;
}
