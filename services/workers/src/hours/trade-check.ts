/**
 * V8.5 live check (devnet; run once, API on :8787):  tsx src/hours/trade-check.ts
 * Trade tab end to end with a test wallet: markets, a plain perp opened and closed, the
 * symbol's refund window created on demand (two concurrent calls → one window, no Up/Down
 * market on chain), and a refunded trade prepared, opened and closed early.
 */
import { address, getBase64Encoder, getTransactionDecoder, signTransaction, getBase64EncodedWireTransaction, getSignatureFromTransaction } from "@solana/kit";
import { deskApi, hourBookAddress, router } from "@desk/sdk";
import { roleSigner, rpc } from "../lib/kit.js";

const BASE = process.env.API ?? "http://localhost:8787";
const SYMBOL = process.env.CHECK_SYMBOL ?? "NVDA";
const api = deskApi(BASE);
const results: { check: string; ok: boolean; detail: string }[] = [];
const j = (d: unknown) => (typeof d === "string" ? d : JSON.stringify(d, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
const check = (name: string, ok: boolean, detail: unknown) => {
  results.push({ check: name, ok, detail: j(detail) });
  console.log(ok ? "PASS" : "FAIL", name, j(detail));
};
const wallet = await roleSigner("lp");
const user = wallet.address as string;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function signAndSend(b64: string): Promise<string> {
  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(b64));
  const signed = await signTransaction([wallet.keyPair], tx);
  const sig = getSignatureFromTransaction(signed);
  await rpc().sendTransaction(getBase64EncodedWireTransaction(signed), { encoding: "base64", preflightCommitment: "confirmed" }).send();
  for (let i = 0; i < 90; i++) {
    const st = (await rpc().getSignatureStatuses([sig]).send()).value[0];
    if (st?.err) throw new Error(`tx ${sig} failed: ${j(st.err)}`);
    if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return sig;
    await sleep(500);
  }
  throw new Error(`tx ${sig} not confirmed`);
}

try {
  // 1. Markets
  const ml = await api.perpMarkets();
  const m = ml.markets.find((x) => x.symbol === SYMBOL)!;
  check("markets: 59 listed, priced", ml.markets.length === 59 && ml.markets.filter((x) => x.fresh).length >= 50, { n: ml.markets.length, fresh: ml.markets.filter((x) => x.fresh).length, vaultFree: ml.vaultFree });
  check(`market ${SYMBOL}`, !!m && m.fresh && m.price !== null, m);
  console.log("wallet", user);

  // 2. Plain perp: quote, out-of-range refusal, open, close
  const q = await api.perpQuote({ symbol: SYMBOL, side: "UP", marginUsd: 10, leverage: 5 });
  check("perp quote 5x $10", q.tradable && q.notional === "50000000" && q.debit === (50_000_000 * m.takerFeeBps / 10_000 + 10_000_000).toString(), q);
  const bad = await api.perpQuote({ symbol: SYMBOL, side: "UP", marginUsd: 10, leverage: m.maxLeverage + 1 }).then(() => "no error", (e: Error) => e.message);
  check("perp quote over max leverage refused", bad !== "no error", bad);

  const built = await api.buildPerp({ symbol: SYMBOL, side: "UP", marginUsd: 10, leverage: 5, user });
  const openSig = await signAndSend(built.tx);
  const opened = await api.perpSubmitted(built.tradeId, openSig);
  check("perp open lands, LIVE with entry", opened.state === "LIVE" && opened.entryPrice !== null, { state: opened.state, entry: opened.entryPrice, liq: opened.liqPrice, tx: openSig });
  const listed = await api.perpPositions(user);
  check("perp listed in positions", listed.some((t) => t.id === built.tradeId && t.state === "LIVE"), listed.filter((t) => t.id === built.tradeId).map((t) => ({ state: t.state, pnl: t.pnl })));
  await sleep(3_000);
  const cl = await api.closePerp(built.tradeId, user);
  const closeSig = await signAndSend(cl.tx);
  const closed = await api.perpClosed(built.tradeId, closeSig);
  const payout = Number(closed.payout ?? 0) / 1e6;
  check("perp close: CLOSED with payout ≈ margin", closed.state === "CLOSED" && payout > 8 && payout < 12, { state: closed.state, payout, pnl: closed.pnl, tx: closeSig });

  // 3. Refund window: two concurrent calls → one window; book has no Up/Down market
  const [w1, w2] = await Promise.all([api.refundWindow(SYMBOL), api.refundWindow(SYMBOL)]);
  check("refund window idempotent (concurrent)", w1.hourId === w2.hourId, { w1, w2: w2.hourId });
  const routerProgram = address(process.env.DESK_ROUTER_PROGRAM_ID ?? "C2Zd81cDDYVTBggZmcpBkMkdGhy8PDH7hP1ws7NgnuR7");
  const book = await router.fetchHourBook(rpc(), await hourBookAddress(routerProgram, SYMBOL, BigInt(Date.parse(w1.startTs) / 1000)));
  const len = Number(book.data.endTs - book.data.hourStart);
  check("window book: no Up/Down market, ~4 h", book.data.updownMarket === "11111111111111111111111111111111" && len > 3 * 3600 && len <= 4 * 3600, { updown: book.data.updownMarket, lenS: len, open: Number(book.data.openE8) / 1e8 });

  // 4. Refunded trade in the window: quote, prepare, open, close early
  const rq0 = await api.refundedQuote({ hourId: w1.hourId, side: "UP", amountUsd: 20 });
  check("refunded quote (unprepared)", "leverage" in rq0 && rq0.tradable, rq0);
  const prep = await api.prepareRefunded({ hourId: w1.hourId, side: "UP" });
  check("prepare touch market in window", !!prep.touchMarket, prep);
  const rq = await api.refundedQuote({ hourId: w1.hourId, side: "UP", amountUsd: 20 });
  if (!("leverage" in rq) || !rq.tradable) throw new Error(`refunded quote not tradable: ${j(rq)}`);
  check("refunded quote (prepared)", rq.prepared && Number(rq.refund) > 0, { lev: rq.leverage, liq: rq.liqPrice, level: rq.level, refund: rq.refund, cost: rq.refundCost });
  const rb = await api.buildRefunded({ quoteId: rq.id, user });
  const rSig = await signAndSend(rb.tx);
  const rp = await api.positionSubmitted(rb.positionId, rSig);
  check("refunded trade LIVE", rp.state === "LIVE", { id: rp.id, state: rp.state, tx: rSig });
  await sleep(3_000);
  const rc = await api.closePosition(rb.positionId, user);
  const rcSig = await signAndSend(rc.tx);
  await sleep(2_000);
  const after = await api.position(rb.positionId);
  check("refunded trade closed early", after.state === "CLOSING" || after.state === "SETTLED", { state: after.state, payout: after.payout, tx: rcSig });
} catch (e) {
  check("run", false, (e as Error).message.slice(0, 600));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
