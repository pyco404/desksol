/**
 * Shared cache for Phoenix's public REST API, which rate-limits per IP (HTTP 429).
 *
 * The API, the price relay and the worker runner are separate processes that read the same
 * few endpoints. With a store (Redis) configured, one process fetches and the rest read its
 * copy; a 429 anywhere starts a shared cooldown during which everyone serves the last good
 * copy instead of hitting Phoenix again. Without `configurePhoenixCache` (tests, scripts)
 * requests go straight to Phoenix, retrying 429s with backoff.
 */

/** The two Redis calls the cache needs; adapt ioredis with `redisPhoenixStore`. */
export interface PhoenixCacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<unknown>;
}

/** How long a copy counts as fresh, and how long it is kept as a fallback. */
export interface CachePolicy {
  freshMs: number;
  keepMs: number;
}

interface Entry {
  at: number;
  body: unknown;
}

const PREFIX = "phx:";
const COOLDOWN_KEY = `${PREFIX}cooldown`;
const MAX_COOLDOWN_MS = 60_000;

let enabled = false;
let store: PhoenixCacheStore | null = null;
const mem = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
let localCooldownUntil = 0;
let strikes = 0;

/** Turn the cache on for this process, sharing through `shared` when given. */
export function configurePhoenixCache(shared: PhoenixCacheStore | null = null): void {
  enabled = true;
  store = shared;
}

/** Adapt an ioredis client (anything with get and `set(k, v, "PX", ms)`). */
export function redisPhoenixStore(redis: {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, px: "PX", ms: number): Promise<unknown>;
}): PhoenixCacheStore {
  return { get: (k) => redis.get(k), set: (k, v, ms) => redis.set(k, v, "PX", Math.max(1, Math.round(ms))) };
}

/** For tests. */
export function resetPhoenixCache(): void {
  enabled = false;
  store = null;
  mem.clear();
  inflight.clear();
  localCooldownUntil = 0;
  strikes = 0;
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Store errors never fail a read: the cache is an optimisation. */
async function storeGet(key: string): Promise<string | null> {
  try {
    return store ? await store.get(key) : null;
  } catch {
    return null;
  }
}
async function storeSet(key: string, value: string, ttlMs: number): Promise<void> {
  try {
    if (store) await store.set(key, value, ttlMs);
  } catch {
    /* ignore */
  }
}

async function cooldownUntil(): Promise<number> {
  const shared = Number((await storeGet(COOLDOWN_KEY)) ?? 0);
  return Math.max(localCooldownUntil, Number.isFinite(shared) ? shared : 0);
}

/** Back off after a 429: Retry-After when Phoenix sends one, else 2 s doubling to 60 s. */
async function startCooldown(res: Response): Promise<number> {
  strikes++;
  const ra = Number(res.headers.get("retry-after"));
  const ms = Math.min(MAX_COOLDOWN_MS, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 2000 * 2 ** Math.min(strikes - 1, 5));
  const until = Date.now() + ms;
  localCooldownUntil = Math.max(localCooldownUntil, until);
  await storeSet(COOLDOWN_KEY, String(until), ms);
  return ms;
}

class PhoenixHttpError extends Error {
  constructor(
    readonly path: string,
    readonly status: number,
  ) {
    super(`Phoenix ${path}: HTTP ${status}`);
  }
}

/** Fetch with retries on 429 and 5xx. `attempts` 1 means no retry. */
async function fetchJson(url: string, path: string, attempts: number): Promise<unknown> {
  for (let i = 1; ; i++) {
    let res: Response | null = null;
    let err: unknown;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    } catch (e) {
      err = e;
    }
    if (res?.ok) {
      strikes = 0;
      return res.json();
    }
    let waitMs = 500 * 2 ** (i - 1);
    if (res?.status === 429) waitMs = await startCooldown(res);
    else if (res && res.status < 500) throw new PhoenixHttpError(path, res.status); // 4xx: retrying won't help
    if (i >= attempts) throw err ?? new PhoenixHttpError(path, res!.status);
    await sleep(waitMs + Math.random() * 250);
  }
}

/**
 * GET `baseUrl + path` as JSON through the cache. Order: fresh local copy, shared in-flight
 * request, fresh shared copy, then Phoenix (unless cooling down and a stale copy exists).
 * If Phoenix fails, the newest stale copy is served; only with no copy at all does it throw.
 */
export async function phoenixGet<T>(baseUrl: string, path: string, policy: CachePolicy): Promise<T> {
  const url = `${baseUrl}${path}`;
  if (!enabled) return (await fetchJson(url, path, 4)) as T;

  const local = mem.get(url);
  if (local && Date.now() - local.at < policy.freshMs) return local.body as T;

  const running = inflight.get(url);
  if (running) return (await running) as T;

  const p = (async () => {
    let stale = local;
    const raw = await storeGet(PREFIX + url);
    if (raw) {
      try {
        const shared = JSON.parse(raw) as Entry;
        if (!stale || shared.at > stale.at) stale = shared;
      } catch {
        /* corrupt entry: ignore */
      }
    }
    if (stale && Date.now() - stale.at < policy.freshMs) {
      mem.set(url, stale);
      return stale.body;
    }
    if (stale && Date.now() < (await cooldownUntil())) {
      mem.set(url, stale);
      return stale.body;
    }
    try {
      // With a fallback in hand, don't make the caller wait through retries.
      const body = await fetchJson(url, path, stale ? 1 : 4);
      const entry = { at: Date.now(), body };
      mem.set(url, entry);
      await storeSet(PREFIX + url, JSON.stringify(entry), policy.keepMs);
      return body;
    } catch (e) {
      if (stale && Date.now() - stale.at < policy.keepMs) {
        mem.set(url, stale);
        return stale.body;
      }
      throw e;
    }
  })().finally(() => inflight.delete(url));
  inflight.set(url, p);
  return (await p) as T;
}
