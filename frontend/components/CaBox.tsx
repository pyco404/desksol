"use client";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import s from "./CaBox.module.css";

const CA = "12uYjZJQH6dczLtowBpfC163MVmdmqG3EpZawMWwDESK";
const TICKER = "$DESK";

const STOCKS = [
  "NVDA",
  "AAPL",
  "TSLA",
  "MSFT",
  "META",
  "GOOGL",
  "AMZN",
  "NFLX",
  "COIN",
  "HOOD",
  "PLTR",
  "AMD",
];

const noop = () => () => {};

type Coin = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  sym: string;
};

/** Stock logos falling with gravity, bouncing on the bottom edge, then fading. */
function useCoinRain() {
  const [coins, setCoins] = useState<Coin[]>([]);
  const raf = useRef(0);
  const live = useRef<Coin[]>([]);
  const spawn = useCallback((n: number) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const W = innerWidth;
    for (let i = 0; i < n; i++)
      live.current.push({
        id: Math.random(),
        x: Math.random() * W,
        y: -60 - Math.random() * 400,
        vx: (Math.random() - 0.5) * 3,
        vy: Math.random() * 2,
        r: 0,
        rot: Math.random() * 360,
        vr: (Math.random() - 0.5) * 12,
        sym: STOCKS[(Math.random() * STOCKS.length) | 0],
      });
    cancelAnimationFrame(raf.current);
    let frames = 0;
    const step = () => {
      const H = innerHeight - 44;
      for (const c of live.current) {
        c.vy += 0.45;
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vr;
        if (c.y > H) {
          c.y = H;
          c.vy *= -0.45;
          c.vx *= 0.8;
          c.vr *= 0.7;
        }
      }
      frames++;
      if (frames > 240) live.current = live.current.filter((c) => (c.r += 0.04) < 1);
      setCoins([...live.current]);
      if (live.current.length) raf.current = requestAnimationFrame(step);
    };
    step();
  }, []);
  return { coins, spawn };
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const CopyIcon = () => (
  <svg {...iconProps}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
);

const CheckIcon = () => (
  <svg {...iconProps} strokeWidth={2.5}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export function CaBox({
  className = "",
  compact = false,
}: {
  className?: string;
  /** Just the address and a copy icon, in the surrounding text style (for footers). */
  compact?: boolean;
}) {
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const { coins, spawn } = useCoinRain();
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CA);
    } catch {}
    setToast("Contract address copied.");
    setCopied(true);
    spawn(18);
    setTimeout(() => {
      setToast("");
      setCopied(false);
    }, 2400);
  };

  return (
    <>
      {compact ? (
        <span className={`${s.inline} ${className}`}>
          <span className={s.inlineText}>{TICKER}: {CA}</span>
          <button
            type="button"
            className={s.inlineCopy}
            onClick={copy}
            aria-label={copied ? "Contract address copied" : "Copy contract address"}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
        </span>
      ) : (
        <div className={`${s.addr} ${className}`}>
          <span className={`mono ${s.addrLabel}`}>Contract address</span>
          <div className={s.addrRow}>
            <code className={`mono ${s.addrText}`}>{CA}</code>
            <button
              type="button"
              className={s.addrCopy}
              onClick={copy}
              aria-label={copied ? "Contract address copied" : "Copy contract address"}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </button>
          </div>
          <span className={`mono ${s.ticker}`}>{TICKER}</span>
        </div>
      )}

      {mounted &&
        createPortal(
          <>
            <div className={s.rain} aria-hidden>
              {coins.map((c) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={c.id}
                  src={`/logos/${c.sym}.svg`}
                  alt=""
                  className={s.coin}
                  style={{
                    transform: `translate(${c.x}px, ${c.y}px) rotate(${c.rot}deg)`,
                    opacity: 1 - c.r,
                  }}
                />
              ))}
            </div>
            <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status">
              {toast}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
