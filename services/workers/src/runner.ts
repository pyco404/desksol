/**
 * The worker process (PRD §5.5): settlement jobs every TICK_S, calendar-sync hourly,
 * invariant report to Redis for the API's /invariants. One instance per environment.
 *
 *   tsx src/runner.ts            loop
 *   tsx src/runner.ts --once     one pass (scripts, cron)
 */
import * as Sentry from "@sentry/node";
import { and, isNull, lte } from "@desk/db";
import { Redis } from "ioredis";
import { address } from "@solana/kit";
import { createDb, protectionMarkets } from "@desk/db";
import { router } from "@desk/sdk";
import { hourlyUpdownOn, PMAMM_PROGRAM_ID, PROTECTION_DEFAULTS } from "@desk/shared";
import { configurePhoenixCache, PmAmmVenue, redisPhoenixStore } from "@desk/venues";
import { runCalendarSync } from "./calendar-sync.js";
import { connect, env, loadRole, log, simClient } from "./lib/chain.js";
import { allTrades, roleSigner, rpc } from "./lib/kit.js";
import { indexPricePosts } from "./price-indexer.js";
import { hourCreator } from "./hours/creator.js";
import { perpLiquidator } from "./perps.js";
import { spotSession } from "./spot.js";
import { vaultKeeper } from "./vault.js";
import { lpReclaimer, lpWithdrawer } from "./hours/lp.js";
import { hourResolver } from "./hours/resolver.js";
import { coverClaimer, hourClaimer, hourInvariants, hourPositions, refundClaimer } from "./hours/settle.js";
import { createAlerter, heartbeat, keeperLag, RESOLVER_LAG_ALERT_S, stalePrices } from "./ops.js";
import { claimer, invariantChecker, keeper, liquidator, marketCreator, resolver, snapshots, type Ctx } from "./settlement.js";

export const INVARIANT_KEY = "invariants:latest";
const TICK_S = Number(process.env.WORKER_TICK_S ?? 15);
const CALENDAR_EVERY_S = 3600;

export async function createCtx(): Promise<Ctx & { close: () => Promise<void>; redis: Redis }> {
  const routerProgram = address(process.env.DESK_ROUTER_PROGRAM_ID ?? "");
  const [cfgPda] = await router.findConfigPda({ programAddress: routerProgram });
  const cfg = (await router.fetchConfig(rpc(), cfgPda)).data;
  const conn = connect();
  const { db, close } = createDb();
  const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: 2 });
  configurePhoenixCache(redisPhoenixStore(redis));
  return {
    db,
    redis,
    now: () => new Date(),
    routerProgram,
    simProgram: cfg.simProgram,
    mint: cfg.mint,
    marketCreator: cfg.marketCreator,
    admin: await roleSigner("admin"),
    keeper: await roleSigner("keeper"),
    oracle: await roleSigner("oracle"),
    creator: await roleSigner("resolver"),
    pm: new PmAmmVenue({ rpcUrl: env.rpcUrl(), programId: PMAMM_PROGRAM_ID, collateralMint: cfg.mint, authority: loadRole("resolver") }),
    sim: simClient(conn),
    seedUsd: Number(process.env.PROTECTION_SEED_USD ?? PROTECTION_DEFAULTS.seedUsd),
    alert: createAlerter(redis),
    close: async () => {
      redis.disconnect();
      await close();
    },
  };
}

export interface TickOptions {
  /**
   * Serverless (no relay loop): post fresh prices on-chain before any job that needs them
   * (snapshots, liquidator, keeper) once the last post is older than `refreshEveryS`.
   */
  refreshPrices?: () => Promise<unknown>;
  refreshEveryS?: number;
}

/** Jobs that read or need a fresh on-chain price. */
const PRICED = new Set(["snapshots", "liquidator", "keeper"]);

/** One pass of every settlement job, in dependency order. A failing job doesn't stop the rest. */
export async function tick(ctx: Ctx & { redis: Redis }, opts: TickOptions = {}): Promise<void> {
  const t0 = Date.now();
  const failed: string[] = [];
  let pricesAt = 0;
  const step = async (name: string, f: () => Promise<unknown>) => {
    if (opts.refreshPrices && PRICED.has(name) && Date.now() - pricesAt > (opts.refreshEveryS ?? 30) * 1000) {
      try {
        await opts.refreshPrices();
        pricesAt = Date.now();
      } catch (e) {
        failed.push("price-relay");
        log("price-relay", "failed", { error: (e as Error).message.slice(0, 400) });
      }
    }
    try {
      await f();
    } catch (e) {
      failed.push(name);
      log(name, "failed", { error: (e as Error).message.slice(0, 400) });
      if (process.env.SENTRY_DSN) Sentry.captureException(e, { tags: { job: name } });
    }
  };
  // v2: open this hour's markets first, so the creation tx's price post leads the hour.
  const hoursOn = process.env.HOURS_ENABLED !== "false";
  // Hourly Up/Down is paused by default (PRD V8); refund windows are created by the API.
  if (hoursOn && hourlyUpdownOn()) await step("hour-creator", () => hourCreator(ctx));
  if (hoursOn) await step("lp-withdrawer", () => lpWithdrawer(ctx));
  await step("market-creator", () => marketCreator(ctx));
  await step("spot-session", () => spotSession(ctx));
  await step("vault-keeper", () => vaultKeeper(ctx));
  await step("snapshots", () => snapshots(ctx));
  let trades: Awaited<ReturnType<typeof allTrades>> | undefined;
  await step("trades", async () => (trades = await allTrades(ctx.routerProgram)));
  if (trades) {
    await step("liquidator", () => liquidator(ctx, trades!));
    await step("perp-liquidator", () => perpLiquidator(ctx));
    await step("keeper", async () => keeper(ctx, (trades = await allTrades(ctx.routerProgram))));
    await step("resolver", () => resolver(ctx));
    // Fresh read: keeper/resolver just changed states.
    await step("claimer", async () => claimer(ctx, (trades = await allTrades(ctx.routerProgram))));
    await step("invariant", async () => {
      const report = await invariantChecker(ctx, (trades = await allTrades(ctx.routerProgram)));
      await ctx.redis.set(INVARIANT_KEY, JSON.stringify(report));
    });
  }
  if (hoursOn) {
    await step("hour-resolver", () => hourResolver(ctx));
    await step("hour-claimer", async () => hourClaimer(ctx, await hourPositions(ctx.routerProgram)));
    await step("refund-claimer", () => refundClaimer(ctx));
    await step("cover-claimer", () => coverClaimer(ctx));
    await step("lp-reclaimer", () => lpReclaimer(ctx));
    // I1–I3 + vault report, merged into the /invariants report (ok = no breaches of any kind).
    await step("hour-invariants", async () => {
      const r = await hourInvariants(ctx); // fresh read: the claimer just paid positions
      for (const b of r.breaches) await ctx.alert(`invariant ${b.invariant} breached`, { ...b }, `hour-${b.invariant}-${b.id}`);
      const raw = await ctx.redis.get(INVARIANT_KEY);
      const base = raw ? (JSON.parse(raw) as { breaches?: unknown[]; hours?: unknown }) : { breaches: [] };
      const v1 = ((base.breaches ?? []) as { invariant?: string }[]).filter((b) => !b.invariant);
      await ctx.redis.set(INVARIANT_KEY, JSON.stringify({ ...base, breaches: [...v1, ...r.breaches], hours: r }));
    });
  }

  // Every landed price post (relay + user txs) into price_posts: the evidence base for
  // Hourly and touch resolutions. Finalized only, so this tick's posts land next tick.
  await step("price-index", () => indexPricePosts({ db: ctx.db, conn: connect(), sim: ctx.sim }));

  // Ops checks: each alert key pages at most once per ALERT_REPEAT_S.
  await step("ops", async () => {
    const now = ctx.now();
    const lagging = keeperLag(trades ?? [], Math.floor(now.getTime() / 1000));
    if (lagging.length) await ctx.alert("keeper lag: perp legs open past window close", { trades: lagging.map((t) => t.address) }, "keeper-lag");
    const unresolved = await ctx.db
      .select({ m: protectionMarkets.pmMarket })
      .from(protectionMarkets)
      .where(and(isNull(protectionMarkets.resolution), lte(protectionMarkets.endTs, new Date(now.getTime() - RESOLVER_LAG_ALERT_S * 1000))));
    if (unresolved.length) await ctx.alert("resolver lag: markets past endTs still unresolved", { markets: unresolved.map((u) => u.m) }, "resolver-lag");
    const stale = await stalePrices(ctx.db, ctx.sim, now);
    if (stale.length) await ctx.alert("stale prices during a trading window", { stale }, "stale-prices");
  });
  if (failed.length >= 3) await ctx.alert("worker jobs failing", { failed }, "jobs-failing").catch(() => {});
  await heartbeat(ctx.redis, {
    at: new Date().toISOString(),
    tickMs: Date.now() - t0,
    failedJobs: failed,
    openTrades: (trades ?? []).filter((t) => t.data.state !== router.TradeState.Settled).length,
  }).catch(() => {});
}

if (process.argv[1]?.endsWith("runner.ts") || process.argv[1]?.endsWith("runner.js")) {
  const ctx = await createCtx();
  if (process.argv.includes("--once")) {
    await tick(ctx);
    await ctx.close();
    process.exit(0);
  }
  let lastCalendar = 0;
  let stop = false;
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => (stop = true));
  log("runner", "started", { tickS: TICK_S, seedUsd: ctx.seedUsd });
  while (!stop) {
    const t0 = Date.now();
    if (Date.now() - lastCalendar > CALENDAR_EVERY_S * 1000) {
      await runCalendarSync().catch((e) => log("calendar-sync", "failed", { error: (e as Error).message }));
      lastCalendar = Date.now();
    }
    await tick(ctx);
    await new Promise((r) => setTimeout(r, Math.max(1000, TICK_S * 1000 - (Date.now() - t0))));
  }
  await ctx.close();
  process.exit(0);
}
