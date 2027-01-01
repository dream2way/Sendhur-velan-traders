"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  ThumbsUp,
  Truck,
} from "lucide-react";
import { useRef, useState } from "react";
import { HomeHeroShowcase } from "@/components/home-hero-showcase";
import { ProductCard } from "@/components/product-card";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import {
  compareProductsBySize,
  formatProductSizeLabel,
  getHomeCatalogCategory,
  isProductVisible,
  type Product,
} from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const PREFERRED_CATEGORIES = [
  "Natural Latex",
  "Orthopedic",
  "Memory Foam",
  "Premium Foam",
  "Luxury Hybrid",
  "Pillows & Accessories",
];

const ABOUT_HIGHLIGHTS = [
  "Breathable Natural Latex",
  "Orthopedic Spine Support",
  "Custom Inch Sizing",
  "Zero Motion Transfer",
];

const TRUST_ITEMS = [
  { icon: ShieldCheck, label: "2 Years", sub: "Warranty" },
  { icon: Truck, label: "Free Delivery", sub: "(Tamil Nadu)" },
  { icon: ThumbsUp, label: "Best Quality", sub: "Foam & Latex" },
];

const faqs = [
  [
    "Which mattress is right for my sleeping style?",
    "Side sleepers typically prefer Medium Soft (5/10) Natural Latex or Memory Foam, while back and stomach sleepers benefit most from Medium Firm (7/10) or Orthopedic (9/10) support.",
  ],
  [
    "What standard mattress sizes are available?",
    "We craft Single (72×36 in), Double (72×48 in), Queen (78×60 in), King (78×72 in), plus custom dimensions for any bed frame.",
  ],
  [
    "Can I customize the mattress dimensions to my bed frame?",
    "Yes. Select Custom Bespoke on supported mattress pages or reach out through our Sleep Concierge with your exact inch measurements.",
  ],
  [
    "How does scheduled delivery work?",
    "Our logistics team delivers directly to your home in 2–5 business days across priority corridors within your preferred time slot.",
  ],
];

type CatalogGroup = {
  id: string;
  category: string;
  viewAllHref: string;
  products: Product[];
};

function getGroupViewAllHref(category: string, products: Product[]): string {
  const isSizeGroup =
    products.length > 0 &&
    formatProductSizeLabel(products[0])?.toLowerCase() === category.toLowerCase();
  if (isSizeGroup) {
    const compact = category.replace(/\s*ft$/i, "").replace(/\s*×\s*/g, "x");
    return `/catalog?search=${encodeURIComponent(compact)}`;
  }
  return `/catalog?category=${encodeURIComponent(category)}`;
}

function groupProductsByCategory(products: Product[], orderedCategories: string[]): CatalogGroup[] {
  const groups: CatalogGroup[] = [];
  const remaining = new Map<string, Product[]>();

  for (const product of products) {
    const cat = getHomeCatalogCategory(product);
    const key = cat.toLowerCase();
    const list = remaining.get(key);
    if (list) {
      list.push(product);
    } else {
      remaining.set(key, [product]);
    }
  }

  for (const category of orderedCategories) {
    const key = category.trim().toLowerCase();
    const list = remaining.get(key);
    if (list && list.length > 0) {
      const sorted = [...list].sort(compareProductsBySize);
      groups.push({
        id: key,
        category,
        viewAllHref: getGroupViewAllHref(category, sorted),
        products: sorted,
      });
      remaining.delete(key);
    }
  }

  for (const [key, list] of remaining.entries()) {
    if (list.length > 0) {
      const sorted = [...list].sort(compareProductsBySize);
      const category = getHomeCatalogCategory(sorted[0]);
      groups.push({
        id: key,
        category,
        viewAllHref: getGroupViewAllHref(category, sorted),
        products: sorted,
      });
    }
  }

  return groups;
}

function CatalogCategoryRow({ group }: { group: CatalogGroup }) {
  const trackRef = useRef<HTMLDivElement>(null);

  function scrollTrack(direction: -1 | 1) {
    const track = trackRef.current;
    if (!track) return;
    const step = Math.max(240, Math.round(track.clientWidth * 0.85));
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  return (
    <div className="home-catalog-group">
      <div className="home-catalog-group-head">
        <div>
          <h3>{group.category}</h3>
        </div>
        <div className="home-catalog-group-actions">
          <Link href={group.viewAllHref} className="home-catalog-row-viewall">
            View all ({group.products.length})
          </Link>
          {group.products.length > 1 && (
            <div className="home-catalog-nav">
              <button
                type="button"
                onClick={() => scrollTrack(-1)}
                aria-label={`Scroll ${group.category} left`}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack(1)}
                aria-label={`Scroll ${group.category} right`}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
      <div
        ref={trackRef}
        className="home-catalog-track"
        role="region"
        aria-label={`${group.category} products`}
        tabIndex={0}
      >
        {group.products.map((product) => (
          <ProductCard product={product} variant="simple" key={product.id} />
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  const hydrated = useHydrated();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const products = useProductStore((state) => state.products);
  const cloudLoaded = useProductStore((state) => state.cloudLoaded);
  const reviews = useAdminStore((state) => state.reviews);
  const settings = useAdminStore((state) => state.settings);
  const hiddenCatalogs = settings.hiddenCatalogs ?? [];
  const openConcierge = useCommerceStore((state) => state.openConcierge);

  const activeHomeBanners =
    hydrated && settings.homeBannerEnabled
      ? (settings.homeBanners ?? []).filter((banner) => banner.enabled && banner.imageUrl.trim())
      : [];

  const visibleHiddenCatalogs = hydrated ? hiddenCatalogs : [];
  const visibleProducts = (hydrated ? products : []).filter((p) =>
    isProductVisible(p, visibleHiddenCatalogs),
  );

  const catalogCategories: string[] = [];
  const seenCategoryKeys = new Set<string>();
  const sizeEntries = [...visibleProducts]
    .filter((product) => formatProductSizeLabel(product) !== null)
    .sort(compareProductsBySize);
  for (const product of sizeEntries) {
    const label = getHomeCatalogCategory(product);
    const key = label.toLowerCase();
    if (!seenCategoryKeys.has(key)) {
      seenCategoryKeys.add(key);
      catalogCategories.push(label);
    }
  }
  for (const preferred of PREFERRED_CATEGORIES) {
    const match = visibleProducts.find(
      (product) =>
        formatProductSizeLabel(product) === null &&
        product.category.trim().toLowerCase() === preferred.toLowerCase(),
    );
    if (match) {
      const cat = match.category.trim();
      if (!seenCategoryKeys.has(cat.toLowerCase())) {
        seenCategoryKeys.add(cat.toLowerCase());
        catalogCategories.push(cat);
      }
    }
  }
  for (const product of visibleProducts) {
    const cat = getHomeCatalogCategory(product);
    const key = cat.toLowerCase();
    if (cat && !seenCategoryKeys.has(key)) {
      seenCategoryKeys.add(key);
      catalogCategories.push(cat);
    }
  }

  const resolvedCategory =
    activeCategory !== "all" &&
    catalogCategories.some((cat) => cat.toLowerCase() === activeCategory.toLowerCase())
      ? activeCategory
      : "all";
  const catalogProducts =
    resolvedCategory === "all"
      ? visibleProducts
      : visibleProducts.filter(
          (product) =>
            getHomeCatalogCategory(product).toLowerCase() === resolvedCategory.toLowerCase(),
        );
  const catalogGroups = groupProductsByCategory(catalogProducts, catalogCategories);
  const isLoadingCatalog =
    !visibleProducts.length && (!hydrated || (isFirebaseConfigured && !cloudLoaded));
  const displayTestimonials = (hydrated ? reviews : [])
    .filter((review) => review.approved)
    .slice(0, 3);

  return (
    <SiteChrome>
      <main>
        <section className="simple-hero">
          <div className="shell simple-hero-inner">
            <h1 className="sr-only">
              Sendhur Velan Traders — Handcrafted Mattress &amp; Sleep Collection
            </h1>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="simple-hero-brand"
            >
              <div className="hero-banner-card">
                <div className="hero-banner-media">
                  <Image
                    src="/images/bed-main.jpg"
                    alt="Comfortable luxury sleep bed"
                    fill
                    priority
                    sizes="(max-width: 700px) 100vw, 560px"
                  />
                </div>
                <div className="hero-banner-content">
                  <Image
                    src="/images/logo.png"
                    alt="Sendhur Velan Traders"
                    width={160}
                    height={115}
                    priority
                    className="simple-hero-logo"
                  />
                  <p className="hero-banner-slogan">
                    Comfortable Sleep…
                    <span>Healthy Life…</span>
                  </p>
                  <small className="hero-banner-tagline">Sleep Better… Live Better…</small>
                </div>
              </div>
            </motion.div>
            <HomeHeroShowcase banners={activeHomeBanners} />
          </div>
        </section>

        <section
          className="section home-catalog-section"
          id="product-catalog"
          aria-labelledby="home-catalog-heading"
        >
          <div className="shell">
            <div className="home-divider-heading">
              <div className="home-divider-title">
                <h2 id="home-catalog-heading">Product Catalog</h2>
              </div>
              <p>Premium Quality Sleep Systems</p>
            </div>

            <div className="home-catalog-bar">
              {catalogCategories.length > 1 && (
                <div
                  className="home-catalog-tabs"
                  role="group"
                  aria-label="Filter product catalog by category"
                >
                  <button
                    type="button"
                    className={resolvedCategory === "all" ? "active" : ""}
                    aria-pressed={resolvedCategory === "all"}
                    onClick={() => setActiveCategory("all")}
                  >
                    All ({visibleProducts.length})
                  </button>
                  {catalogCategories.map((category) => {
                    const isActive = resolvedCategory.toLowerCase() === category.toLowerCase();
                    const count = visibleProducts.filter(
                      (product) =>
                        getHomeCatalogCategory(product).toLowerCase() === category.toLowerCase(),
                    ).length;
                    return (
                      <button
                        type="button"
                        key={category}
                        className={isActive ? "active" : ""}
                        aria-pressed={isActive}
                        onClick={() => setActiveCategory(category)}
                      >
                        {category} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
              <Link href="/catalog" className="home-catalog-all-link">
                Filter full catalog <ArrowRight size={15} />
              </Link>
            </div>

            {catalogProducts.length > 0 ? (
              <div className="home-catalog-groups">
                {catalogGroups.map((group) => (
                  <CatalogCategoryRow group={group} key={group.id} />
                ))}
              </div>
            ) : isLoadingCatalog ? (
              <div className="home-catalog-empty" aria-busy="true">
                <p>Loading product catalog...</p>
              </div>
            ) : (
              <div className="home-catalog-empty">
                <p>No products are currently listed in this catalog.</p>
                <Link href="/catalog" className="button button-wine button-small">
                  Explore catalog
                </Link>
              </div>
            )}
          </div>
        </section>

        <section className="benefits-strip shell" aria-label="Store assurances">
          <div className="trust-bar">
            {TRUST_ITEMS.map(({ icon: Icon, label, sub }) => (
              <div className="trust-bar-item" key={label}>
                <Icon className="trust-bar-icon" size={26} strokeWidth={2.1} />
                <div>
                  <strong>{label}</strong>
                  <span>{sub}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="section blush-section home-about-section" id="about">
          <div className="shell home-about-inner">
            <div className="home-divider-heading">
              <div className="home-divider-title">
                <h2>Crafted for Restorative Sleep</h2>
              </div>
              <p>Sendhur Velan Traders · Coimbatore Workshop</p>
            </div>
            <p className="home-about-copy">
              From natural pin-core latex to firm orthopedic support, our Coimbatore workshop crafts
              mattresses built for lasting spinal alignment, breathable comfort, and exact bed
              dimensions.
            </p>
            <div className="home-about-highlights">
              {ABOUT_HIGHLIGHTS.map((item) => (
                <span key={item}>
                  <Check size={15} />
                  {item}
                </span>
              ))}
            </div>
            <div className="home-about-actions">
              <Link href="/catalog" className="button button-wine">
                Explore catalog <ArrowRight size={16} />
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => openConcierge("Mattress & Firmness Consultation")}
              >
                Consult sleep concierge
              </Button>
            </div>
          </div>
        </section>

        {displayTestimonials.length > 0 && (
          <section className="section shell home-reviews-section">
            <div className="home-divider-heading">
              <div className="home-divider-title">
                <h2>Words of Quiet Rest</h2>
              </div>
              <p>Verified Customer Reflections</p>
            </div>
            <div className="testimonial-grid">
              {displayTestimonials.map((item) => {
                const stars = Math.max(1, Math.min(5, Math.round(item.rating ?? 5)));
                return (
                  <article className="testimonial" key={item.id}>
                    <div className="stars">
                      {"★".repeat(stars)}
                      {"☆".repeat(5 - stars)}
                    </div>
                    <p>“{item.comment || item.title}”</p>
                    <hr />
                    <b>{item.customer}</b>
                    <small>Verified owner · {item.product}</small>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className="section home-faq-section" id="faq">
          <div className="faq shell">
            <div className="home-divider-heading">
              <div className="home-divider-title">
                <h2>Frequently Asked Questions</h2>
              </div>
              <p>Quick Answers on Sizing &amp; Delivery</p>
            </div>
            {faqs.map(([question, answer], index) => (
              <div className="faq-item" key={question}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  aria-expanded={openFaq === index}
                >
                  {question}
                  <ChevronDown className={openFaq === index ? "rotated" : ""} />
                </button>
                {openFaq === index && <p>{answer}</p>}
              </div>
            ))}
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
