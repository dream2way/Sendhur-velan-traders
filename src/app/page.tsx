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
  Headphones,
  Medal,
  MoveRight,
  Ruler,
  Sparkles,
} from "lucide-react";
import { useRef, useState } from "react";
import { HomeHeroShowcase } from "@/components/home-hero-showcase";
import { ProductCard } from "@/components/product-card";
import { Newsletter, SiteChrome } from "@/components/site-chrome";
import { Button, IconTile } from "@/components/ui";
import { isProductVisible, type Product } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const collectionCards = [
  [
    "Latex Mattress",
    "Natural Pin-Core Latex. Breathable, responsive, and temperature-balanced for deep restorative sleep.",
    "NATURAL LATEX",
    "/images/mattress-1.jpg",
    "Natural Latex",
  ],
  [
    "Orthopedic Mattress",
    "High-density rebonded core with physician-approved spinal alignment zoning to alleviate chronic lower-back tension.",
    "SPINE CORRECTIVE",
    "/images/mattress-2.jpg",
    "Orthopedic",
  ],
  [
    "Memory Foam Mattress",
    "Zero-gravity viscoelastic pressure contouring that cradles pressure points, shoulder joints, and hips.",
    "ZERO PRESSURE",
    "/images/mattress-3.jpg",
    "Memory Foam",
  ],
  [
    "Premium Foam Mattress",
    "Dual-sided high-resilience engineering: choose soft cloud-like gentleness or firm orthopedic resistance.",
    "DUAL COMFORT",
    "/images/mattress-4.jpg",
    "Premium Foam",
  ],
  [
    "Luxury Royal Series",
    "Euro Top cashmere quilting paired with individually encased pocket coils for uninterrupted master bedroom luxury.",
    "ROYAL EURO-TOP",
    "/images/mattress-5.jpg",
    "Luxury Hybrid",
  ],
  [
    "Pillows & Accessories",
    "Cervical contour latex pillows, breathable mattress protectors, and feather-soft toppers to complete your haven.",
    "ERGONOMIC",
    "/images/mattress-10.jpg",
    "Pillows & Accessories",
  ],
];

const faqs = [
  [
    "Which mattress is right for my sleeping style?",
    "Side sleepers typically thrive on Medium Soft (5/10) Natural Latex or Cooling-Gel Memory Foam, while back and stomach sleepers or anyone managing lumbar discomfort benefit most from Medium Firm (7/10) or Orthopedic (9/10) profiles.",
  ],
  [
    "What standard mattress sizes are available?",
    "We craft Single (72×36 in), Double (72×48 in), Queen (78×60 in), King (78×72 in), plus custom millimeter-accurate dimensions for heirloom frames.",
  ],
  [
    "Can I customize the mattress dimensions to my bed frame?",
    "Yes. Select Custom Bespoke on any supported mattress page or submit dimensions through our Sleep Concierge to have your bed handcrafted to exact inch specifications.",
  ],
  [
    "How does scheduled delivery work?",
    "Our logistics specialists deliver directly to your residence in 2–5 business days across priority corridors within your chosen time slot.",
  ],
];

type CatalogGroup = {
  id: string;
  category: string;
  products: Product[];
};

function groupProductsByCategory(products: Product[], orderedCategories: string[]): CatalogGroup[] {
  const groups: CatalogGroup[] = [];
  const remaining = new Map<string, Product[]>();

  for (const product of products) {
    const cat = product.category.trim() || "Collection";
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
      groups.push({ id: key, category, products: list });
      remaining.delete(key);
    }
  }

  for (const [key, list] of remaining.entries()) {
    if (list.length > 0) {
      groups.push({ id: key, category: list[0].category.trim() || "Collection", products: list });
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
          <span className="eyebrow">Category</span>
          <h3>{group.category}</h3>
        </div>
        <div className="home-catalog-group-actions">
          <Link
            href={`/catalog?category=${encodeURIComponent(group.category)}`}
            className="home-catalog-row-viewall"
          >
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
          <ProductCard product={product} key={product.id} />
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
  const removedCatalogs = settings.removedCatalogs ?? [];
  const openConcierge = useCommerceStore((state) => state.openConcierge);

  const activeHomeBanners =
    hydrated && settings.homeBannerEnabled
      ? (settings.homeBanners ?? []).filter((banner) => banner.enabled && banner.imageUrl.trim())
      : [];

  const visibleHiddenCatalogs = hydrated ? hiddenCatalogs : [];
  const excludedCatalogs = hydrated ? [...hiddenCatalogs, ...removedCatalogs] : [];
  const visibleProducts = (hydrated ? products : []).filter((p) =>
    isProductVisible(p, visibleHiddenCatalogs),
  );

  const baseCollections = collectionCards.filter(
    ([, , , , category]) =>
      !excludedCatalogs.some((c) => c.toLowerCase() === category.toLowerCase()) &&
      visibleProducts.some((p) => p.category.toLowerCase() === category.toLowerCase()),
  );
  const knownCategories = new Set(baseCollections.map(([, , , , cat]) => cat.toLowerCase()));
  const dynamicCollections: Array<[string, string, string, string, string]> = [];
  for (const product of visibleProducts) {
    const cat = product.category.trim();
    const key = cat.toLowerCase();
    if (!cat || knownCategories.has(key)) continue;
    if (excludedCatalogs.some((c) => c.toLowerCase() === key)) continue;
    knownCategories.add(key);
    dynamicCollections.push([
      cat,
      product.description || "Handcrafted sleep systems tailored for everyday comfort.",
      cat.toUpperCase(),
      product.images[0] || "/images/bed-main.jpg",
      cat,
    ]);
  }
  const visibleCollections = [...baseCollections, ...dynamicCollections];
  const catalogCategories: string[] = [];
  const seenCategoryKeys = new Set<string>();
  for (const [, , , , category] of visibleCollections) {
    const key = category.toLowerCase();
    if (!seenCategoryKeys.has(key)) {
      seenCategoryKeys.add(key);
      catalogCategories.push(category);
    }
  }
  for (const product of visibleProducts) {
    const cat = product.category.trim();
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
          (product) => product.category.trim().toLowerCase() === resolvedCategory.toLowerCase(),
        );
  const catalogGroups = groupProductsByCategory(catalogProducts, catalogCategories);
  const isLoadingCatalog =
    !visibleProducts.length && (!hydrated || (isFirebaseConfigured && !cloudLoaded));
  const primaryCategoryHref = visibleCollections[0]
    ? `/catalog?category=${encodeURIComponent(visibleCollections[0][4])}`
    : "/catalog";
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
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="simple-hero-brand"
            >
              <Image
                src="/images/logo.png"
                alt="Sendhur Velan Traders"
                width={480}
                height={346}
                priority
                className="simple-hero-logo"
              />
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
            <div className="section-heading split home-catalog-heading">
              <div>
                <span className="eyebrow">Curated excellence</span>
                <h2 id="home-catalog-heading">Product Catalog</h2>
                <p>
                  Mastercrafted sleep systems loved by discerning homeowners and boutique heritage
                  hotels.
                </p>
              </div>
              <Link href="/catalog" className="home-catalog-all-link">
                Filter full catalog <ArrowRight size={15} />
              </Link>
            </div>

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
                    (product) => product.category.trim().toLowerCase() === category.toLowerCase(),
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

        <section className="benefits-strip shell">
          <IconTile
            icon={<Medal />}
            title="Premium Quality Materials"
            text="Natural latex, quilted cashmere-cotton blends, and resilient European pocket spring arrays."
          />
          <IconTile
            icon={<Ruler />}
            title="Custom Size Options"
            text="Handcrafted millimeter-perfect dimensions to honor antique beds and custom royal architecture."
          />
          <IconTile
            icon={<Headphones />}
            title="Dedicated Customer Care"
            text="Sleep specialists and consultation support for your bespoke mattress fitting."
          />
        </section>

        {visibleCollections.length > 0 && (
          <section className="section blush-section collections-section" id="collections">
            <div className="shell">
              <div className="section-heading center">
                <span className="eyebrow">Bespoke classifications</span>
                <h2>Explore Our Mattress Collections</h2>
                <p>
                  Engineered for unmatched posture relief, buoyant support, and celestial nightly
                  rejuvenation.
                </p>
              </div>
              <div className="collection-grid">
                {visibleCollections.map(([title, copy, badge, imageId, category]) => (
                  <motion.article whileHover={{ y: -5 }} key={title} className="collection-card">
                    <div className="collection-image">
                      <Image src={imageId} alt={title} fill sizes="(max-width: 700px) 90vw, 31vw" />
                      <span>{badge}</span>
                    </div>
                    <div>
                      <h3>{title}</h3>
                      <p>{copy}</p>
                      <Link href={`/catalog?category=${encodeURIComponent(category)}`}>
                        View collection <MoveRight size={17} />
                      </Link>
                    </div>
                  </motion.article>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="section shell latex-feature" id="about">
          <div className="layer-card">
            <span className="eyebrow">Anatomical dissection</span>
            <h3>Multi-Tier Ergonomic Architecture</h3>
            {[
              "Belgian Cotton Jacquard",
              "Natural Pin-Core Latex",
              "Transition Micro-Encased Pocket Springs",
              "High-Density Structural Base Foundation",
            ].map((layer, index) => (
              <div className="layer-row" key={layer}>
                <i>{index + 1}</i>
                <div>
                  <b>{layer}</b>
                  <p>
                    {
                      [
                        "Naturally hypoallergenic, breathable, and soft to touch.",
                        "Continuous airflow channels provide instant pressure relief.",
                        "Independent active coils keep partner movement undetected.",
                        "Reinforced stability designed to prevent border sagging.",
                      ][index]
                    }
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="latex-copy">
            <span className="eyebrow">♧ Sustainable luxury</span>
            <h2>Discover the Pure Comfort of Natural Latex</h2>
            <p>
              Experience responsive comfort with thoughtfully selected latex mattress collections.
              Sourced from sustainable Hevea trees, our sleep systems breathe freely and conform
              dynamically to your body’s unique contours.
            </p>
            <div className="check-grid">
              {[
                "Zero Motion Transfer",
                "Naturally Anti-Dust Mite",
                "Eco-Certified & Biodegradable",
                "Sag-Resistant Resiliency",
              ].map((item) => (
                <span key={item}>
                  <Check size={15} />
                  {item}
                </span>
              ))}
            </div>
            <Link href={primaryCategoryHref} className="button button-wine">
              Explore collection <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section className="section blush-section">
          <div className="shell">
            <div className="section-heading center">
              <span className="eyebrow">The Sendhur Velan standard</span>
              <h2>Why Discerning Sleepers Choose Us</h2>
              <p>
                We combine ancestral textile mastery with orthopedically proven sleep engineering.
              </p>
            </div>
            <div className="why-grid">
              {[
                [
                  Sparkles,
                  "Carefully Selected Materials",
                  "Every spool of thread, natural latex batch, and high-tensile coil undergoes rigorous tactile and durability audits before crafting.",
                ],
                [
                  Ruler,
                  "Personalized Mattress Sizes",
                  "From royal emperor dimensions to custom round or heirloom teak bed dimensions, every inch is tailored.",
                ],
                [
                  Headphones,
                  "Sleep Concierge Support",
                  "Speak directly with our sleep specialists to compare latex, memory foam, and orthopedic firmness.",
                ],
              ].map(([Icon, title, copy]) => {
                const FeatureIcon = Icon as typeof Sparkles;
                return (
                  <div className="why-card" key={title as string}>
                    <FeatureIcon />
                    <h3>{title as string}</h3>
                    <p>{copy as string}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="cta-banner">
          <div className="shell">
            <span className="eyebrow dark">Sleep reimagined</span>
            <h2>Your Perfect Night Begins Here.</h2>
            <p>
              Handcrafted to order. Experience restorative sleep that revitalizes body, posture, and
              mind every single dawn.
            </p>
            <Link href="/catalog" className="button button-gold">
              Discover more <ArrowRight size={16} />
            </Link>{" "}
            <Button
              type="button"
              variant="outline"
              onClick={() => openConcierge("Mattress & Firmness Consultation")}
            >
              Consult sleep concierge
            </Button>
          </div>
        </section>

        {displayTestimonials.length > 0 && (
          <section className="section shell">
            <div className="section-heading center">
              <span className="eyebrow">Verified testimonials</span>
              <h2>Words of Quiet Rest</h2>
              <p>Approved reflections from Sendhur Velan Traders sleepers across India.</p>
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

        <section className="section blush-section" id="faq">
          <div className="faq shell">
            <div className="section-heading center">
              <span className="eyebrow">Sleep advisory</span>
              <h2>Frequently Addressed Questions</h2>
              <p>
                Everything you wish to know about our materials, delivery, and sleep warranties.
              </p>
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
        <Newsletter />
      </main>
    </SiteChrome>
  );
}
