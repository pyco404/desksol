"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "./Mark";

const LINKS = [
  { id: "how", label: "How it works" },
  { id: "why", label: "Why desk.sol" },
  { id: "product", label: "Product" },
];

/*
 * Clear over the hero photo, turns into a solid ruled bar once you leave it.
 * Hides while you scroll down, comes back on scroll up. The section you're in is marked.
 */
export function Nav() {
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setSolid(y > 40);
      setHidden(y > 600 && y > last + 4);
      if (y < last - 4) setHidden(false);
      last = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    LINKS.forEach((l) => {
      const el = document.getElementById(l.id);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);

  return (
    <header className={`nav-wrap${solid ? " is-solid" : ""}${hidden && !open ? " is-hidden" : ""}`}>
      <nav className="nav" aria-label="Main">
        <Link href="/" className="nav-home" aria-label="desk.sol home">
          <Wordmark />
        </Link>
        <ul className="nav-links">
          {LINKS.map((l) => (
            <li key={l.id}>
              <a href={`#${l.id}`} aria-current={active === l.id ? "location" : undefined}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <Link href="/app" className="nav-cta">
          Open the app <span aria-hidden="true">→</span>
        </Link>
        <button className="nav-burger" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Menu"}
        </button>
      </nav>
      {open && (
        <div id="mobile-menu" className="nav-mobile" onClick={() => setOpen(false)}>
          {LINKS.map((l) => (
            <a key={l.id} href={`#${l.id}`}>{l.label}</a>
          ))}
          <Link href="/app" className="btn btn-paper">Open the app</Link>
        </div>
      )}
    </header>
  );
}
