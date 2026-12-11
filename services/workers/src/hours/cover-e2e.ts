/**
 * v4 gate on devnet: "protect a position you already have". Needs an API with a short refund
 * window (REFUND_WINDOW_S) and the workers (price relay + runner, for touch-market resolution).
 *
 *   tsx src/hours/cover-e2e.ts        API=http://localhost:8788 SYMBOL=AMD LEV=3
 *
 * 1. Open a plain perp (no refund) through /perps.
 * 2. Protect it afterwards: /cover/quote + /cover/build (protect_position, I2 checked on-chain).
 * 3. Crash: an oracle post below its liquidation price + the sim's permissionless liquidate,
 *    in one transaction (outside the router: the cover never touches the position).
 * 4. When the touch market resolves, claim_cover (the cover-claimer worker's exact instruction)
 *    pays the user. Checks: liquidated, cover PAID, payout = YES bought ≥ quoted refund, and the
 *    wallet received exactly the payout.
 */
import {
  AccountRole,
  address,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  getTransactionDecoder,
  signTransaction,
} from "@solana/kit";
import { associatedTokenAddress, buildClaimCover, deskApi, pmMarketAccounts, router, sim } from "@desk/sdk";
import { roleSigner, rpc, send } from "../lib/kit.js";

const BASE = process.env.API ?? "http://localhost:8788";
const SYMBOL = process.env.SYMBOL ?? "AMD";
const LEV = Number(process.env.LEV ?? 3);
const MINT = address(process.env.MUSDC_MINT ?? "5vy1NV2ffjn7ZSuCD727tNusJQo7NhQgsRgJnQ5ZqKzk");
const ROUTER = address(process.env.DESK_ROUTER_PROGRAM_ID ?? "C2Zd81cDDYVTBggZmcpBkMkdGhy8PDH7hP1ws7NgnuR7");
const SIM = address(process.env.DESK_PERP_SIM_PROGRAM_ID ?? "8t5EEW3sS7TFeLtwNVyqVs1RqafKyj9VB3UDGQBCBpe3");
const CREATOR = address(process.env.MARKET_CREATOR ?? "HhSap3SwGVizXpsHEQbyUk2mwT36GGPvikQnXRBPw18R");
const TOKEN = address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const api = deskApi(BASE);
const j = (d: unknown) => (typeof d === "string" ? d : JSON.stringify(d, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
const results: { check: string; ok: boolean }[] = [];
const check = (name: string, ok: boolean, detail: unknown) => {
  results.push({ check: name, ok });
  console.log(new Date().toISOString().slice(11, 19), ok ? "PASS" : "FAIL", name, j(detail));
};
const log = (msg: string, d?: unknown) => console.log(new Date().toISOString().slice(11, 19), "....", msg, d === undefined ? "" : j(d));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const wallet = await roleSigner("lp");
const keeper = await roleSigner("keeper");
const oracle = await roleSigner("oracle");
const user = wallet.address as string;

async function usdc(owner: string): Promise<bigint> {
  const r = await rpc().getTokenAccountsByOwner(address(owner), { mint: MINT }, { encoding: "jsonParsed" }).send();
  return r.value.reduce((s, a) => s + BigInt((a.account.data as { parsed: { info: { tokenAmount: { amount: string } } } }).parsed.info.tokenAmount.amount), 0n);
}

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
  // 0. A window with room before its refund cutoff (else wait for the next one).
  let w = await api.refundWindow(SYMBOL);
  while (Date.parse(w.refundCutoffTs) - Date.now() < 150_000) {
    log("window too close to its cutoff, waiting for the next", w);
    await sleep(Math.max(5_000, Date.parse(w.endTs) - Date.now() + 5_000));
    w = await api.refundWindow(SYMBOL);
  }
  log("window", w);

  // 1. A plain perp, no refund.
  const built = await api.buildPerp({ symbol: SYMBOL, side: "UP", marginUsd: 20, leverage: LEV, user });
  const openSig = await signAndSend(built.tx);
  let t = await api.perpSubmitted(built.tradeId, openSig);
  for (let i = 0; i < 20 && (t.state !== "LIVE" || t.entryPrice === null); i++) {
    await sleep(1_500);
    t = (await api.perpPositions(user)).find((x) => x.id === built.tradeId) ?? t;
  }
  check("plain perp LIVE", t.state === "LIVE", { lev: t.leverage, entry: t.entryPrice, liq: t.liqPrice, position: t.position, tx: openSig });

  // 2. Protect it afterwards.
  const q = await api.coverQuote(t.id);
  check("cover quoted", q.protectable, q);
  if (!q.protectable) throw new Error(q.reason);
  const before = await usdc(user);
  const b = await api.buildCover(q.quoteId!, user);
  const coverSig = await signAndSend(b.tx);
  const c0 = (await router.fetchCover(rpc(), address(b.cover))).data;
  const paid = before - (await usdc(user));
  check("protect_position landed (I2 checked on-chain)", c0.state === router.CoverState.Open && c0.liqPriceE8 <= c0.levelE8, {
    cover: b.cover,
    level: Number(c0.levelE8) / 1e8,
    liq: Number(c0.liqPriceE8) / 1e8,
    premium: Number(c0.premium) / 1e6,
    debit: Number(c0.debit) / 1e6,
    yes: Number(c0.yesAmount) / 1e6,
    tx: coverSig,
  });
  check("wallet paid the premium only", paid === c0.debit && c0.debit <= c0.premium, { paid: paid.toString(), debit: c0.debit.toString() });
  check("YES bought ≥ quoted refund (after slippage)", c0.yesAmount * 10_000n >= BigInt(q.refund!) * 9_800n, { yes: c0.yesAmount.toString(), refund: q.refund });

  // 3. Crash below the liquidation price + the sim's own liquidate (anyone can call it).
  const pos = (await sim.fetchSimPosition(rpc(), address(t.position))).data;
  const mkt = (await sim.fetchSimMarket(rpc(), pos.market)).data;
  const crashE8 = (c0.liqPriceE8 * 990n) / 1000n;
  const [simConfig] = await sim.findConfigPda({ programAddress: SIM });
  const post = sim.getPostPricesInstruction(
    { oracleAuthority: oracle, config: simConfig, prices: [{ priceE8: crashE8, publishTs: BigInt(Math.floor(Date.now() / 1000) + 1), sourceSlot: mkt.relaySourceSlot }] },
    { programAddress: SIM },
  );
  const postIx = { ...post, accounts: [...post.accounts, { address: pos.market, role: AccountRole.WRITABLE }] };
  const [simVault] = await getProgramDerivedAddress({ programAddress: SIM, seeds: [new TextEncoder().encode("vault")] });
  const liq = sim.getLiquidateInstruction(
    {
      signer: keeper,
      config: simConfig,
      market: pos.market,
      position: address(t.position),
      owner: address(user),
      ownerToken: await associatedTokenAddress(address(user), MINT),
      vault: simVault,
      mint: MINT,
      tokenProgram: TOKEN,
    },
    { programAddress: SIM },
  );
  const crashSig = await send([postIx, liq], keeper);
  const gone = !(await rpc().getAccountInfo(address(t.position), { encoding: "base64" }).send()).value;
  check("crash post + sim liquidation land together", gone, { crash: Number(crashE8) / 1e8, liq: Number(c0.liqPriceE8) / 1e8, level: Number(c0.levelE8) / 1e8, tx: crashSig });

  // 4. Touch market resolves (resolver worker), then claim_cover pays the user.
  const touch = await pmMarketAccounts({ mint: MINT, market: c0.pmMarket, marketCreator: CREATOR });
  const deadline = Date.parse(w.endTs) + Number(process.env.E2E_SETTLE_S ?? 900) * 1000;
  log("waiting for the touch market to resolve", { windowEnd: w.endTs, deadline: new Date(deadline).toISOString() });
  let claimSig: string | null = null;
  const pre = await usdc(user);
  while (Date.now() < deadline && !claimSig) {
    await sleep(20_000);
    const cur = (await router.fetchCover(rpc(), address(b.cover))).data;
    if (cur.state === router.CoverState.Paid) {
      log("already claimed by a worker");
      break;
    }
    try {
      const ix = await buildClaimCover({ programs: { router: ROUTER, sim: SIM }, mint: MINT, touch, caller: keeper, user: address(user), cover: address(b.cover) });
      claimSig = await send([ix], keeper);
    } catch (e) {
      const m = (e as Error).message;
      log("not claimable yet", /NotResolved|6018|0x1792/.test(m) ? "touch market not resolved" : m.slice(0, 200));
    }
  }
  const c1 = (await router.fetchCover(rpc(), address(b.cover))).data;
  const got = (await usdc(user)) - pre;
  check("cover PAID, payout = YES bought", c1.state === router.CoverState.Paid && c1.payout === c0.yesAmount, { payout: Number(c1.payout) / 1e6, yes: Number(c0.yesAmount) / 1e6, tx: claimSig });
  check("wallet received the payout", claimSig ? got === c1.payout : true, { received: got.toString() });
  log("net for the user", { premium: -Number(c0.debit) / 1e6, payout: Number(c1.payout) / 1e6 });
} catch (e) {
  check("run", false, (e as Error).message.slice(0, 600));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
