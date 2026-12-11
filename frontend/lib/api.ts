import { deskApi, DeskApiError } from "@desk/sdk";

/** desk-api base. Local default matches services/api (API_PORT 8787). */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
export const CHAIN = "solana:devnet" as const;
export const MUSDC_MINT = process.env.NEXT_PUBLIC_MUSDC_MINT ?? "5vy1NV2ffjn7ZSuCD727tNusJQo7NhQgsRgJnQ5ZqKzk";

export const api = deskApi(API_URL);

/** The server's own words when it has them; brand-voice fallback otherwise. */
export function errorText(e: unknown, fallback = "That didn't go through. Nothing was charged. Try again?"): string {
  if (e instanceof DeskApiError) return e.message;
  return fallback;
}

export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;
