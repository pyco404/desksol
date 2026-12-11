import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CaBox } from "@/components/CaBox";
import { AppNav, AppNavShell, ConnectDialog } from "@/components/app/AppNav";
import { WalletProvider } from "@/lib/wallet";
import "./app.css";

export const metadata: Metadata = {
  title: { default: "This week · desk.sol", template: "%s · desk.sol" },
  description:
    "Earnings trades with a fixed max loss, and Up/Down on any listed market with a refund if liquidated, settled on Solana.",
};

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <WalletProvider>
      <div className="app">
        <a href="#main" className="skip">
          Skip to content
        </a>
        <Suspense fallback={<AppNavShell />}>
          <AppNav />
        </Suspense>
        <main id="main">{children}</main>
        <footer className="afoot">
          <div className="afoot-in awrap">
            <CaBox compact className="afoot-ca" />
            <span>
              desk.sol runs on Solana devnet with test USDC. Nothing here is real money. Earnings
              protection and every hour are resolved by desk.sol under their published rules.
            </span>
            <nav aria-label="Legal">
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
              <a href="https://x.com/deskdotsol" target="_blank" rel="noopener noreferrer">X</a>
            </nav>
          </div>
        </footer>
        <ConnectDialog />
      </div>
    </WalletProvider>
  );
}
