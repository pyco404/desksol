import Link from "next/link";
import { Wordmark } from "@/components/Mark";

export default function NotFound() {
  return (
    <main className="legal">
      <Link href="/" aria-label="desk.sol home" style={{ textDecoration: "none" }}>
        <Wordmark />
      </Link>
      <h1>This page doesn&apos;t exist.</h1>
      <p className="muted">The link may be old, or the moment may have moved.</p>
      <p>
        <Link href="/app" className="btn btn-paper">
          See this week
        </Link>
      </p>
    </main>
  );
}
