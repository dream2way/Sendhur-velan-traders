import Link from "next/link";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";

export function NotFoundView() {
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
