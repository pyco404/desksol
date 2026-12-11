//! desk_router: one event trade = an isolated perp leg on `desk_perp_sim` plus a YES
//! protection position on the pm-AMM, opened atomically under an on-chain max loss
//! (PRD §3.1, §6.2).
//!
//! Custody:
//! - The perp position belongs to the user. The trade PDA is only its delegate, so it can
//!   close the position, and the sim pays the payout to the user.
//! - The protection tokens sit in escrow accounts owned by the trade PDA, because
//!   `claim_winnings` needs the holder's signature and claims must run without the user.
//!   Claiming forwards every unit of USDC to the user and closes the escrows.
//!
//! The cap: at open, the router measures the user's USDC balance before and after both
//! legs and refuses the trade if more than `max_loss` left the wallet. After open, the
//! user can only receive: the sim floors the perp payout at 0 and protection only pays.
//!
//! v2 (PRD v2 §5.2) adds Hourly Up/Down positions (`take_hour` / `claim_hour`, escrowed the
//! same way) and refunded trades: `open_event_trade` on an hour's touch market followed by
//! `register_refunded_trade`, which proves "liquidated ⇒ touched ⇒ refunded" at open.

pub mod error;
pub mod instructions;
pub mod pm;
pub mod state;

use anchor_lang::prelude::*;

pub use instructions::*;
pub use state::*;

declare_id!("C2Zd81cDDYVTBggZmcpBkMkdGhy8PDH7hP1ws7NgnuR7");

#[program]
pub mod desk_router {
    use super::*;

    pub fn init_config(ctx: Context<InitConfig>, args: ConfigArgs) -> Result<()> {
        admin::handle_init_config(ctx, args)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, args: ConfigArgs) -> Result<()> {
        admin::handle_update_config(ctx, args)
    }

    pub fn open_event_trade(ctx: Context<OpenEventTrade>, args: OpenArgs) -> Result<()> {
        open::handle_open(ctx, args)
    }

    /// Keeper from `window_close` on, or the trade's user at any time.
    pub fn close_event_trade(ctx: Context<ClosePerp>) -> Result<()> {
        close::handle_close(ctx, close::Mode::KeeperOrUser)
    }

    /// Anyone, from `window_close + grace` on.
    pub fn force_close(ctx: Context<ClosePerp>) -> Result<()> {
        close::handle_close(ctx, close::Mode::Force)
    }

    /// Anyone, when the sim says the position is liquidatable.
    pub fn liquidate_event_trade(ctx: Context<ClosePerp>) -> Result<()> {
        close::handle_close(ctx, close::Mode::Liquidate)
    }

    /// Anyone. Records a position a third party liquidated directly on the sim.
    pub fn sync_closed_position(ctx: Context<SyncClosed>) -> Result<()> {
        close::handle_sync_closed(ctx)
    }

    /// Anyone, once the pm-AMM market is resolved.
    pub fn claim_protection(ctx: Context<ClaimProtection>) -> Result<()> {
        claim::handle_claim(ctx)
    }

    // ---- v2: hours (PRD v2 §5.2)

    /// Admin. Creates or updates the HourConfig PDA.
    pub fn set_hour_config(ctx: Context<SetHourConfig>, args: HourConfigArgs) -> Result<()> {
        hour::handle_set_hour_config(ctx, args)
    }

    /// Market creator. One book per symbol per hour, bound to its Up/Down market.
    pub fn init_hour_book(ctx: Context<InitHourBook>, args: InitHourBookArgs) -> Result<()> {
        hour::handle_init_hour_book(ctx, args)
    }

    /// Market creator, once per direction: the touch market and level refunds settle on.
    pub fn set_touch_market(ctx: Context<SetTouchMarket>, dir: TouchDir, level_e8: u64) -> Result<()> {
        hour::handle_set_touch_market(ctx, dir, level_e8)
    }

    /// User. Up = YES, Down = NO on the hour's market, into an escrow the position owns.
    pub fn take_hour(ctx: Context<TakeHour>, args: TakeHourArgs) -> Result<()> {
        hour::handle_take_hour(ctx, args)
    }

    /// Anyone, once the hour's market is resolved. Pays the user.
    pub fn claim_hour(ctx: Context<ClaimHour>) -> Result<()> {
        hour::handle_claim_hour(ctx)
    }

    /// User, right after `open_event_trade` in the same transaction: binds the trade to an
    /// hour's touch market and checks its liquidation price sits at or beyond the level.
    pub fn register_refunded_trade(ctx: Context<RegisterRefundedTrade>) -> Result<()> {
        hour::handle_register_refunded_trade(ctx)
    }

    // ---- v4: cover for positions that are already open

    /// User. Buys a refund window's touch-market YES for one of their open positions,
    /// after checking its liquidation price sits at or beyond the level (I2).
    pub fn protect_position(ctx: Context<ProtectPosition>, args: ProtectArgs) -> Result<()> {
        cover::handle_protect_position(ctx, args)
    }

    /// Anyone, once the touch market is resolved. Pays the user.
    pub fn claim_cover(ctx: Context<ClaimCover>) -> Result<()> {
        cover::handle_claim_cover(ctx)
    }
}
