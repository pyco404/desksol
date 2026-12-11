import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import * as Sentry from "@sentry/node";
import Fastify from "fastify";
import type { Deps } from "./deps.js";
import { buildOpenApi } from "./openapi.js";
import { coverRoutes } from "./routes/cover.js";
import { cronRoutes } from "./routes/cron.js";
import { liveRoutes } from "./routes/live.js";
import { INVARIANT_KEY, publicRoutes } from "./routes/public.js";
import { hoursRoutes } from "./routes/hours.js";
import { perpsRoutes } from "./routes/perps.js";
import { stocksRoutes } from "./routes/stocks.js";
import { earnRoutes } from "./routes/earn.js";
import { faucetRoutes } from "./routes/faucet.js";
import { momentsRoutes } from "./routes/moments.js";
import { quoteRoutes } from "./routes/quote.js";
import { tradesRoutes } from "./routes/trades.js";

export async function buildServer(deps: Deps) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  if (process.env.SENTRY_DSN) Sentry.setupFastifyErrorHandler(app);
  await app.register(cors, { origin: (process.env.CORS_ORIGINS ?? "http://localhost:3000").split(",") });
  await app.register(websocket);
  app.get("/health", async () => {
    await deps.prices.ensureFresh().catch(() => {});
    const [redis, priceAgeS] = [await deps.redis.ping().then(() => true, () => false), deps.prices.ageS()];
    return { ok: redis && priceAgeS < 30, redis, priceAgeS };
  });
  const spec = buildOpenApi();
  app.get("/openapi.json", async () => spec);
  // Latest invariant-checker report (PRD §5.4 ops). Written by the workers every tick.
  app.get("/invariants", async (_req, reply) => {
    const raw = await deps.redis.get(INVARIANT_KEY);
    if (!raw) return reply.code(503).send({ error: "no report yet" });
    const r = JSON.parse(raw) as { breaches: unknown[] };
    return { ok: r.breaches.length === 0, ...r };
  });
  await app.register(async (a) => {
    await momentsRoutes(a, deps);
    await quoteRoutes(a, deps);
    await tradesRoutes(a, deps);
    await liveRoutes(a, deps);
    await publicRoutes(a, deps);
    await cronRoutes(a, deps);
    await hoursRoutes(a, deps);
    await perpsRoutes(a, deps);
    await coverRoutes(a, deps);
    await stocksRoutes(a, deps);
    await earnRoutes(a, deps);
    await faucetRoutes(a, deps);
  });
  return app;
}
