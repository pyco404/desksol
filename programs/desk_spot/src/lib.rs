//! desk_spot: devnet test stock tokens (PRD-stocks §3.1).
//!
//! One Token-2022 mint `<SYMBOL>x` per sim market, labelled "(desk test)" in its
//! metadata. `buy` takes USDC into the symbol's reserve and mints at the relayed Phoenix
//! mark × (1 + spread); `sell` burns and pays mark × (1 − spread). The mark is the sim
//! market's relay price, posted in the same transaction (≤ `max_price_age_s` old).
//!
//! The issuer carries the price risk of tokens outstanding, so buys are capped per wallet
//! and per symbol, and the admin can only withdraw reserve surplus above
//! outstanding × mark (I4). Mainnet replaces this program with a Jupiter route to the
//! real xStocks / Ondo mint.

pub mod admin;
pub mod error;
pub mod math;
pub mod state;
pub mod trade;

use anchor_lang::prelude::*;

pub use admin::*;
pub use state::*;
pub use trade::*;

declare_id!("sMu8U4xut6BpfxmHRt9L1hD9BRv5aKgevS5AerFrCbC");

#[program]
pub mod desk_spot {
    use super::*;

    pub fn init_config(ctx: Context<InitConfig>, args: ConfigArgs) -> Result<()> {
        admin::handle_init_config(ctx, args)
    }

    pub fn set_params(ctx: Context<AdminConfig>, args: ConfigArgs) -> Result<()> {
        admin::handle_set_params(ctx, args)
    }

    /// Oracle authority, each tick: is the US session open (spread tier).
    pub fn set_session(ctx: Context<SetSession>, open: bool) -> Result<()> {
        admin::handle_set_session(ctx, open)
    }

    /// Admin. Creates the symbol, its Token-2022 mint (with metadata) and USDC reserve.
    pub fn init_symbol(ctx: Context<InitSymbol>, args: InitSymbolArgs) -> Result<()> {
        admin::handle_init_symbol(ctx, args)
    }

    pub fn set_symbol(
        ctx: Context<SetSymbol>,
        max_outstanding_usd: u64,
        active: bool,
    ) -> Result<()> {
        admin::handle_set_symbol(ctx, max_outstanding_usd, active)
    }

    pub fn fund_reserve(ctx: Context<Reserve>, amount: u64) -> Result<()> {
        admin::handle_fund_reserve(ctx, amount)
    }

    pub fn withdraw_reserve(ctx: Context<Reserve>, amount: u64) -> Result<()> {
        admin::handle_withdraw_reserve(ctx, amount)
    }

    pub fn buy(ctx: Context<Trade>, usdc_in: u64, min_tokens_out: u64) -> Result<()> {
        trade::handle_buy(ctx, usdc_in, min_tokens_out)
    }

    pub fn sell(ctx: Context<Trade>, tokens: u64, min_usdc_out: u64) -> Result<()> {
        trade::handle_sell(ctx, tokens, min_usdc_out)
    }
}
