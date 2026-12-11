import Link from "next/link";
import { Nav } from "@/components/Nav";
import { Hero } from "@/components/Hero";
import { World } from "@/components/World";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Wordmark } from "@/components/Mark";

const STATS = [
  {
    n: "$344M",
    t: "lost by retail to forced liquidations on Hyperliquid's ten biggest markets. Not a cent came back. On desk.sol, it does.",
    src: "Jia, Moallemi et al., AFT 2026",
    href: "https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.AFT.2026.36",
  },
  {
    n: "2 tabs",
    t: "Polymarket and Kalshi put perps next to their prediction markets. We put them in the same trade.",
    src: "Decrypt, Sep 2026",
    href: "https://decrypt.co/377483",
  },
  {
    n: "543,000",
    t: "Germans trade leverage with a fixed worst case. On-chain, nobody built it. So we did.",
    src: "BaFin",
    href: "https://www.bafin.de/SharedDocs/Downloads/EN/Aufsichtsrecht/Verfuegungen/dl_vf_allgemeinverfuegung_turbo_zertifikate_en.pdf",
  },
];

const FEATURES = [
  { img: "/brand/hero.png", pos: "50% 100%", t: "Already in a trade? Protect it.", b: "One tap on any open position buys its own liquidation market. No reopening, no new trade. Phoenix mainnet positions are next." },
  { img: "/brand/reader-wave.jpg", pos: "60% 40%", t: "Your worst case is on the button.", b: "Refund $60, cost $3, before you sign. We don't bury numbers in the docs. We put them on the button." },
  { img: "/brand/monitor-meadow.jpg", pos: "50% 72%", t: "A prediction market on your own trade.", b: "Will this trade get liquidated? We price that question, sell you the answer and settle it on Phoenix's price." },
  { img: null, pos: "", t: "Liquidated? Paid.", b: "The market resolves and USDC hits your wallet. Stock holders backed it from a hedged vault and earned the fee. Everyone wins except the wick." },
];

export default function Home() {
  return (
    <>
      <SmoothScroll />
      <Nav />
      <main>
        <Hero />
        <World />

        <div className="stack-strip">
          <p className="stack-label">Built on</p>
          <ul>
            <li><img className="plogo" src="/partners/solana.svg" alt="" />Solana</li>
            <li>Phoenix</li>
            <li><img className="plogo" src="/partners/usdc.svg" alt="" />USDC</li>
          </ul>
        </div>

        <section id="why" className="section problem" aria-labelledby="problem-title">
          <p className="kicker">The problem</p>
          <h2 id="problem-title" className="two-tone">
            Retail lost $344M to liquidations.{" "}
            <span>We took it personally.</span>
          </h2>
          <ul className="stats">
            {STATS.map((s) => (
              <li key={s.n}>
                <p className="stat-n">{s.n}</p>
                <p>{s.t}</p>
                <a href={s.href} target="_blank" rel="noreferrer" className="source">
                  Source: {s.src}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section id="product" className="section features" aria-labelledby="features-title">
          <p className="kicker">The product</p>
          <h2 id="features-title" className="two-tone">
            One trade. Two markets.{" "}
            <span>Zero excuses.</span>
          </h2>
          <ul className="feature-cards">
            {FEATURES.map((f, i) => (
              <li
                key={f.t}
                className={`feature-card fc-${i}${f.img ? "" : " fc-dots"}`}
                style={f.img ? { backgroundImage: `url(${f.img})`, backgroundPosition: f.pos } : undefined}
              >
                <h3>{f.t}</h3>
                {!f.img && (
                  <div className="receipt" aria-hidden="true">
                    <p className="receipt-top"><span className="mono">NVDA 10×</span><span>Liquidated</span></p>
                    <p className="receipt-amt mono">+60.00 <span>USDC refund</span></p>
                    <p className="receipt-row"><span>Worst case</span><span className="mono">$40.00</span></p>
                    <p className="receipt-row"><span>Sent to</span><span className="mono">7xKp…9fQa</span></p>
                  </div>
                )}
                <p>{f.b}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-top">
          <div className="footer-brand">
            <Wordmark />
            <p>Perps that pay you back. Settled on Solana.</p>
          </div>
          <nav aria-label="Product" className="footer-col">
            <p>Product</p>
            <a href="#how">How it works</a>
            <a href="#why">Why desk.sol</a>
            <a href="#product">Features</a>
          </nav>
          <nav aria-label="Legal" className="footer-col">
            <p>Legal</p>
            <Link href="/architecture">Architecture</Link>
            <Link href="/terms">Terms of Service</Link>
            <Link href="/privacy">Privacy Policy</Link>
          </nav>
          <nav aria-label="Follow" className="footer-col">
            <p>Follow</p>
            <a href="https://x.com/deskdotsol" target="_blank" rel="noopener noreferrer">X (Twitter)</a>
          </nav>
        </div>
        <p className="footer-giant" aria-hidden="true">desk.sol</p>
        <div className="footer-bottom">

          <p className="footer-copy">© 2026 desk.sol <a href="#top" className="footer-top-link">Back to top ↑</a></p>
        </div>
      </footer>
    </>
  );
}
