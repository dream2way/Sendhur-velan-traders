"use client";

import Link from "next/link";
import { useEffect } from "react";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";

export function NotFoundView() {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Sleep System Not Found | Sendhur Velan Traders";
    const existingMeta = document.querySelector('meta[name="robots"]');
    const prevContent = existingMeta?.getAttribute("content") ?? null;
    const robotsMeta = existingMeta ?? document.createElement("meta");
    if (!existingMeta) {
      robotsMeta.setAttribute("name", "robots");
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute("content", "noindex, follow");

    return () => {
      document.title = prevTitle;
      if (!existingMeta) {
        robotsMeta.remove();
      } else if (prevContent !== null) {
        existingMeta.setAttribute("content", prevContent);
      } else {
        existingMeta.removeAttribute("content");
      }
    };
  }, []);

  return (
    <SiteChrome>
      <main className="not-found-page shell">
        <span className="eyebrow">404 · Sanctuary Not Found</span>
        <h1>We could not locate that sleep system.</h1>
        <p>
          The mattress or page you requested may have been moved, renamed, or retired from our
          atelier collection.
        </p>
        <div className="not-found-actions">
          <Link href="/catalog">
            <Button>Explore all mattresses</Button>
          </Link>
          <Link href="/">
            <Button variant="gold">Return home</Button>
          </Link>
        </div>
      </main>
    </SiteChrome>
  );
}
