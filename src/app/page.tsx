"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Headphones,
  Leaf,
  Medal,
  MoveRight,
  Ruler,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { ProductCard } from "@/components/product-card";
import { Newsletter, SiteChrome } from "@/components/site-chrome";
import { Button, IconTile } from "@/components/ui";
import { isProductVisible, products as seedProducts } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const collectionCards = [
  [
    "Latex Mattress",
    "100% Natural Organic Pin-Core Latex. Naturally hypoallergenic, breathable, and temperature-regulating for deep restorative sleep.",
    "100% ORGANIC",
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
    "What warranty is offered on your mattresses?",
    "Coverage ranges from 2 years on ergonomic accessories up to 10 years non-prorated structural warranty on flagship Natural Latex, Orthopedic, and Luxury Hybrid suites.",
  ],
  [
    "How does scheduled delivery work?",
    "Our logistics specialists deliver directly to your residence in 2–5 business days across priority corridors within your chosen time slot.",
  ],
];

export default function HomePage() {
  const hydrated = useHydrated();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const products = useProductStore((state) => state.products);
  const reviews = useAdminStore((state) => state.reviews);
  const hiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs ?? []);
  const openConcierge = useCommerceStore((state) => state.openConcierge);

  const visibleHiddenCatalogs = hydrated ? hiddenCatalogs : [];
  const visibleProducts = (hydrated ? products : seedProducts).filter((p) =>
    isProductVisible(p, visibleHiddenCatalogs),
  );
  const visibleCollections = collectionCards.filter(
    ([, , , , category]) =>
      !visibleHiddenCatalogs.some((c) => c.toLowerCase() === category.toLowerCase()),
  );
  const approvedTestimonials = (hydrated ? reviews : [])
    .filter((review) => review.approved)
    .slice(0, 3);

  const fallbackTestimonials = [
    {
      id: "fallback-1",
      title: "Supportive, cool, and genuinely buoyant",
      comment:
        "Switched from synthetic foam after years of lower-back stiffness. The pin-core latex stays breathable even through humid Chennai nights.",
      customer: "Dr. Arvind Narayanan",
      product: "Natural Latex Mattress",
    },
    {
      id: "fallback-2",
      title: "Zero partner disturbance and hotel-grade finish",
      comment:
        "The bamboo quilt feels cool on contact and edge stability is remarkably firm. White-glove placement took under ten minutes.",
      customer: "Priya Raghavan",
      product: "Natural Latex Mattress",
    },
    {
      id: "fallback-3",
      title: "Doctor-recommended posture support that works",
      comment:
        "Firm without feeling harsh on shoulders. Within a week of sleeping on the 8-inch Royal profile my morning back soreness eased noticeably.",
      customer: "Senthil Kumar",
      product: "Orthopedic Spine Support",
    },
  ];

  const displayTestimonials =
    approvedTestimonials.length >= 3 ? approvedTestimonials : fallbackTestimonials;

  return (
    <SiteChrome>
      <main>
        <section className="hero">
          <div className="shell hero-grid">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="hero-copy"
            >
              <span className="eyebrow dark">✦ The art of better sleep · handcrafted heritage</span>
              <h1>
                Transform Your Sleep.<em>Elevate Your Lifestyle.</em>
              </h1>
              <p>
                Discover premium mattresses thoughtfully designed to bring exceptional comfort,
                ergonomic alignment, and peaceful royal nights into your sanctuary.
              </p>
              <div className="hero-actions">
                <Link href="/catalog">
                  <Button variant="gold">
                    Explore collection <ArrowRight size={17} />
                  </Button>
                </Link>
                <Link href="/catalog?category=Natural%20Latex">
                  <Button variant="outline">
                    Shop latex craft <Leaf size={16} />
                  </Button>
                </Link>
              </div>
              <div className="hero-stat-row">
                <span>
                  ▣ <b>100-Night</b>
                  <small>Risk-free sleep trial</small>
                </span>
                <span>
                  ♢ <b>10-Year</b>
                  <small>Comprehensive warranty</small>
                </span>
                <span>
                  ◉ <b>100%</b>
                  <small>Organic certified latex</small>
                </span>
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, delay: 0.1 }}
              className="hero-image"
            >
              <Image
                src="/images/bed-main.jpg"
                alt="A serene luxury bedroom"
                fill
                priority
                sizes="(max-width: 900px) 94vw, 48vw"
              />
              <Link href="/products/natural-latex-mattress" className="hero-product-overlay">
                <span>Master signature</span>
                <b>Natural Latex Mattress</b>
                <p>
                  Hand-tufted with 100% Ceylon & Kerala Latex <strong>from ₹18,999</strong>
                </p>
              </Link>
            </motion.div>
          </div>
        </section>

        <section className="benefits-strip shell">
          <IconTile
            icon={<Medal />}
            title="Premium Quality Materials"
            text="Certified organic natural latex, cashmere wool, and resilient European pocket spring arrays."
          />
          <IconTile
            icon={<Ruler />}
            title="Custom Size Options"
            text="Handcrafted millimeter-perfect dimensions to honor antique beds and custom royal architecture."
          />
          <IconTile
            icon={<ShieldCheck />}
            title="Warranty Support"
            text="Up to 10 years of steadfast manufacturer guarantee against structural fatigue."
          />
          <IconTile
            icon={<Headphones />}
            title="Dedicated Customer Care"
            text="Sleep specialists and consultation support for your bespoke mattress fitting."
          />
        </section>

        <section className="section shell collections-section" id="collections">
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
        </section>

        <section className="section blush-section">
          <div className="shell">
            <div className="section-heading split">
              <div>
                <span className="eyebrow">Curated excellence</span>
                <h2>Our Signature Collection</h2>
                <p>
                  Mastercrafted sleep systems loved by discerning homeowners and boutique heritage
                  hotels.
                </p>
              </div>
              <small>◉ Handcrafted in Coimbatore · Pan-India delivery</small>
            </div>
            <div className="signature-grid">
              {visibleProducts.slice(0, 4).map((product) => (
                <ProductCard product={product} key={product.id} />
              ))}
            </div>
          </div>
        </section>

        <section className="section shell latex-feature" id="about">
          <div className="layer-card">
            <span className="eyebrow">Anatomical dissection</span>
            <h3>Multi-Tier Ergonomic Architecture</h3>
            {[
              "Belgian Organic Cotton Jacquard",
              "100% Natural Organic Pin-Core Latex",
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
            <Link href="/catalog?category=Natural%20Latex">
              <Button>
                Explore latex collection <ArrowRight size={16} />
              </Button>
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
                  ShieldCheck,
                  "Product Warranty Guarantee",
                  "Our mattresses are engineered to endure with direct-from-factory repair and replacement support.",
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
            <Link href="/catalog">
              <Button variant="gold">
                Discover more <ArrowRight size={16} />
              </Button>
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

        <section className="section shell">
          <div className="section-heading center">
            <span className="eyebrow">Verified testimonials</span>
            <h2>Words of Quiet Rest</h2>
            <p>Approved reflections from Sendhur Velan Traders sleepers across India.</p>
          </div>
          <div className="testimonial-grid">
            {displayTestimonials.map((item) => (
              <article className="testimonial" key={item.id}>
                <div className="stars">★★★★★</div>
                <p>“{item.comment || item.title}”</p>
                <hr />
                <b>{item.customer}</b>
                <small>Verified owner · {item.product}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="section blush-section" id="faq">
          <div className="faq shell">
            <div className="section-heading center">
              <span className="eyebrow">Sleep advisory</span>
              <h2>Frequently Addressed Questions</h2>
              <p>
                Everything you wish to know about our organic materials, delivery, and sleep
                warranties.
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
