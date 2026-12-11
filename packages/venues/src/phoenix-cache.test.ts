import { afterEach, describe, expect, it, vi } from "vitest";
import { configurePhoenixCache, phoenixGet, resetPhoenixCache, type PhoenixCacheStore } from "./phoenix-cache.js";

const POLICY = { freshMs: 1_000, keepMs: 60_000 };

function memStore(): PhoenixCacheStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v) };
}

function stubFetch(responses: (() => Response)[]) {
  const fn = vi.fn(async () => (responses.shift() ?? (() => new Response("{}", { status: 500 })))());
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  resetPhoenixCache();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("phoenixGet", () => {
  it("shares one request between concurrent callers and serves the fresh copy after", async () => {
    configurePhoenixCache();
    const f = stubFetch([() => Response.json({ n: 1 })]);
    const [a, b] = await Promise.all([phoenixGet("https://x", "/p", POLICY), phoenixGet("https://x", "/p", POLICY)]);
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(await phoenixGet("https://x", "/p", POLICY)).toEqual({ n: 1 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("reads another process's copy from the store instead of calling Phoenix", async () => {
    const store = memStore();
    store.data.set("phx:https://x/p", JSON.stringify({ at: Date.now(), body: { from: "store" } }));
    configurePhoenixCache(store);
    const f = stubFetch([]);
    expect(await phoenixGet("https://x", "/p", POLICY)).toEqual({ from: "store" });
    expect(f).not.toHaveBeenCalled();
  });

  it("on 429 serves the stale copy and shares a cooldown, so nobody calls Phoenix during it", async () => {
    const store = memStore();
    store.data.set("phx:https://x/p", JSON.stringify({ at: Date.now() - 5_000, body: { old: true } }));
    configurePhoenixCache(store);
    const f = stubFetch([() => new Response("", { status: 429, headers: { "retry-after": "30" } })]);
    expect(await phoenixGet("https://x", "/p", POLICY)).toEqual({ old: true });
    expect(Number(store.data.get("phx:cooldown"))).toBeGreaterThan(Date.now() + 25_000);
    expect(await phoenixGet("https://x", "/p", POLICY)).toEqual({ old: true });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("with no copy at all, retries a 429 and then succeeds", async () => {
    configurePhoenixCache();
    vi.useFakeTimers();
    const f = stubFetch([() => new Response("", { status: 429, headers: { "retry-after": "1" } }), () => Response.json({ ok: 1 })]);
    const p = phoenixGet("https://x", "/p", POLICY);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await p).toEqual({ ok: 1 });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 404", async () => {
    configurePhoenixCache();
    const f = stubFetch([() => new Response("", { status: 404 })]);
    await expect(phoenixGet("https://x", "/p", POLICY)).rejects.toThrow("HTTP 404");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
