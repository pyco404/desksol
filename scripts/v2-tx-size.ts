/**
 * V2.3 check (PRD v2 §5.4): wire size of the v2 transactions, offline (size depends only on
 * accounts and data, not chain state). Uses the real builders from @desk/sdk.
 *
 *   pnpm tsx scripts/v2-tx-size.ts
 *
 * 1. take_hour            user signs; no price post (Hourly has no perp leg)
 * 2. refunded open        oracle price post + open_event_trade + register_refunded_trade;
 *                         user + oracle sign; two fresh hour accounts (book, touch market,
 *                         mints, vault) are NOT in the per-symbol ALT
 * 3. hour creation        price post + initialize_market + deposit_liquidity + init_hour_book;
 *                         oracle + market creator sign
 */
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  generateKeyPairSigner,
  getAddressEncoder,
  getProgramDerivedAddress,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Blockhash,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import {
  buildOpenRefundedTrade,
  buildTakeHour,
  hourBookAddress,
  pmMarketAccounts,
  router,
  sim,
  symbolLookupTableAddresses,
  PMAMM_PROGRAM_ADDRESS,
  SYSTEM_PROGRAM_ADDRESS,
} from "@desk/sdk";
import { MUSDC_MINT_DEVNET, TX_SIZE_LIMIT } from "@desk/shared";

const programs = {
  router: router.DESK_ROUTER_PROGRAM_ADDRESS,
  sim: address("8t5EEW3sS7TFeLtwNVyqVs1RqafKyj9VB3UDGQBCBpe3"),
  pm: PMAMM_PROGRAM_ADDRESS,
};
const mint = address(MUSDC_MINT_DEVNET);
const SYMBOL = "WTIOIL"; // longest Hourly symbol in the v2 set
const HOUR = 1_796_475_600n;
const MPL = address("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
const RENT = address("SysvarRent111111111111111111111111111111111");
const TOKEN_PROGRAM_ADDRESS = address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = address("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const BLOCKHASH = "11111111111111111111111111111111" as Blockhash;

const [user, oracle, creator] = await Promise.all([generateKeyPairSigner(), generateKeyPairSigner(), generateKeyPairSigner()]);
const utf8 = (s: string) => new TextEncoder().encode(s);
const pda = async (p: Address, seeds: Uint8Array[]) => (await getProgramDerivedAddress({ programAddress: p, seeds }))[0];
const enc = getAddressEncoder();
const fakeMarket = async (id: number) => pda(programs.pm, [utf8("market"), new Uint8Array(new BigUint64Array([BigInt(id)]).buffer)]);

function msg(payer: TransactionSigner, ixs: Instruction[]) {
  return pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: BLOCKHASH, lastValidBlockHeight: 0n }, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
  );
}
function wireSize(m: Parameters<typeof compileTransaction>[0]): number {
  const tx = compileTransaction(m);
  const n = Object.keys(tx.signatures).length;
  return (n < 128 ? 1 : 2) + 64 * n + tx.messageBytes.length;
}

/** The oracle-signed price post that rides in user txs (as /trades/build does). */
async function pricePost(): Promise<Instruction> {
  const [config] = await sim.findConfigPda({ programAddress: programs.sim });
  const simMarket = await pda(programs.sim, [utf8("market"), (() => { const b = new Uint8Array(16); b.set(utf8(SYMBOL)); return b; })()]);
  const ix = sim.getPostPricesInstruction(
    { oracleAuthority: oracle, config, prices: [{ priceE8: 8_317_000_000n, publishTs: HOUR, sourceSlot: 389_000_000n }] },
    { programAddress: programs.sim },
  );
  return { ...ix, accounts: [...(ix.accounts ?? []), { address: simMarket, role: AccountRole.WRITABLE }] };
}

const altAddresses = await symbolLookupTableAddresses({ programs, mint, symbol: SYMBOL, marketCreator: creator.address });
const alt = { [address("AddressLookupTab1e1111111111111111111111111")]: altAddresses } as Record<Address, Address[]>;
const rows: { name: string; plain: number; withAlt: number; signers: number }[] = [];
const measure = (name: string, payer: TransactionSigner, ixs: Instruction[]) => {
  const m = msg(payer, ixs);
  const plain = wireSize(m);
  const withAlt = wireSize(compressTransactionMessageUsingAddressLookupTables(m, alt));
  rows.push({ name, plain, withAlt, signers: Object.keys(compileTransaction(m).signatures).length });
};

// 1. take_hour
const book = await hourBookAddress(programs.router, SYMBOL, HOUR);
const updown = await pmMarketAccounts({ mint, market: await fakeMarket(1), marketCreator: creator.address });
const take = await buildTakeHour({ programs, mint, hourBook: book, updown, user, nonce: 1n, side: "UP", amount: 20_000_000n, minOut: 1n });
measure("take_hour", user, take.instructions);

// 2. refunded open (price post + open + register)
const touch = await fakeMarket(2);
const refunded = await buildOpenRefundedTrade({
  programs,
  mint,
  symbol: SYMBOL,
  marketCreator: creator.address,
  hourBook: book,
  touchMarket: touch,
  user,
  momentId: `${SYMBOL}-2026120514`,
  nonce: 1n,
  side: "UP",
  margin: 30_000_000n,
  leverageBps: 120_000,
  premium: 3_000_000n,
  minYesOut: 1n,
  maxLoss: 50_000_000n,
  windowClose: HOUR + 3_480n,
});
const [cu, ...rest] = refunded.instructions;
measure("price post + open_event_trade + register_refunded_trade", user, [cu!, await pricePost(), ...rest]);

// 3. hour creation, one tx
const hm = await pmMarketAccounts({ mint, market: await fakeMarket(3), marketCreator: creator.address });
const meta = async (m: Address) => pda(MPL, [utf8("metadata"), enc.encode(MPL) as Uint8Array, enc.encode(m) as Uint8Array]);
const name = `${SYMBOL} up 2026-12-05 14:00 UTC`;
const initData = new Uint8Array([35, 35, 189, 193, 155, 48, 170, 203, ...new Uint8Array(8), ...new Uint8Array(8), ...new Uint8Array(4), ...utf8(name), 0x88, 0x13]);
const W = AccountRole.WRITABLE;
const R = AccountRole.READONLY;
const initMarket: Instruction = {
  programAddress: programs.pm,
  accounts: [
    { address: creator.address, role: AccountRole.WRITABLE_SIGNER, signer: creator } as never,
    { address: hm.market, role: W },
    { address: mint, role: R },
    { address: hm.yesMint, role: W },
    { address: hm.noMint, role: W },
    { address: hm.vault, role: W },
    { address: await meta(hm.yesMint), role: W },
    { address: await meta(hm.noMint), role: W },
    { address: MPL, role: R },
    { address: SYSTEM_PROGRAM_ADDRESS, role: R },
    { address: TOKEN_PROGRAM_ADDRESS, role: R },
    { address: RENT, role: R },
  ],
  data: initData,
};
const creatorUsdc = await pda(ATA_PROGRAM, [enc.encode(creator.address) as Uint8Array, enc.encode(TOKEN_PROGRAM_ADDRESS) as Uint8Array, enc.encode(mint) as Uint8Array]);
const deposit: Instruction = {
  programAddress: programs.pm,
  accounts: [
    { address: creator.address, role: AccountRole.WRITABLE_SIGNER, signer: creator } as never,
    { address: hm.market, role: W },
    { address: mint, role: R },
    { address: hm.vault, role: W },
    { address: creatorUsdc, role: W },
    { address: await pda(programs.pm, [utf8("lp"), enc.encode(hm.market) as Uint8Array, enc.encode(creator.address) as Uint8Array]), role: W },
    { address: SYSTEM_PROGRAM_ADDRESS, role: R },
    { address: TOKEN_PROGRAM_ADDRESS, role: R },
  ],
  data: new Uint8Array([245, 99, 59, 25, 151, 71, 233, 249, ...new Uint8Array(8)]),
};
const simMarket = await pda(programs.sim, [utf8("market"), (() => { const b = new Uint8Array(16); b.set(utf8(SYMBOL)); return b; })()]);
const initBook = await router.getInitHourBookInstructionAsync(
  {
    marketCreator: creator,
    hourBook: book,
    simMarket,
    updownMarket: hm.market,
    symbol: (() => { const b = new Uint8Array(16); b.set(utf8(SYMBOL)); return b; })(),
    hourStart: HOUR,
    endTs: HOUR + 3_600n,
    sessionFlags: 0,
  },
  { programAddress: programs.router },
);
measure("hour creation: price post + initialize_market + deposit_liquidity + init_hour_book", creator, [await pricePost(), initMarket, deposit, initBook]);

let failed = 0;
console.log(`limit ${TX_SIZE_LIMIT} B; ALT = ${altAddresses.length} per-symbol addresses\n`);
for (const r of rows) {
  const ok = r.plain <= TX_SIZE_LIMIT || r.withAlt <= TX_SIZE_LIMIT;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${r.name}\n      ${r.plain} B without ALT, ${r.withAlt} B with ALT, ${r.signers} signer(s)`);
}
process.exit(failed ? 1 : 0);
