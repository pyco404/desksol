"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { CaBox } from "./CaBox";
import { Mark } from "./Mark";
import { StockCycler } from "./StockCycler";
import { ShaderImage, type ShaderHandle } from "./ShaderImage";
import { gsap, ScrollTrigger, reducedMotion } from "./motion";

/**
 * Load: the field resolves out of a dot matrix, centre first.
 * Scroll: fly into the dark door; its darkness becomes the next section.
 */
export function Hero() {
  const section = useRef<HTMLElement>(null);
  const shader = useRef<ShaderHandle>(null);

  useEffect(() => {
    if (reducedMotion()) {
      shader.current?.setDots(1);
      return;
    }
    const ctx = gsap.context(() => {
      const intro = { d: 0 };
      gsap.to(intro, { d: 1, duration: 2.2, ease: "power2.inOut", delay: 0.15, onUpdate: () => shader.current?.setDots(intro.d) });
      gsap.from(".hero-name > *", { opacity: 0, y: 24, filter: "blur(8px)", duration: 1, ease: "power3.out", stagger: 0.08, delay: 1.1 });
      gsap.from(".hero-foot > *", { opacity: 0, y: 16, duration: 0.8, ease: "power3.out", stagger: 0.08, delay: 1.5 });

      // Scroll (pinned): fly into the door. Its dark interior IS the next section's background:
      // as the door fills the screen the photo fades and the section underneath is already there.
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: "+=120%",
          pin: true,
          scrub: 0.7,
          onUpdate: (s) => {
            shader.current?.setProgress(s.progress);
            section.current?.style.setProperty("--p", String(s.progress));
            section.current?.classList.toggle("hero-done", s.progress > 0.995);
          },
        },
      });
      tl.to(".hero-name", { scale: 0.6, y: "18vh", opacity: 0, ease: "power2.in", duration: 0.15 }, 0);
      tl.to(".hero-foot", { y: 60, opacity: 0, ease: "power2.in", duration: 0.1 }, 0);
      tl.to(".hero-cue", { opacity: 0, duration: 0.05 }, 0);
      tl.to({}, { duration: 1 }, 0);
    }, section);
    return () => {
      ctx.revert();
      ScrollTrigger.refresh();
    };
  }, []);

  return (
    <section ref={section} className="hero" aria-labelledby="hero-title">
      {/* The photo's own lockup (mark + desk.sol in the sky) is the hero name; it resolves with the dots. */}
      <ShaderImage
        ref={shader}
        src="/brand/hero.png"
        mode={0}
        focus={[0.5, 0.62]}
        zoom={1.25}
        initialDots={0}
        patch={[0.34, 0.37, 0.66, 0.54]}
        patchOffset={[0.3, 0]}
        patchMaxWidth={820}
        className="hero-canvas"
      />
      <div className="hero-name">
        <p className="hero-wordmark hero-wordmark-m" aria-hidden="true"><Mark /><span>desk.sol</span></p>
        <p className="hero-tag">Wall Street&rsquo;s trading desk, in your wallet.</p>
      </div>
      <p className="hero-cue" aria-hidden="true"><span />Scroll to step through</p>
      <div className="hero-foot">
        <h1 id="hero-title">
          <span className="sr-only">Tokenized stock perps that pay you back.</span>
          <span aria-hidden="true">Tokenized <StockCycler /><br />perps that pay you back.</span>
        </h1>
        <div className="hero-side">
          <p className="hero-sub">Long Nvidia. Short Tesla. Protect any trade in one tap. Get liquidated, get paid.</p>
          <div className="hero-ctas">
            <Link href="/app" className="btn btn-paper">Open the app</Link>
            <a href="#how" className="btn btn-ghost">How it works</a>
          </div>
          <CaBox />
        </div>
      </div>
    </section>
  );
}
