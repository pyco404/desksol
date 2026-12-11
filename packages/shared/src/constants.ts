/** On-chain addresses and protocol constants. Program IDs we deploy come from env. */

export const CLUSTERS = ["devnet", "mainnet-beta"] as const;
export type Cluster = (typeof CLUSTERS)[number];

/** Predict pm-AMM. Same ID on devnet and mainnet (PRD R3). */
export const PMAMM_PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
/** pm-AMM fee on the USDC leg, in bps (split 50/50 with the market creator). */
export const PMAMM_FEE_BPS = 200;
/** pm-AMM markets must last at least this long (PRD R4). */
export const PMAMM_MIN_MARKET_DURATION_S = 300;

/** Predict mock USDC on devnet. Both legs settle in it on devnet. */
export const MUSDC_MINT_DEVNET = "5vy1NV2ffjn7ZSuCD727tNusJQo7NhQgsRgJnQ5ZqKzk";
export const MUSDC_DECIMALS = 6;
export const MUSDC_FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
/** The faucet pays 1,000 mUSDC once per hour per wallet. */
export const MUSDC_FAUCET_AMOUNT = 1_000;
export const MUSDC_FAUCET_COOLDOWN_S = 3_600;

export const USDC_UNIT = 10n ** BigInt(MUSDC_DECIMALS);

export const PHOENIX_API_URL = "https://perp-api.phoenix.trade";
export const PYTH_HERMES_URL = "https://hermes.pyth.network";
export const PYTH_BENCHMARKS_URL = "https://benchmarks.pyth.network";

/** Max legacy/v0 transaction size in bytes. */
export const TX_SIZE_LIMIT = 1232;

/** Risk caps (PRD §2.5). */
export const CAPS = {
  /** Per-trade max loss on devnet, in USD (mUSDC). */
  maxLossPerTradeUsd: 250,
  maxLossPresetsUsd: [10, 25, 50, 100] as const,
  minMaxLossUsd: 5,
} as const;

/** Quote engine defaults (PRD §2.2, §2.3, §5.3). */
export const QUOTE_DEFAULTS = {
  /** Liquidation distance must exceed k × expected move. */
  k: 1.5,
  /** Share of max loss spent on protection premium. */
  premiumShare: 0.2,
  minPremiumShare: 0.15,
  maxPremiumShare: 0.25,
  /** Quotes expire after this many seconds. */
  quoteTtlS: 15,
} as const;

/** Window defaults (PRD §5.5). */
export const WINDOW_DEFAULTS = {
  openBeforeEventS: 24 * 3_600,
  closeAfterSessionOpenS: 30 * 60,
  /** pm-AMM market endTs = window_close + this buffer. */
  pmEndBufferS: 15 * 60,
  /** force_close becomes permissionless after window_close + grace. */
  forceCloseGraceS: 30 * 60,
  /** Protection markets are created this long before the event. */
  marketCreateLeadS: 48 * 3_600,
} as const;

/** Stocks flow, test tokens (PRD-stocks §3.1). Env overrides: SPOT_SPREAD_BPS, SPOT_MAX_USD. */
export const SPOT_DEFAULTS = {
  programId: "sMu8U4xut6BpfxmHRt9L1hD9BRv5aKgevS5AerFrCbC",
  /** Spread in session / off-hours (weekend mark is Phoenix-internal, R7). */
  spreadSessionBps: 30,
  spreadOffhoursBps: 80,
  /** Per-wallet cap on net USD bought, all symbols. */
  maxWalletUsd: 1_000,
  /** Per-symbol cap on tokens outstanding × mark: the issuer's price risk. */
  maxOutstandingUsd: 10_000,
  /** The relayed mark must be at most this old at fill. */
  maxPriceAgeS: 30,
  /** Buy sheet presets and custom range, USD. */
  presetsUsd: [20, 50, 100] as const,
  minUsd: 5,
  maxUsd: 1_000,
  /** Reserve seed per symbol above liability, so a price rise doesn't break I4 at once. */
  reserveSeedUsd: 5,
} as const;

/** Holder vault (PRD-stocks §3.2). Env overrides: VAULT_SHORT_LEV, VAULT_BUFFER_BPS, VAULT_MAX_USD. */
export const VAULT_DEFAULTS = {
  programId: "EQm6QCiX1zHDhvDpx52Q9HZRdeDe1tgiqTv5h85Qoza7",
  /** Hedge short leverage, bps of 1x. */
  shortLevBps: 20_000,
  /** USDC buffer the keeper keeps per vault, bps of deposited tokens' value (seeded by the desk). */
  bufferBps: 6_000,
  /** Per-symbol cap on deposited tokens' value, USD. */
  maxTokensUsd: 5_000,
  maxPriceAgeS: 30,
  /** One funding post may move at most this share of the short's notional. */
  maxFundingBps: 10,
  /** I5: rebalance when the short's size in tokens drifts more than this from the tokens held. */
  rebalanceDriftBps: 200,
  /** Re-open the short (fresh margin) once price has moved this far against it (2× lev liquidates near +45%). */
  marginResetBps: 2_500,
  /** Post funding at most this often per vault. */
  fundingEveryS: 3_600,
  /** Withdraw / deposit slippage on NAV. */
  slippageBps: 100,
} as const;

/**
 * S4 (PRD-stocks §2.3): paying a refunded trade with held tokens of another symbol. At most
 * (1 − haircut) of the holding's value can pay. Env override: none (devnet constants).
 */
export const COLLATERAL_HAIRCUT_BPS = {
  /** ETFs and mega caps. */
  core: 2_000,
  otherEquity: 3_000,
  commodities: 2_000,
  fx: 1_000,
} as const;
export const CORE_EQUITIES = new Set(["SPY", "QQQ", "IWM", "DIA", "NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "BRKB"]);
export function collateralHaircutBps(symbol: string, assetClass: string): number {
  if (assetClass === "fx") return COLLATERAL_HAIRCUT_BPS.fx;
  if (assetClass === "commodities") return COLLATERAL_HAIRCUT_BPS.commodities;
  return CORE_EQUITIES.has(symbol) ? COLLATERAL_HAIRCUT_BPS.core : COLLATERAL_HAIRCUT_BPS.otherEquity;
}

/** A price older than this pauses trading on the moment. */
export const MAX_PRICE_AGE_S = 60;

/** Protection markets (PRD §2.2, B3, §5.5 market-creator). */
export const PROTECTION_DEFAULTS = {
  /** Gap threshold = this × the moment's expected move. */
  thresholdMultiple: 1,
  /** YES opening price: P(one-sided gap ≥ median |move|) ≈ 25%. */
  initialPriceBps: 2_500,
  /** Seed per market (B3: keeps a $50 premium under 10% impact). */
  seedUsd: 5_000,
  /** Slippage allowed between quote and execution on the YES buy. */
  slippageBps: 100,
} as const;

/** No new trades in the last stretch of a window, so the keeper isn't racing opens. */
export const TRADING_CUTOFF_BEFORE_CLOSE_S = 10 * 60;

/** v2 hours (PRD v2 §3, §6.4). On-chain values live in the router's HourConfig PDA. */
export const HOUR_DEFAULTS = {
  /** `take_hour` refused from end − this (the API stops quoting a little earlier). */
  hourlyCutoffS: 180,
  /** Refunded trades refused from end − this (the touch market keeps ≥ 300 s, R13). */
  refundCutoffS: Number(process.env.REFUND_CUTOFF_S ?? 600),
  /** Refunded trades close by end − this, inside the touch window (I2). */
  refundCloseLeadS: 120,
  /** Our pm-AMM liquidity leaves at end − this (acts as the trading cutoff, §3.1.4). */
  lpWithdrawLeadS: 120,
  maxHourAmountUsd: 250,
  hourlyAmountPresetsUsd: [5, 10, 20, 50] as const,
  refundedAmountPresetsUsd: [20, 50, 100] as const,
} as const;

/**
 * Refund-level distance per symbol, bps of the hour's open (PRD v2 §3.2.2). Off-hours the
 * worker caps it at 0.8 × the session bound so the level can still be touched.
 */
export const REFUND_DISTANCE_BPS: Record<string, number> = {
  NVDA: 400,
  TSLA: 500,
  MU: 500,
  SKHY: 600,
  GOLD: 250,
  WTIOIL: 350,
  USDJPY: 60,
};
export const DEFAULT_REFUND_DISTANCE_BPS = 400;

/**
 * Typical one-hour move (σ, bps) per symbol during the session, for the touch-market prior
 * only (the pool reprices with trades). Closed sessions use CLOSED_SIGMA_FACTOR of it.
 */
export const HOURLY_SIGMA_BPS: Record<string, number> = {
  NVDA: 110,
  TSLA: 150,
  MU: 140,
  SKHY: 150,
  GOLD: 30,
  WTIOIL: 60,
  USDJPY: 12,
};
export const DEFAULT_HOURLY_SIGMA_BPS = 100;
export const CLOSED_SIGMA_FACTOR = 0.3;

export const REFUND_DEFAULTS = {
  /** Refund size R as a share of margin, bps (§3.2.3 step 3). */
  refundShareBps: 6_000,
  /** Refuse when the level is within mm + this of entry (§3.2.3 step 1). */
  epsBps: 10,
  /** Touch-market seed (§3.2.6). */
  seedUsd: 50,
} as const;

/**
 * Refund windows (PRD V8): a refunded trade from the Trade tab lives in a window that starts
 * this many seconds after the current UTC hour (so it never shares an Hourly book's address
 * or id) and lasts `lenS`. Created on demand by the first refunded trade on that symbol.
 */
export const REFUND_WINDOW = { offsetS: 60, lenS: Number(process.env.REFUND_WINDOW_S ?? 4 * 3_600) } as const;
/** Windows start every REFUND_WINDOW_ALIGN_S (default hourly; tests use 300 for short windows). */
const REFUND_ALIGN_S = Number(process.env.REFUND_WINDOW_ALIGN_S ?? 3_600);
export const refundWindowStart = (nowS: number): number => Math.floor(nowS / REFUND_ALIGN_S) * REFUND_ALIGN_S + REFUND_WINDOW.offsetS;

/** Hourly Up/Down markets are paused by default (PRD V8); HOURLY_UPDOWN=true turns them back on. */
export const hourlyUpdownOn = (env = process.env.HOURLY_UPDOWN): boolean => env === "true";

/** The API stops quoting Hourly this long before end_ts, so a signed tx still lands before the router's cutoff. */
export const HOURLY_QUOTE_CUTOFF_S = HOUR_DEFAULTS.hourlyCutoffS + 30;

/** Symbols with an Hourly market every hour (override with HOURLY_SYMBOLS). PRD v2 §3.3. */
export const DEFAULT_HOURLY_SYMBOLS = ["NVDA", "GOLD", "SKHY"] as const;
export const hourlySymbols = (env = process.env.HOURLY_SYMBOLS): string[] =>
  (env ?? DEFAULT_HOURLY_SYMBOLS.join(",")).split(",").map((s) => s.trim()).filter(Boolean);
