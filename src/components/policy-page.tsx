import Link from "next/link";
import { SiteChrome } from "@/components/site-chrome";

type PolicySection = {
  heading: string;
  body: string;
};

export function PolicyPage({
  eyebrow,
  title,
  summary,
  updated,
  sections,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  updated: string;
  sections: PolicySection[];
}) {
  return (
    <SiteChrome>
      <main className="policy-page shell">
        <div className="policy-header">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{summary}</p>
          <small>Last reviewed: {updated} · Sendhur Velan Traders</small>
        </div>

        <div className="policy-grid">
          {sections.map((section, index) => (
            <article className="policy-card" key={section.heading}>
              <span>0{index + 1}</span>
              <h2>{section.heading}</h2>
              <p>{section.body}</p>
            </article>
          ))}
        </div>

        <div className="policy-actions">
          <Link href="/catalog" className="button button-wine">
            Explore mattresses
          </Link>
          <Link href="/orders/track" className="button button-gold">
            Track an order
          </Link>
        </div>
      </main>
    </SiteChrome>
  );
}
