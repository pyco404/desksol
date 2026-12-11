/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/desk_perp_sim.json`.
 */
export type DeskPerpSim = {
  "address": "8t5EEW3sS7TFeLtwNVyqVs1RqafKyj9VB3UDGQBCBpe3",
  "metadata": {
    "name": "deskPerpSim",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "desk.sol devnet perp simulator: isolated, Pyth-priced, mUSDC-margined"
  },
  "instructions": [
    {
      "name": "close",
      "discriminator": [
        98,
        165,
        201,
        177,
        108,
        65,
        206,
        96
      ],
      "accounts": [
        {
          "name": "signer",
          "docs": [
            "Owner or delegate for `close`; anyone for `liquidate`."
          ],
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "position.nonce",
                "account": "simPosition"
              }
            ]
          }
        },
        {
          "name": "owner",
          "writable": true,
          "relations": [
            "position"
          ]
        },
        {
          "name": "ownerToken",
          "docs": [
            "Payout always goes to the owner, never to the delegate or liquidator."
          ],
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "oracle",
          "optional": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "fundVault",
      "discriminator": [
        26,
        33,
        207,
        242,
        119,
        108,
        134,
        73
      ],
      "accounts": [
        {
          "name": "funder",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "funderToken",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initConfig",
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "oracleAuthority",
          "type": "pubkey"
        },
        {
          "name": "pythReceiver",
          "type": "pubkey"
        },
        {
          "name": "maxPriceAgeS",
          "type": "u32"
        },
        {
          "name": "allowOverride",
          "type": "bool"
        }
      ]
    },
    {
      "name": "initMarket",
      "discriminator": [
        33,
        253,
        15,
        116,
        89,
        25,
        127,
        236
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "symbol",
          "type": "string"
        },
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "marketParams"
            }
          }
        }
      ]
    },
    {
      "name": "liquidate",
      "discriminator": [
        223,
        179,
        226,
        125,
        48,
        46,
        39,
        74
      ],
      "accounts": [
        {
          "name": "signer",
          "docs": [
            "Owner or delegate for `close`; anyone for `liquidate`."
          ],
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "position.nonce",
                "account": "simPosition"
              }
            ]
          }
        },
        {
          "name": "owner",
          "writable": true,
          "relations": [
            "position"
          ]
        },
        {
          "name": "ownerToken",
          "docs": [
            "Payout always goes to the owner, never to the delegate or liquidator."
          ],
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "oracle",
          "optional": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "openIsolated",
      "discriminator": [
        51,
        128,
        208,
        33,
        171,
        202,
        14,
        162
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "owner",
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "arg",
                "path": "nonce"
              }
            ]
          }
        },
        {
          "name": "ownerToken",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "oracle",
          "optional": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "nonce",
          "type": "u64"
        },
        {
          "name": "side",
          "type": {
            "defined": {
              "name": "side"
            }
          }
        },
        {
          "name": "margin",
          "type": "u64"
        },
        {
          "name": "leverageBps",
          "type": "u32"
        },
        {
          "name": "delegate",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "postPrices",
      "discriminator": [
        146,
        10,
        82,
        85,
        53,
        250,
        47,
        248
      ],
      "accounts": [
        {
          "name": "oracleAuthority",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "prices",
          "type": {
            "vec": {
              "defined": {
                "name": "relayPrice"
              }
            }
          }
        }
      ]
    },
    {
      "name": "setOracleAuthority",
      "discriminator": [
        39,
        155,
        66,
        106,
        213,
        226,
        114,
        174
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "oracleAuthority",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "setPriceOverride",
      "discriminator": [
        79,
        49,
        167,
        8,
        176,
        138,
        254,
        222
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "priceE8",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateMarket",
      "discriminator": [
        153,
        39,
        2,
        197,
        179,
        50,
        199,
        217
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "marketParams"
            }
          }
        }
      ]
    },
    {
      "name": "withdrawVault",
      "discriminator": [
        135,
        7,
        237,
        120,
        149,
        94,
        95,
        7
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "to",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "simMarket",
      "discriminator": [
        195,
        177,
        58,
        194,
        21,
        194,
        66,
        29
      ]
    },
    {
      "name": "simPosition",
      "discriminator": [
        71,
        13,
        103,
        56,
        28,
        57,
        175,
        32
      ]
    }
  ],
  "events": [
    {
      "name": "positionClosed",
      "discriminator": [
        157,
        163,
        227,
        228,
        13,
        97,
        138,
        121
      ]
    },
    {
      "name": "positionOpened",
      "discriminator": [
        237,
        175,
        243,
        230,
        147,
        117,
        101,
        121
      ]
    },
    {
      "name": "pricesPosted",
      "discriminator": [
        111,
        118,
        191,
        29,
        119,
        71,
        176,
        142
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "notAdmin",
      "msg": "Only the admin can do this"
    },
    {
      "code": 6001,
      "name": "notOwnerOrDelegate",
      "msg": "Only the position owner or its delegate can close"
    },
    {
      "code": 6002,
      "name": "marketInactive",
      "msg": "Market is not active"
    },
    {
      "code": 6003,
      "name": "badLeverage",
      "msg": "Leverage must be between 1x and the market maximum"
    },
    {
      "code": 6004,
      "name": "zeroMargin",
      "msg": "Margin must be greater than zero"
    },
    {
      "code": 6005,
      "name": "openInterestCap",
      "msg": "Open interest cap reached"
    },
    {
      "code": 6006,
      "name": "vaultInsufficient",
      "msg": "Vault cannot reserve this position's maximum payout"
    },
    {
      "code": 6007,
      "name": "overrideDisabled",
      "msg": "Price overrides are disabled on this deployment"
    },
    {
      "code": 6008,
      "name": "oracleMissing",
      "msg": "A Pyth price account is required"
    },
    {
      "code": 6009,
      "name": "oracleOwner",
      "msg": "Price account is not owned by the Pyth receiver"
    },
    {
      "code": 6010,
      "name": "oracleMalformed",
      "msg": "Price account data is malformed"
    },
    {
      "code": 6011,
      "name": "oracleUnverified",
      "msg": "Price update is not fully verified"
    },
    {
      "code": 6012,
      "name": "oracleFeedMismatch",
      "msg": "Price account is for a different feed"
    },
    {
      "code": 6013,
      "name": "oracleStale",
      "msg": "Price is stale"
    },
    {
      "code": 6014,
      "name": "oracleBadPrice",
      "msg": "Price is not positive"
    },
    {
      "code": 6015,
      "name": "notLiquidatable",
      "msg": "Position is not liquidatable"
    },
    {
      "code": 6016,
      "name": "withdrawLocked",
      "msg": "Withdrawal would dip into locked collateral"
    },
    {
      "code": 6017,
      "name": "badSymbol",
      "msg": "Symbol must be 1–16 ASCII bytes"
    },
    {
      "code": 6018,
      "name": "badParam",
      "msg": "Parameter out of range"
    },
    {
      "code": 6019,
      "name": "notOracleAuthority",
      "msg": "Only the oracle authority can post prices"
    },
    {
      "code": 6020,
      "name": "relayFromFuture",
      "msg": "Relayed price is from the future"
    },
    {
      "code": 6021,
      "name": "relayAccounts",
      "msg": "Each relayed price needs exactly one writable market account"
    },
    {
      "code": 6022,
      "name": "overflow",
      "msg": "Math overflow"
    }
  ],
  "types": [
    {
      "name": "config",
      "docs": [
        "Global settings. One per program."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "docs": [
              "Collateral mint (mUSDC on devnet)."
            ],
            "type": "pubkey"
          },
          {
            "name": "vault",
            "docs": [
              "PDA token account holding LP liquidity and all open margin."
            ],
            "type": "pubkey"
          },
          {
            "name": "pythReceiver",
            "docs": [
              "Owner every Pyth price account must have (the Pyth receiver program)."
            ],
            "type": "pubkey"
          },
          {
            "name": "maxPriceAgeS",
            "docs": [
              "Oldest acceptable Pyth publish_time, in seconds."
            ],
            "type": "u32"
          },
          {
            "name": "allowOverride",
            "docs": [
              "Devnet only. Set at init and immutable: when false, overrides can never be used."
            ],
            "type": "bool"
          },
          {
            "name": "locked",
            "docs": [
              "Collateral the vault must keep: Σ(margin + max profit) over open positions."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "oracleAuthority",
            "docs": [
              "Signs relayed prices (`post_prices`). Kept apart from admin so a hot relayer key",
              "can't move funds or change market parameters."
            ],
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "marketParams",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "feedId",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "maxLeverageBps",
            "type": "u32"
          },
          {
            "name": "mmBps",
            "type": "u16"
          },
          {
            "name": "takerFeeBps",
            "type": "u16"
          },
          {
            "name": "maxOpenInterest",
            "type": "u64"
          },
          {
            "name": "maxProfitBps",
            "type": "u32"
          },
          {
            "name": "priceSource",
            "type": {
              "defined": {
                "name": "priceSource"
              }
            }
          },
          {
            "name": "active",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "positionClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "position",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "exitPriceE8",
            "type": "u64"
          },
          {
            "name": "pnl",
            "type": "i64"
          },
          {
            "name": "closeFee",
            "type": "u64"
          },
          {
            "name": "payout",
            "type": "u64"
          },
          {
            "name": "liquidated",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "positionOpened",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "position",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "delegate",
            "type": "pubkey"
          },
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "side",
            "type": {
              "defined": {
                "name": "side"
              }
            }
          },
          {
            "name": "margin",
            "type": "u64"
          },
          {
            "name": "notional",
            "type": "u64"
          },
          {
            "name": "entryPriceE8",
            "type": "u64"
          },
          {
            "name": "liqPriceE8",
            "type": "u64"
          },
          {
            "name": "openFee",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "priceSource",
      "docs": [
        "Where a market reads its price."
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "relay"
          },
          {
            "name": "pyth"
          }
        ]
      }
    },
    {
      "name": "pricesPosted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "count",
            "type": "u16"
          },
          {
            "name": "skipped",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "relayPrice",
      "docs": [
        "One relayed price. `source_slot` is the slot on the source chain (Phoenix mainnet)",
        "the price was read at, kept on-chain as public evidence."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "priceE8",
            "type": "u64"
          },
          {
            "name": "publishTs",
            "type": "i64"
          },
          {
            "name": "sourceSlot",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "side",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "up"
          },
          {
            "name": "down"
          }
        ]
      }
    },
    {
      "name": "simMarket",
      "docs": [
        "One perp market, mirrored from Phoenix by market-sync."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "symbol",
            "docs": [
              "ASCII, zero-padded."
            ],
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          },
          {
            "name": "feedId",
            "docs": [
              "Pyth price feed id."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "maxLeverageBps",
            "docs": [
              "Max leverage in bps of 1x (200_000 = 20x)."
            ],
            "type": "u32"
          },
          {
            "name": "mmBps",
            "docs": [
              "Maintenance margin, bps of notional."
            ],
            "type": "u16"
          },
          {
            "name": "takerFeeBps",
            "docs": [
              "Taker fee, bps of notional, charged on open and on close."
            ],
            "type": "u16"
          },
          {
            "name": "maxOpenInterest",
            "docs": [
              "Open interest cap in collateral base units of notional (0 = no cap)."
            ],
            "type": "u64"
          },
          {
            "name": "openInterest",
            "type": "u64"
          },
          {
            "name": "maxProfitBps",
            "docs": [
              "Profit ceiling per position, bps of notional (5_000 = a 50% move). The vault",
              "reserves this much at open so it can always pay."
            ],
            "type": "u32"
          },
          {
            "name": "overridePriceE8",
            "docs": [
              "Devnet override price (8 dp). 0 = use `price_source`. Beats every other source."
            ],
            "type": "u64"
          },
          {
            "name": "priceSource",
            "type": {
              "defined": {
                "name": "priceSource"
              }
            }
          },
          {
            "name": "relayPriceE8",
            "docs": [
              "Last relayed price (8 dp), its source publish time and source-chain slot (evidence)."
            ],
            "type": "u64"
          },
          {
            "name": "relayPublishTs",
            "type": "i64"
          },
          {
            "name": "relaySourceSlot",
            "type": "u64"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "simPosition",
      "docs": [
        "One isolated position. Exactly one per event trade; closed (and rent refunded) on exit."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "delegate",
            "docs": [
              "May close on the owner's behalf (the router PDA). Funds always go to `owner`."
            ],
            "type": "pubkey"
          },
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "side",
            "type": {
              "defined": {
                "name": "side"
              }
            }
          },
          {
            "name": "margin",
            "type": "u64"
          },
          {
            "name": "notional",
            "type": "u64"
          },
          {
            "name": "entryPriceE8",
            "type": "u64"
          },
          {
            "name": "maxProfit",
            "docs": [
              "Profit ceiling reserved in the vault at open."
            ],
            "type": "u64"
          },
          {
            "name": "openedAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
