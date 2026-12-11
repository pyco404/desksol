//! desk_perp_sim: the devnet stand-in for Phoenix Rise (PRD R1, §6.1).
//!
//! Mirrors the isolated-subaccount semantics desk.sol relies on: one position per
//! event trade, collateral moved in at open, and a loss capped at that collateral.
//! Counterparty is an LP vault. Prices come from a relayer key (`post_prices`; on devnet
//! the Phoenix mainnet mark price) or from Pyth pull accounts, per market, or from an
//! admin override on deployments initialised with `allow_override` (devnet only).

pub mod error;
pub mod instructions;
pub mod math;
pub mod oracle;
pub mod state;

use anchor_lang::prelude::*;

pub use instructions::*;
pub use state::*;

declare_id!("8t5EEW3sS7TFeLtwNVyqVs1RqafKyj9VB3UDGQBCBpe3");

#[program]
pub mod desk_perp_sim {
    use super::*;

    pub fn init_config(
        ctx: Context<InitConfig>,
        oracle_authority: Pubkey,
        pyth_receiver: Pubkey,
        max_price_age_s: u32,
        allow_override: bool,
    ) -> Result<()> {
        admin::handle_init_config(ctx, oracle_authority, pyth_receiver, max_price_age_s, allow_override)
    }

    pub fn set_oracle_authority(ctx: Context<AdminConfig>, oracle_authority: Pubkey) -> Result<()> {
        admin::handle_set_oracle_authority(ctx, oracle_authority)
    }

    pub fn post_prices<'info>(ctx: Context<'info, PostPrices<'info>>, prices: Vec<RelayPrice>) -> Result<()> {
        relay::handle_post_prices(ctx, prices)
    }

    pub fn init_market(ctx: Context<InitMarket>, symbol: String, params: MarketParams) -> Result<()> {
        admin::handle_init_market(ctx, symbol, params)
    }

    pub fn update_market(ctx: Context<AdminMarket>, params: MarketParams) -> Result<()> {
        admin::handle_update_market(ctx, params)
    }

    pub fn set_price_override(ctx: Context<AdminMarket>, price_e8: u64) -> Result<()> {
        admin::handle_set_price_override(ctx, price_e8)
    }

    pub fn fund_vault(ctx: Context<FundVault>, amount: u64) -> Result<()> {
        admin::handle_fund_vault(ctx, amount)
    }

    pub fn withdraw_vault(ctx: Context<WithdrawVault>, amount: u64) -> Result<()> {
        admin::handle_withdraw_vault(ctx, amount)
    }

    pub fn open_isolated(
        ctx: Context<OpenIsolated>,
        nonce: u64,
        side: Side,
        margin: u64,
        leverage_bps: u32,
        delegate: Pubkey,
    ) -> Result<()> {
        position::handle_open_isolated(ctx, nonce, side, margin, leverage_bps, delegate)
    }

    pub fn close(ctx: Context<Settle>) -> Result<()> {
        position::handle_close(ctx)
    }

    pub fn liquidate(ctx: Context<Settle>) -> Result<()> {
        position::handle_liquidate(ctx)
    }
}
