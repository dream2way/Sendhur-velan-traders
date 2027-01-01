"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Check, ChevronDown, ShieldCheck, ThumbsUp, Truck } from "lucide-react";
import { useState } from "react";
import { HomeHeroShowcase } from "@/components/home-hero-showcase";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import {
  compareProductsBySize,
  formatPrice,
  formatProductSizeLabel,
  formatWarrantyLabel,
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
  eyebrow: string;
  subtitle?: string;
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
  const hasMatchingCategory = products.some(
    (product) => product.category.trim().toLowerCase() === category.trim().toLowerCase(),
  );
  if (hasMatchingCategory) {
    return `/catalog?category=${encodeURIComponent(category)}`;
  }
  return `/catalog?search=${encodeURIComponent(category)}`;
}

function groupProductsByCategory(
  products: Product[],
  orderedCategories: string[],
  eyebrow = "Catalog",
): CatalogGroup[] {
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
        eyebrow,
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
        eyebrow,
        viewAllHref: getGroupViewAllHref(category, sorted),
        products: sorted,
      });
    }
  }

  return groups;
}

function buildWarrantyGroups(products: Product[]): CatalogGroup[] {
  const groups: CatalogGroup[] = [];
  const byWarranty = new Map<string, Product[]>();

  for (const product of products) {
    const label = formatWarrantyLabel(product.warranty);
    if (label) {
      const key = label.toLowerCase();
      const list = byWarranty.get(key);
      if (list) {
        list.push(product);
      } else {
        byWarranty.set(key, [product]);
      }
      continue;
    }

    if (/warranty/i.test(product.category)) {
      const cat = product.category.trim();
      const key = cat.toLowerCase();
      const list = byWarranty.get(key);
      if (list) {
        list.push(product);
      } else {
        byWarranty.set(key, [product]);
      }
    }
  }

  for (const [key, list] of byWarranty.entries()) {
    const sorted = [...list].sort(compareProductsBySize);
    const label = formatWarrantyLabel(sorted[0].warranty) ?? sorted[0].category.trim();
    const isExplicitCategory = sorted.every(
      (item) => item.category.trim().toLowerCase() === label.toLowerCase(),
    );
    const sizeSummary = Array.from(
      new Set(sorted.map((item) => formatProductSizeLabel(item)).filter(Boolean)),
    ).join(" · ");

    groups.push({
      id: `warranty-${key}`,
      category: label,
      eyebrow: "Warranty Protected",
      subtitle: sizeSummary
        ? `Includes ${sizeSummary} mattresses`
        : "Manufacturer defect & core support coverage",
      viewAllHref: isExplicitCategory
        ? `/catalog?category=${encodeURIComponent(label)}`
        : `/catalog?warranty=${encodeURIComponent(label)}`,
      products: sorted,
    });
  }

  return groups;
}

function HomeCatalogCard({ group, featured = false }: { group: CatalogGroup; featured?: boolean }) {
  const leadProduct = group.products[0];
  const previewImage = leadProduct?.images[0] || "/images/mattress-1.jpg";
  const isDataUrl = previewImage.startsWith("data:image/");
  const minPrice = group.products.reduce(
    (lowest, item) => (item.price < lowest ? item.price : lowest),
    group.products[0]?.price ?? 0,
  );
  const count = group.products.length;

  return (
    <Link
      href={group.viewAllHref}
      className={["home-catalog-card", featured ? "home-catalog-card-featured" : ""]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="home-catalog-card-media">
        <Image
          src={previewImage}
          alt={`${group.category} catalog`}
          fill
          unoptimized={isDataUrl}
          className={isDataUrl ? "contain-fit" : undefined}
          sizes="(max-width: 620px) 68vw, (max-width: 900px) 46vw, 360px"
        />
      </div>
      <div className="home-catalog-card-body">
        <span className="home-catalog-card-eyebrow">{group.eyebrow}</span>
        <h3>{group.category}</h3>
        {featured && group.subtitle && <p className="home-catalog-card-sub">{group.subtitle}</p>}
        <p className="home-catalog-card-meta">
          {count} {count === 1 ? "Product" : "Products"} · From{" "}
          <strong>{formatPrice(minPrice)}</strong>
        </p>
        <span className="home-catalog-card-cta">
          View Products <ArrowRight size={14} />
        </span>
      </div>
    </Link>
  );
}

function TrustBarSection({ inline = false }: { inline?: boolean }) {
  return (
    <section
      className={["benefits-strip", inline ? "benefits-strip-inline" : "shell"].join(" ")}
      aria-label="Store assurances"
    >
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
  );
}

export default function HomePage() {
  const hydrated = useHydrated();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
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

  const sizeProducts = [...visibleProducts]
    .filter((product) => formatProductSizeLabel(product) !== null)
    .sort(compareProductsBySize);

  const foamOrderedSizes: string[] = [];
  const seenSizeKeys = new Set<string>();
  for (const product of sizeProducts) {
    const label = formatProductSizeLabel(product);
    if (label) {
      const key = label.toLowerCase();
      if (!seenSizeKeys.has(key)) {
        seenSizeKeys.add(key);
        foamOrderedSizes.push(label);
      }
    }
  }
  const foamSizeGroups = groupProductsByCategory(sizeProducts, foamOrderedSizes, "Foam");

  const nonSizeProducts = visibleProducts.filter(
    (product) => formatProductSizeLabel(product) === null,
  );
  const otherCategoryProducts = nonSizeProducts.filter(
    (product) => !/warranty/i.test(product.category),
  );
  const otherCategoryOrder: string[] = [];
  const seenOtherKeys = new Set<string>();
  for (const preferred of PREFERRED_CATEGORIES) {
    const match = otherCategoryProducts.find(
      (product) => product.category.trim().toLowerCase() === preferred.toLowerCase(),
    );
    if (match) {
      const cat = getHomeCatalogCategory(match);
      if (!seenOtherKeys.has(cat.toLowerCase())) {
        seenOtherKeys.add(cat.toLowerCase());
        otherCategoryOrder.push(cat);
      }
    }
  }
  for (const product of otherCategoryProducts) {
    const cat = getHomeCatalogCategory(product);
    const key = cat.toLowerCase();
    if (cat && !seenOtherKeys.has(key)) {
      seenOtherKeys.add(key);
      otherCategoryOrder.push(cat);
    }
  }

  const otherGroups = groupProductsByCategory(
    otherCategoryProducts,
    otherCategoryOrder,
    "Category",
  );
  const warrantyGroups = buildWarrantyGroups(visibleProducts);
  const hasFoamSizes = foamSizeGroups.length > 0;
  const hasAnyCatalog =
    foamSizeGroups.length > 0 || warrantyGroups.length > 0 || otherGroups.length > 0;
  const hasFoamCategory = visibleProducts.some(
    (product) => product.category.trim().toLowerCase() === "foam",
  );
  const foamViewAllHref = hasFoamCategory ? "/catalog?category=Foam" : "/catalog";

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
              <p>Choose a size or category to view products</p>
            </div>

            {hasAnyCatalog ? (
              <div className="home-catalog-sections">
                {hasFoamSizes && (
                  <div className="home-catalog-subsection" aria-labelledby="home-foam-heading">
                    <div className="home-catalog-subsection-head">
                      <div>
                        <h3 id="home-foam-heading">Foam</h3>
                        <p>{foamSizeGroups.map((group) => group.category).join(" · ")}</p>
                      </div>
                      <Link href={foamViewAllHref} className="home-catalog-row-viewall">
                        View all Foam <ArrowRight size={14} />
                      </Link>
                    </div>
                    <div
                      className="home-catalog-foam-row"
                      role="region"
                      aria-label="Foam mattress sizes"
                    >
                      {foamSizeGroups.map((group) => (
                        <HomeCatalogCard group={group} key={group.id} />
                      ))}
                    </div>
                  </div>
                )}

                {hasFoamSizes && <TrustBarSection inline />}

                {hasFoamSizes && warrantyGroups.length > 0 && (
                  <div className="home-catalog-subsection" aria-labelledby="home-warranty-heading">
                    <div className="home-catalog-subsection-head">
                      <div>
                        <h3 id="home-warranty-heading">Warranty</h3>
                        <p>Warranty-backed mattresses for lasting peace of mind</p>
                      </div>
                      <Link href="/catalog?warranty=all" className="home-catalog-row-viewall">
                        View all Warranty <ArrowRight size={14} />
                      </Link>
                    </div>
                    <div
                      className={[
                        "home-catalog-warranty-grid",
                        warrantyGroups.length === 1 ? "is-single" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {warrantyGroups.map((group) => (
                        <HomeCatalogCard
                          group={group}
                          featured={warrantyGroups.length === 1}
                          key={group.id}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {otherGroups.length > 0 && (
                  <div
                    className="home-catalog-subsection"
                    aria-labelledby={hasFoamSizes ? "home-other-categories-heading" : undefined}
                  >
                    {hasFoamSizes && (
                      <div className="home-catalog-subsection-head">
                        <div>
                          <h3 id="home-other-categories-heading">Other Categories</h3>
                          <p>Explore travel beds, pillows &amp; sleep essentials</p>
                        </div>
                        <Link href="/catalog" className="home-catalog-row-viewall">
                          Explore all <ArrowRight size={14} />
                        </Link>
                      </div>
                    )}
                    <div className="home-catalog-cards">
                      {otherGroups.map((group) => (
                        <HomeCatalogCard group={group} key={group.id} />
                      ))}
                    </div>
                  </div>
                )}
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

            <div className="home-catalog-footer-link">
              <Link href="/catalog" className="home-catalog-all-link">
                Browse all products ({visibleProducts.length}) <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </section>

        {!hasFoamSizes && <TrustBarSection />}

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
