"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { HomeBannerItem } from "@/store/admin-store";

export function HomeHeroShowcase({ banners }: { banners: HomeBannerItem[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const total = banners.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;

  useEffect(() => {
    if (total <= 1 || paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % total);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [total, paused]);

  if (total === 0) return null;

  const current = banners[safeIndex];
  const altText = current.title || "Sendhur Velan Traders featured showcase";

  const imageNode = (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={current.imageUrl}
      alt={altText}
      fetchPriority="high"
      decoding="async"
      className="home-hero-showcase-img"
    />
  );

  const linkedContent = current.linkUrl ? (
    current.linkUrl.startsWith("/") ? (
      <Link href={current.linkUrl} className="home-hero-showcase-link">
        {imageNode}
      </Link>
    ) : (
      <a
        href={current.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="home-hero-showcase-link"
      >
        {imageNode}
      </a>
    )
  ) : (
    imageNode
  );

  return (
    <div
      className="home-hero-showcase"
      role="region"
      aria-label="Featured announcement & festival showcase"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <figure className="home-hero-showcase-frame">
        <div className="home-hero-showcase-media">
          {linkedContent}
          {total > 1 && (
            <>
              <button
                type="button"
                className="home-hero-showcase-nav prev"
                aria-label="Previous showcase image"
                onClick={() => setActiveIndex((i) => (i - 1 + total) % total)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="home-hero-showcase-nav next"
                aria-label="Next showcase image"
                onClick={() => setActiveIndex((i) => (i + 1) % total)}
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}
        </div>
        {current.title && (
          <figcaption className="home-hero-showcase-caption">{current.title}</figcaption>
        )}
      </figure>

      {total > 1 && (
        <div className="home-hero-showcase-dots" role="group" aria-label="Choose showcase slide">
          {banners.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={index === safeIndex ? "active" : ""}
              aria-label={`Show slide ${index + 1}${item.title ? `: ${item.title}` : ""}`}
              aria-current={index === safeIndex ? "true" : undefined}
              onClick={() => setActiveIndex(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
