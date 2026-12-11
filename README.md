<div align="center">

<img src="frontend/public/brand/hero.png" alt="desk.sol" width="100%" />

# desk.sol

### Get liquidated. Get paid.

desk.sol puts a prediction market on your perp's liquidation. Go long Nvidia at 10×. Get wicked out at 3 a.m. Wake up to a refund. Hold Tesla, and your shares sell that refund to other traders and double as your margin.

<img src="frontend/public/partners/solana.svg" height="16" alt="Solana" /> Solana devnet &nbsp;·&nbsp; <img src="frontend/public/partners/phoenix-mark.svg" height="16" alt="Phoenix" /> Phoenix prices &nbsp;·&nbsp; pm-AMM prediction markets &nbsp;·&nbsp; one signature

</div>

---

## The problem

- **Liquidations are as old as perps.** A wick touches your price and everything is gone.
- **$344M.** What retail lost that way on Hyperliquid's ten biggest markets in 2026 (AFT). Refunded: $0.
- **One share.** That's all it took in July. One off-hours SK hynix print liquidated **$57.4M** of longs in seconds.
- **"Not a precedent."** What trade.xyz said while paying those traders back by hand. A refund, with a warning attached.
- **Insurance funds protect the exchange.** They exist so the venue survives your liquidation. Nothing exists so that you do.
- **Tokenized stocks do nothing.** About **$607M** of them on Solana, parked in vaults for about **2%**.

Traders lose everything to a wick. Holders earn nothing on what they own. Same market, two bad deals.

## The fix

desk.sol makes **your worst case part of the trade.**

| Loop | You do this | desk.sol does this |
|---|---|---|
| **Trade with a floor** | Long NVDA 10×, $100 | Buys YES on *"Will NVDA touch your liquidation price?"* in the same transaction. Worst case: **−$43**, not −$100. |
| **Get paid on the wick** | Nothing. You're asleep. | Price touches, you're liquidated, the market resolves YES, the money lands. *No claim. No approval. No "not a precedent."* |
| **Protect** | Tap **Protect** on a trade you already have | Reads your liquidation price on-chain and buys its market. Your position stays yours. |
| **This week** | Pick a side on "NVDA reports Wednesday" | Max loss on the button. Settles itself. |
| **Earn** | Deposit your TSLAx | Hedges it, sells refunds to traders, pays you the premiums plus funding. *Your Tesla finally has a job.* |
| **Trade from Earn** | Tap **Trade** on your vault, go long 5× | Lends you the margin against your Earn shares. **$0 USDC.** *Your shares keep earning while they back your trade.* |

> **The Earn vault is delta-neutral.** Spot TSLAx long plus an equal perp short, so the share price nets out. The yield is refund premiums (the vault is the LP on every pm-AMM refund market) plus perp funding.

> **Liquidated means touched. Touched means paid.** Before selling a refund, the router runs your perp's own liquidation math on-chain. If any price could liquidate you without resolving the market YES, the trade doesn't happen.

## Demo, in 60 seconds

1. **Open.** Long AMD at 3×, $20. Liquidation at `$320.90`. ([tx](https://explorer.solana.com/tx/Vhyv99JUi1bneofm2zcGsByTJriJdCXpRvoUuH1cuS3WjDwgAiMRVioaS1nA6x364SKJi2iEtX2MDfNZpZgM8pG?cluster=devnet))
2. **Protect.** One tap. YES on `AMD touches $420.92` for **$0.28**. ([tx](https://explorer.solana.com/tx/57YbTZSVzDTcmxd3jf2ygtPkLoB4WJUkP3u6Ra9zXWGJZbMhCQsHabQAh8Ggn8YMSoj3FkMFtAPRRWnYihDpDMFy?cluster=devnet))
3. **Crash.** AMD to `$317.69`. Position liquidated. ([tx](https://explorer.solana.com/tx/2kDaaaqTwuqF3LBCaWGBURedvRXCVUwjD95Us22FHtZFSu33PUbTEYBgLgd4HHbdZC1dUoaQrUFpbfu8PRnnhcTA?cluster=devnet))
4. **Paid.** Window ends, market resolves YES, **$11.98** in the wallet. Nobody touched anything. ([tx](https://explorer.solana.com/tx/2nWvBjZZ5LrvzmwJxPyyoQ8TtFTwMdozP5nsBZiCToPSY2bgM3EjnUeTREdWRf8Jk568mzFic69T3GHu3tKmNhQj?cluster=devnet))

Real devnet run, 2026-12-06. **$0.28 in. $11.98 back.**

## Market

- **~543,000** German retail traders already pay for leverage with a known worst case (turbo certificates, BaFin).
- **~$607M** of tokenized stocks on Solana, across ~1.89M holder addresses, mostly doing nothing.
- **Perps and prediction markets are merging.** Polymarket launched perps in Sep 2026. Kalshi runs them as a separate account. desk.sol runs them as one trade.
- **Tokenized stocks as margin is where venues are heading.** Ondo and Backpack take them. Phoenix says it's planned. desk.sol takes a *hedged* one that keeps earning.

## Architecture

### A refunded trade

```mermaid
sequenceDiagram
    autonumber
    actor T as Trader
    participant R as desk_router
    participant P as Perp, Phoenix-priced
    participant M as pm-AMM touch market
    participant W as Workers

    T->>R: Protect (one signature)
    R->>P: read position: margin, size, entry
    R->>R: I2 check, liquidation price at or beyond level L
    R->>M: buy YES with the premium into a program-owned escrow
    Note over P: Price wicks through level L
    P-->>T: position liquidated
    W->>M: window ends, resolve YES (price touched L)
    W->>R: claim_cover (permissionless)
    R->>T: payout in USDC, no action from the trader
```

### Programs and services

```mermaid
flowchart LR
    subgraph onchain["Solana devnet"]
        router["desk_router: refunded trades, covers, I2"]
        perpsim["desk_perp_sim: Phoenix-priced perps"]
        pmamm["pm-AMM: touch markets"]
        vault["desk_vault: hedged tokenized-stock vault"]
        spot["desk_spot: test tokenized stocks"]
    end
    phoenix[("Phoenix API: prices, markets, trader state")]
    api["api: quote, build, cover"]
    workers["workers: relay, creator, resolver, claimers, invariants"]
    web["frontend: Next.js"]

    web --> api
    api --> router
    router --> perpsim
    router --> pmamm
    vault --> pmamm
    vault --> perpsim
    spot --> vault
    phoenix --> workers
    workers --> perpsim
    workers --> pmamm
    workers --> router
    phoenix --> api
```

| Layer | What it does |
|---|---|
| `programs/desk_router` | Opens perp + refund in **one transaction**, `protect_position`, claims. Runs the liquidation check that makes "liquidated means paid" true. |
| `programs/desk_perp_sim` | Isolated-margin perps priced by the live Phoenix mark. *Phoenix has no devnet, so this stands in.* |
| `programs/desk_vault` | Delta-neutral holder vault: tokenized stock + equal perp short, funding, seeds refund markets, **lends margin against Earn shares**. |
| `programs/desk_spot` | Test tokenized stocks, the way into the vault on devnet. |
| `services/api` | Quotes and builds every transaction. `/perps`, `/refunded`, `/cover`, `/earn`, `/earn/margin`. |
| `services/workers` | Relays Phoenix prices on-chain, creates and resolves markets, pays out claims, rechecks the books every tick. |
| `frontend` | Next.js app: Trade, Earn, Your trades. |

Tested: Rust tests including a grid of 1,000+ liquidation cases, LiteSVM against the **real pm-AMM program**, and `trade_from_earn` for the vault.

## Deployed programs (Solana devnet)

| Program | Address |
|---|---|
| `desk_router` | `C2Zd81cDDYVTBggZmcpBkMkdGhy8PDH7hP1ws7NgnuR7` |
| `desk_perp_sim` | `8t5EEW3sS7TFeLtwNVyqVs1RqafKyj9VB3UDGQBCBpe3` |
| `desk_vault` | `EQm6QCiX1zHDhvDpx52Q9HZRdeDe1tgiqTv5h85Qoza7` |
| `desk_spot` | `sMu8U4xut6BpfxmHRt9L1hD9BRv5aKgevS5AerFrCbC` |
| pm-AMM *(not ours)* | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Test USDC mint | `5vy1NV2ffjn7ZSuCD727tNusJQo7NhQgsRgJnQ5ZqKzk` |

> Devnet, test USDC. Prices, markets and trader state are real Phoenix.

## Run it locally

```bash
pnpm install
cp .env.example .env          # RPC_URL, program IDs, MUSDC_MINT, DATABASE_URL, REDIS_URL
pnpm dev                      # Postgres + Redis, migrations, API (:8787), workers, frontend (:3000)

# tests
anchor build && scripts/dump-fixtures.sh
cargo test && pnpm test

# the demo above, end to end (spends devnet SOL)
API_PORT=8788 REFUND_WINDOW_S=600 REFUND_WINDOW_ALIGN_S=300 REFUND_CUTOFF_S=180 pnpm --filter @desk/api dev
API=http://localhost:8788 SYMBOL=AMD LEV=3 pnpm --filter @desk/workers exec tsx src/hours/cover-e2e.ts
```

Open `http://localhost:3000/app`. Devnet SOL from [faucet.solana.com](https://faucet.solana.com), test USDC from **Add funds** in the app.

---

<div align="center">

### desk.sol: get liquidated, get paid.

Built for the Solana Perps and Prediction Markets hackathon

</div>
