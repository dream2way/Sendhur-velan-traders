"use client";

import Link from "next/link";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SiteChrome>
      <main className="not-found-page shell">
        <span className="eyebrow">Atelier Notice</span>
        <h1>Something interrupted your sleep suite view.</h1>
        <p>
          {error.message || "An unexpected client error occurred. Please try reloading this view."}
        </p>
        <div className="not-found-actions">
          <Button type="button" onClick={reset}>
            Try again
          </Button>
          <Link href="/">
            <Button type="button" variant="gold">
              Return home
            </Button>
          </Link>
        </div>
      </main>
    </SiteChrome>
  );
}
