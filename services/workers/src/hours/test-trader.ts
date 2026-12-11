/**
 * Dev-only test trader for the V3.4 / V5 devnet runs: one Hourly position per open hour per
 * symbol, sides alternating, so the claimer, I1 and the payout check see real positions.
 * Never part of the tick.
 *
 *   TRADER_ROLE=lp TRADER_AMOUNT_USD=2 tsx src/hours/test-trader.ts
 */
import "dotenv/config";
import { address } from "@solana/kit";
import { PublicKey } from "@solana/web3.js";
import { and, createDb, eq, hours } from "@desk/db";
import { buildTakeHour, pmMarketAccounts } from "@desk/sdk";
import { USDC_UNIT, HOUR_DEFAULTS } from "@desk/shared";
import { minOutput, PmAmmVenue, quoteSwap } from "@desk/venues";
import { env, log } from "../lib/chain.js";
import { roleSigner, send } from "../lib/kit.js";
import { hourPositions } from "./settle.js";

const ROLE = process.env.TRADER_ROLE ?? "lp";
const AMOUNT = BigInt(Math.round(Number(process.env.TRADER_AMOUNT_USD ?? 2) * 1e6)) * (USDC_UNIT / 1_000_000n);
const PM = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";

const routerProgram = address(process.env.DESK_ROUTER_PROGRAM_ID!);
const mint = address(process.env.MUSDC_MINT ?? "5vy1NV2ffjn7ZSuCD727tNusJQo7NhQgsRgJnQ5ZqKzk");
const { db, close } = createDb(process.env.DATABASE_URL!);
const trader = await roleSigner(ROLE);
const creator = await roleSigner("resolver");
const pm = new PmAmmVenue({ rpcUrl: env.rpcUrl(), programId: PM, collateralMint: mint });

let stop = false;
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => (stop = true));
log("test-trader", "started", { trader: trader.address, amount: AMOUNT.toString() });

while (!stop) {
  try {
    const nowS = Date.now() / 1000;
    const open = (await db.select().from(hours).where(and(eq(hours.state, "OPEN")))).filter(
      (h) => nowS > h.hourStart.getTime() / 1000 + 120 && nowS < h.endTs.getTime() / 1000 - HOUR_DEFAULTS.hourlyCutoffS - 60,
    );
    if (open.length) {
      const mine = new Set((await hourPositions(routerProgram)).filter((p) => p.data.user === trader.address).map((p) => p.data.hourBook as string));
      for (const h of open) {
        if (mine.has(h.hourBook!)) continue;
        const side = (h.hourStart.getUTCHours() + h.symbol.length) % 2 === 0 ? "UP" : "DOWN";
        const market = await pm.fetchMarket(new PublicKey(h.updownMarket!));
        const q = quoteSwap(market, side === "UP" ? "usdcToYes" : "usdcToNo", Number(AMOUNT));
        const { instructions, position } = await buildTakeHour({
          programs: { router: routerProgram, sim: address(env.simProgramId().toBase58()) },
          mint,
          hourBook: address(h.hourBook!),
          updown: await pmMarketAccounts({ mint, market: address(h.updownMarket!), marketCreator: creator.address }),
          user: trader,
          nonce: BigInt(Date.now()),
          side,
          amount: AMOUNT,
          minOut: BigInt(minOutput(q, 100)),
        });
        const tx = await send(instructions, trader);
        log("test-trader", "took", { hour: h.id, side, position, tokens: q.out, tx });
      }
    }
  } catch (e) {
    log("test-trader", "failed", { error: (e as Error).message.slice(0, 300) });
  }
  await new Promise((r) => setTimeout(r, 30_000));
}
await close();
