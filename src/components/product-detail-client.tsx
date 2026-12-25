"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Ruler,
  Scale,
  ShieldCheck,
  Star,
  Truck,
  X,
  Zap,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { NotFoundView } from "@/components/not-found-view";
import { ProductCard } from "@/components/product-card";
import { SiteChrome } from "@/components/site-chrome";
import { Button, QuantitySelector } from "@/components/ui";
import {
  formatPrice,
  getCategoryProfile,
  isProductVisible,
  type Product,
  resolveProductColors,
} from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import {
  calculateVariantPricing,
  checkPincodeServiceability,
  SIZE_DIMENSION_LABELS,
} from "@/lib/pricing";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const reviewSchema = z.object({
  customer: z.string().min(2, "Enter your name.").max(100, "Name must be 100 characters or fewer."),
  title: z
    .string()
    .min(3, "Enter a brief review headline.")
    .max(150, "Headline must be 150 characters or fewer."),
  comment: z
    .string()
    .min(10, "Share a short note on comfort and support.")
    .max(2000, "Review must be 2000 characters or fewer."),
});

type ReviewForm = z.infer<typeof reviewSchema>;

export function ProductDetailClient() {
  const params = useParams<{ slug?: string }>();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const storeProducts = useProductStore((state) => state.products);
  const cloudLoaded = useProductStore((state) => state.cloudLoaded);
  const storeHiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs);

  const rawPath = hydrated && typeof window !== "undefined" ? window.location.pathname : pathname;
  let pathSlug = "";
  if (hydrated && rawPath?.startsWith("/products/")) {
    const rawSegment = (rawPath.replace(/^\/products\//, "").split("/")[0] ?? "").replace(
      /\.html$/i,
      "",
    );
    try {
      pathSlug = decodeURIComponent(rawSegment);
    } catch {
      pathSlug = rawSegment;
    }
  }
  const activeSlug = pathSlug || params?.slug || "";

  const hiddenCatalogs = hydrated ? (storeHiddenCatalogs ?? []) : [];
  const activeProducts = (hydrated ? storeProducts : []).filter((item) =>
    isProductVisible(item, hiddenCatalogs),
  );
  const product = activeProducts.find((item) => item.slug === activeSlug);

  if (!product && (!hydrated || (isFirebaseConfigured && !cloudLoaded))) {
    return (
      <SiteChrome>
        <main className="catalog-loading shell" aria-busy="true" />
      </SiteChrome>
    );
  }

  if (!product) {
    return <NotFoundView />;
  }

  return <ProductDetailContent key={product.id} product={product} products={activeProducts} />;
}

function ProductDetailContent({ product, products }: { product: Product; products: Product[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = getCategoryProfile(product.category);
  const coreMaterial = product.coreMaterial ?? profile.coreMaterial;
  const coreDensity = product.coreDensity ?? profile.coreDensity;
  const upholstery = product.upholstery ?? profile.upholstery;
  const origin = product.origin ?? profile.origin;
  const certifications = product.certifications ?? profile.certifications;
  const hospitalityTag = product.hospitalityTag ?? profile.hospitalityTag;

  const [activeImage, setActiveImage] = useState(0);
  const [showAllThumbnails, setShowAllThumbnails] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [isDraggingGallery, setIsDraggingGallery] = useState(false);
  const galleryTrackRef = useRef<HTMLDivElement>(null);
  const pendingSlideRef = useRef<number | null>(null);
  const lastSettledIndexRef = useRef(0);
  const scrollRafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    startIndex: number;
    moved: boolean;
  } | null>(null);
  const [selectedColorState, setSelectedColor] = useState("");
  const [sizeState, setSize] = useState(
    product.sizes[Math.min(2, product.sizes.length - 1)] ?? "Queen",
  );
  const [customSize, setCustomSize] = useState("");
  const [customError, setCustomError] = useState("");
  const [thicknessState, setThickness] = useState(
    product.thicknesses[Math.min(1, product.thicknesses.length - 1)] ?? '6" Standard',
  );
  const [firmnessState, setFirmness] = useState(
    product.firmness[Math.min(1, product.firmness.length - 1)] ?? "Medium Firm 7/10",
  );
  const size = product.sizes.includes(sizeState) ? sizeState : (product.sizes[0] ?? "Standard");
  const thickness = product.thicknesses.includes(thicknessState)
    ? thicknessState
    : (product.thicknesses[0] ?? "Standard");
  const firmness = product.firmness.includes(firmnessState)
    ? firmnessState
    : (product.firmness[0] ?? "Medium Firm 7/10");
  const [quantity, setQuantity] = useState(1);
  const [pincode, setPincode] = useState("600001");
  const [pinResult, setPinResult] = useState<ReturnType<typeof checkPincodeServiceability> | null>(
    null,
  );
  const [openAccordion, setOpenAccordion] = useState<number | null>(0);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);

  const addToCart = useCommerceStore((state) => state.addToCart);
  const startBuyNow = useCommerceStore((state) => state.startBuyNow);
  const setToast = useCommerceStore((state) => state.setToast);
  const openConcierge = useCommerceStore((state) => state.openConcierge);
  const toggleWishlist = useCommerceStore((state) => state.toggleWishlist);
  const toggleCompare = useCommerceStore((state) => state.toggleCompare);
  const cart = useCommerceStore((state) => state.cart);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const compareIds = useCommerceStore((state) => state.compareIds);
  const allReviews = useAdminStore((state) => state.reviews);
  const addReview = useAdminStore((state) => state.addReview);

  const savedInWishlist = hydrated && wishlist.includes(product.id);
  const inCompare = hydrated && compareIds.includes(product.id);
  const isOutOfStock =
    product.stock === "Out of stock" ||
    (product.stock === "In stock" && product.stockCount !== undefined && product.stockCount <= 0);
  const maxQty =
    product.stock === "In stock" && product.stockCount !== undefined
      ? Math.min(20, Math.max(1, product.stockCount))
      : 20;
  const effectiveQuantity = Math.max(1, Math.min(quantity, maxQty));

  const pricing = useMemo(
    () => calculateVariantPricing(product, size, thickness, customSize),
    [product, size, thickness, customSize],
  );

  const productReviews = useMemo(
    () =>
      (hydrated ? allReviews : []).filter(
        (review) =>
          review.approved && (review.productId === product.id || review.product === product.name),
      ),
    [allReviews, hydrated, product.id, product.name],
  );

  const extraReviews = productReviews;

  const effectiveReviewCount = product.reviewCount + extraReviews.length;

  const effectiveRating = useMemo(() => {
    if (product.reviewCount <= 0) {
      if (!extraReviews.length) return "New";
      const sum = extraReviews.reduce((acc, r) => acc + r.rating, 0);
      return Number((sum / extraReviews.length).toFixed(1));
    }
    if (!extraReviews.length) return product.rating;
    const sum = extraReviews.reduce((acc, r) => acc + r.rating, 0);
    return Number(
      (
        (product.rating * product.reviewCount + sum) /
        (product.reviewCount + extraReviews.length)
      ).toFixed(1),
    );
  }, [product.rating, product.reviewCount, extraReviews]);

  const starDistribution = useMemo(() => {
    if (!productReviews.length) {
      return effectiveReviewCount > 0 ? [84, 12, 4, 0, 0] : [0, 0, 0, 0, 0];
    }
    return [5, 4, 3, 2, 1].map((star) => {
      const count = productReviews.filter((r) => Math.round(r.rating) === star).length;
      return Math.round((count / productReviews.length) * 100);
    });
  }, [effectiveReviewCount, productReviews]);

  const reviewForm = useForm<ReviewForm>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { customer: "", title: "", comment: "" },
  });

  useEffect(() => {
    document.title = `${product.name} — ${product.category} | Sendhur Velan Traders`;
  }, [product.name, product.category]);

  useEffect(() => {
    if (!reviewModalOpen && !sizeGuideOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReviewModalOpen(false);
        setSizeGuideOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reviewModalOpen, sizeGuideOpen]);

  const detailAccordions: Array<[string, string]> = [
    [
      "Product Description & The Science of Restorative Sleep",
      `${product.description} Constructed with ${coreMaterial} (${coreDensity}) and upholstered in ${upholstery} to support neutral spinal posture and steady airflow overnight.`,
    ],
    [
      "Materials & Construction Details",
      `Core: ${coreMaterial}. Upholstery: ${upholstery}. Key capabilities: ${product.features.join(", ")}. Handcrafted in ${origin}.`,
    ],
    [
      "Comfort, Density & Spinal Alignment",
      `Selected profile: ${firmness} at ${thickness} depth. Available comfort profiles for ${product.name}: ${product.firmness.join(", ")}.`,
    ],
    [
      "Comprehensive Size & Measuring Guide",
      `Standard options: ${product.sizes.map((s) => (SIZE_DIMENSION_LABELS[s] ? `${s} (${SIZE_DIMENSION_LABELS[s]})` : s)).join(", ")}. Measure inner bed frame width and length before finalizing.`,
    ],
    [
      "White Glove Delivery",
      "Complimentary doorstep delivery on qualifying orders, scheduled directly with our logistics team.",
    ],
  ];

  const colorGroups = useMemo(() => resolveProductColors(product), [product]);
  const selectedColor = useMemo(
    () => colorGroups.find((group) => group.name === selectedColorState) ?? colorGroups[0] ?? null,
    [colorGroups, selectedColorState],
  );

  const galleryImages = useMemo(() => {
    const seen = new Set<string>();
    const ordered: string[] = [];
    const addUrl = (url: string) => {
      const clean = url.trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      ordered.push(clean);
    };
    for (const url of product.images) addUrl(url);
    for (const group of colorGroups) {
      for (const url of group.images) addUrl(url);
    }
    return ordered.length > 0 ? ordered : ["/images/mattress-1.jpg"];
  }, [colorGroups, product.images]);
  const currentImageIndex = activeImage % galleryImages.length;

  const syncColorForImageIndex = useCallback(
    (index: number) => {
      const targetUrl = galleryImages[index];
      if (!targetUrl || !colorGroups.length) return;
      if (selectedColor?.images.includes(targetUrl)) return;
      const owner = colorGroups.find((group) => group.images.includes(targetUrl));
      if (owner) {
        setSelectedColor(owner.name);
      }
    },
    [colorGroups, galleryImages, selectedColor],
  );

  const scrollToSlide = useCallback(
    (targetIndex: number, behavior?: ScrollBehavior, skipColorSync = false) => {
      const total = galleryImages.length;
      if (total <= 1) return;
      const normalized = ((targetIndex % total) + total) % total;
      setActiveImage(normalized);
      if (!skipColorSync) {
        syncColorForImageIndex(normalized);
      }
      const track = galleryTrackRef.current;
      if (!track) return;
      const targetLeft = normalized * track.clientWidth;
      if (Math.abs(track.scrollLeft - targetLeft) < 2) {
        pendingSlideRef.current = null;
        return;
      }
      pendingSlideRef.current = normalized;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const resolvedBehavior = prefersReducedMotion ? "auto" : (behavior ?? "smooth");
      track.scrollTo({
        left: targetLeft,
        behavior: resolvedBehavior,
      });
      if (resolvedBehavior === "auto") {
        pendingSlideRef.current = null;
        if (lastSettledIndexRef.current !== normalized) {
          lastSettledIndexRef.current = normalized;
          setLiveAnnouncement(`Image ${normalized + 1} of ${total}`);
        }
      }
    },
    [galleryImages.length, syncColorForImageIndex],
  );

  function handleSelectColor(colorName: string) {
    setSelectedColor(colorName);
    const group = colorGroups.find((candidate) => candidate.name === colorName);
    const firstColorImg = group?.images[0]?.trim();
    if (firstColorImg) {
      const targetIndex = galleryImages.indexOf(firstColorImg);
      if (targetIndex >= 0) {
        scrollToSlide(targetIndex, undefined, true);
      }
    }
  }

  const handleGallerySettle = useCallback(() => {
    const track = galleryTrackRef.current;
    if (!track || galleryImages.length <= 1) return;
    const width = track.clientWidth || 1;
    const settled = Math.max(
      0,
      Math.min(galleryImages.length - 1, Math.round(track.scrollLeft / width)),
    );
    pendingSlideRef.current = null;
    setActiveImage(settled);
    syncColorForImageIndex(settled);
    if (lastSettledIndexRef.current !== settled) {
      lastSettledIndexRef.current = settled;
      setLiveAnnouncement(`Image ${settled + 1} of ${galleryImages.length}`);
    }
  }, [galleryImages.length, syncColorForImageIndex]);

  useEffect(() => {
    const track = galleryTrackRef.current;
    if (!track || galleryImages.length <= 1) return;
    const supportsScrollEnd = "onscrollend" in window;
    const onScrollEnd = () => handleGallerySettle();
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", onScrollEnd);
    }
    const onResize = () => {
      const idx = lastSettledIndexRef.current % galleryImages.length;
      track.scrollTo({ left: idx * track.clientWidth, behavior: "auto" });
    };
    window.addEventListener("resize", onResize);
    return () => {
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", onScrollEnd);
      }
      window.removeEventListener("resize", onResize);
      if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
      if (settleTimerRef.current !== null) clearTimeout(settleTimerRef.current);
    };
  }, [galleryImages.length, handleGallerySettle]);

  function addAndGo(checkout = false) {
    if (isOutOfStock) return;
    if (size === "Custom Bespoke") {
      const match = customSize.trim().match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
      const len = match ? Number(match[1]) : 0;
      const wid = match ? Number(match[2]) : 0;
      if (!match || len < 24 || len > 120 || wid < 24 || wid > 120) {
        setCustomError(
          "Enter valid length × width measurements between 24 and 120 in (e.g. 78 × 72 in).",
        );
        return;
      }
    }
    if (product.stock === "In stock" && product.stockCount !== undefined) {
      if (checkout) {
        if (effectiveQuantity > product.stockCount) {
          setToast(
            `Only ${product.stockCount} unit${product.stockCount === 1 ? "" : "s"} in stock.`,
          );
          return;
        }
      } else {
        const inBagQty = cart
          .filter((line) => line.productId === product.id)
          .reduce((sum, line) => sum + line.quantity, 0);
        if (inBagQty + effectiveQuantity > product.stockCount) {
          setToast(
            `Only ${product.stockCount} unit${product.stockCount === 1 ? "" : "s"} in stock (${inBagQty} already in your bag).`,
          );
          return;
        }
      }
    }
    setCustomError("");
    const resolvedSize = size === "Custom Bespoke" ? `Custom (${customSize.trim()})` : size;
    const line = {
      productId: product.id,
      size: resolvedSize,
      thickness,
      firmness,
      ...(selectedColor ? { color: selectedColor.name } : {}),
      quantity: effectiveQuantity,
    };
    if (checkout) {
      startBuyNow(line);
      router.push("/cart?mode=buy-now");
      return;
    }
    addToCart(line);
  }

  function handlePinVerify() {
    setPinResult(checkPincodeServiceability(pincode));
  }

  async function submitReview(values: ReviewForm) {
    const ok = await addReview({
      productId: product.id,
      product: product.name,
      customer: values.customer.trim(),
      rating: reviewRating,
      title: values.title.trim(),
      comment: values.comment.trim(),
    });
    if (!ok) return;
    reviewForm.reset();
    setReviewRating(5);
    setReviewModalOpen(false);
    setToast("Thank you! Your review has been submitted for moderation.");
  }

  return (
    <SiteChrome>
      <main>
        <div className="breadcrumb shell">
          <Link href="/">Home</Link>
          <span>/</span>
          <Link href="/catalog">Shop Mattresses</Link>
          <span>/</span>
          <Link href={`/catalog?category=${encodeURIComponent(product.category)}`}>
            {product.category}
          </Link>
          <span>/</span>
          <span>{product.name}</span>
        </div>

        <section className="product-detail shell">
          <div className="gallery-column">
            <div
              className="main-gallery"
              role="region"
              aria-roledescription="carousel"
              aria-label={`${product.name} product images`}
            >
              {galleryImages.length > 1 && (
                <div className="main-gallery-controls">
                  <button
                    type="button"
                    className="main-gallery-arrow"
                    aria-label="Previous image"
                    onClick={() => scrollToSlide(currentImageIndex - 1)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    className="main-gallery-arrow"
                    aria-label="Next image"
                    onClick={() => scrollToSlide(currentImageIndex + 1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
              <div
                ref={galleryTrackRef}
                className={`main-gallery-track ${galleryImages.length > 1 ? "is-swipeable" : ""} ${isDraggingGallery ? "is-dragging" : ""}`.trim()}
                tabIndex={galleryImages.length > 1 ? 0 : undefined}
                role="group"
                aria-label="Product image slides"
                onScroll={() => {
                  const track = galleryTrackRef.current;
                  if (!track || galleryImages.length <= 1) return;
                  if (!("onscrollend" in globalThis)) {
                    if (settleTimerRef.current !== null) clearTimeout(settleTimerRef.current);
                    settleTimerRef.current = setTimeout(handleGallerySettle, 140);
                  }
                  if (dragStateRef.current?.active || pendingSlideRef.current !== null) return;
                  if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
                  scrollRafRef.current = requestAnimationFrame(() => {
                    const width = track.clientWidth || 1;
                    const nearest = Math.max(
                      0,
                      Math.min(galleryImages.length - 1, Math.round(track.scrollLeft / width)),
                    );
                    setActiveImage((prev) => (prev === nearest ? prev : nearest));
                  });
                }}
                onKeyDown={(event) => {
                  if (galleryImages.length <= 1) return;
                  if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    scrollToSlide(currentImageIndex - 1);
                  } else if (event.key === "ArrowRight") {
                    event.preventDefault();
                    scrollToSlide(currentImageIndex + 1);
                  }
                }}
                onPointerDown={(event) => {
                  if (
                    event.pointerType !== "mouse" ||
                    event.button !== 0 ||
                    galleryImages.length <= 1
                  ) {
                    return;
                  }
                  const track = galleryTrackRef.current;
                  if (!track) return;
                  track.setPointerCapture(event.pointerId);
                  dragStateRef.current = {
                    active: true,
                    startX: event.clientX,
                    startScrollLeft: track.scrollLeft,
                    startIndex: currentImageIndex,
                    moved: false,
                  };
                  setIsDraggingGallery(true);
                }}
                onPointerMove={(event) => {
                  const drag = dragStateRef.current;
                  const track = galleryTrackRef.current;
                  if (!drag?.active || !track) return;
                  const dx = event.clientX - drag.startX;
                  if (Math.abs(dx) > 4) {
                    drag.moved = true;
                  }
                  if (drag.moved) {
                    track.scrollLeft = drag.startScrollLeft - dx;
                  }
                }}
                onPointerUp={(event) => {
                  const drag = dragStateRef.current;
                  const track = galleryTrackRef.current;
                  if (!drag?.active || !track) return;
                  const dx = event.clientX - drag.startX;
                  const width = track.clientWidth || 1;
                  const startIdx = drag.startIndex;
                  const moved = drag.moved;
                  dragStateRef.current = null;
                  setIsDraggingGallery(false);
                  if (track.hasPointerCapture(event.pointerId)) {
                    track.releasePointerCapture(event.pointerId);
                  }
                  if (!moved) return;
                  let targetIdx = startIdx;
                  if (Math.abs(dx) >= Math.min(45, width * 0.14)) {
                    if (Math.abs(dx) > width * 0.65) {
                      targetIdx = Math.max(
                        0,
                        Math.min(galleryImages.length - 1, Math.round(track.scrollLeft / width)),
                      );
                    } else if (dx < 0) {
                      targetIdx = Math.min(galleryImages.length - 1, startIdx + 1);
                    } else {
                      targetIdx = Math.max(0, startIdx - 1);
                    }
                  }
                  requestAnimationFrame(() => scrollToSlide(targetIdx));
                }}
                onPointerCancel={(event) => {
                  const track = galleryTrackRef.current;
                  if (track && track.hasPointerCapture(event.pointerId)) {
                    track.releasePointerCapture(event.pointerId);
                  }
                  if (dragStateRef.current?.active) {
                    const startIdx = dragStateRef.current.startIndex;
                    dragStateRef.current = null;
                    setIsDraggingGallery(false);
                    requestAnimationFrame(() => scrollToSlide(startIdx));
                  }
                }}
              >
                {galleryImages.map((image, index) => (
                  <div
                    className="main-gallery-slide"
                    key={`${image.slice(0, 40)}-${index}`}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${index + 1} of ${galleryImages.length}`}
                  >
                    <Image
                      src={image}
                      alt={`${product.name} view ${index + 1}`}
                      fill
                      priority={index === 0}
                      fetchPriority={index === 0 ? "high" : "low"}
                      loading={index === 0 ? undefined : "lazy"}
                      decoding="async"
                      draggable={false}
                      unoptimized={image.startsWith("data:image/")}
                      sizes="(max-width: 950px) 96vw, 52vw"
                    />
                  </div>
                ))}
              </div>
              {galleryImages.length > 1 && (
                <span className="gallery-slide-counter" aria-hidden="true">
                  {currentImageIndex + 1} / {galleryImages.length}
                </span>
              )}
              {product.warranty && <span className="gallery-warranty">{product.warranty}</span>}
              {isOutOfStock && <span className="micro-view">Out of stock</span>}
              <p className="visually-hidden" role="status" aria-live="polite">
                {liveAnnouncement}
              </p>
            </div>
            {galleryImages.length > 1 && (
              <>
                <div className="thumbnails" role="group" aria-label="Choose product image">
                  {(galleryImages.length > 4 && !showAllThumbnails
                    ? galleryImages.slice(0, 4)
                    : galleryImages
                  ).map((image, index) => (
                    <button
                      type="button"
                      className={index === currentImageIndex ? "selected" : ""}
                      aria-pressed={index === currentImageIndex}
                      aria-label={`View image ${index + 1} of ${galleryImages.length}`}
                      key={`${image.slice(0, 40)}-${index}`}
                      onClick={() => scrollToSlide(index)}
                    >
                      <Image
                        src={image}
                        alt={`${product.name} view ${index + 1}`}
                        fill
                        loading="lazy"
                        decoding="async"
                        unoptimized={image.startsWith("data:image/")}
                        sizes="130px"
                      />
                    </button>
                  ))}
                  {galleryImages.length > 4 && !showAllThumbnails && (
                    <button
                      type="button"
                      className={`thumbnails-more-btn ${currentImageIndex >= 4 ? "selected" : ""}`}
                      aria-expanded={false}
                      aria-label={`Show all ${galleryImages.length} images`}
                      onClick={() => setShowAllThumbnails(true)}
                    >
                      <strong>+{galleryImages.length - 4}</strong>
                      <span>Show all</span>
                    </button>
                  )}
                </div>
                {galleryImages.length > 4 && showAllThumbnails && (
                  <button
                    type="button"
                    className="thumbnails-toggle-btn"
                    aria-expanded={true}
                    onClick={() => setShowAllThumbnails(false)}
                  >
                    Show 4 images
                  </button>
                )}
              </>
            )}
          </div>

          <div className="product-config">
            <span className="product-category">
              {product.category} · SKU {pricing.sku}
            </span>
            <div className="product-title-row">
              <h1>{product.name}</h1>
              <div className="pdp-title-actions">
                <button
                  type="button"
                  className={`round-heart ${inCompare ? "saved" : ""}`}
                  onClick={() =>
                    toggleCompare(
                      product.id,
                      products.map((p) => p.id),
                    )
                  }
                  aria-label={inCompare ? "Remove from compare" : "Compare mattress"}
                  title="Compare"
                >
                  <Scale size={17} />
                </button>
                <button
                  type="button"
                  className={`round-heart ${savedInWishlist ? "saved" : ""}`}
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={savedInWishlist ? "Remove from wishlist" : "Save product"}
                >
                  <Heart fill={savedInWishlist ? "currentColor" : "none"} />
                </button>
              </div>
            </div>
            <div className="rating big">
              <Star fill="currentColor" /> <b>{effectiveRating}</b> ({effectiveReviewCount} verified
              owner reviews) <a href="#reviews">• Reviews</a>
              {inCompare && (
                <Link href="/compare" className="pdp-compare-link">
                  • View comparison ({compareIds.length})
                </Link>
              )}
            </div>
            <div className="price-panel">
              <strong>{formatPrice(pricing.price)}</strong>
              {pricing.savings > 0 && pricing.originalPrice > pricing.price && (
                <>
                  {" "}
                  <s>{formatPrice(pricing.originalPrice)}</s>{" "}
                  <mark>
                    Save {formatPrice(pricing.savings)} ({pricing.discountPercentage}% off)
                  </mark>
                </>
              )}
              <p>
                Price shown for <b>{size}</b> · <b>{thickness}</b>. Inclusive of all GST &amp;
                white-glove delivery across eligible zones.
              </p>
            </div>
            <p className="detail-description">
              {product.description} Engineered to cradle sensitive pressure points while keeping
              your spine in gentle alignment throughout the night.
            </p>
            <div className="detail-benefits">
              {product.features.slice(0, 4).map((feature, index) => {
                const Icons = [Zap, Heart, ShieldCheck, Check];
                const FeatureIcon = Icons[index % Icons.length];
                return (
                  <span key={feature}>
                    <FeatureIcon />
                    <b>{feature}</b>
                    <small>{product.architecture}</small>
                  </span>
                );
              })}
            </div>

            <OptionGroup
              number="1"
              title="Select dimensions"
              options={product.sizes}
              selected={size}
              onSelect={(value) => {
                setSize(value);
                setCustomError("");
              }}
              meta="Sizing guide"
              onMetaClick={() => setSizeGuideOpen(true)}
              sublabelResolver={(opt) => SIZE_DIMENSION_LABELS[opt] || "Standard dimension"}
            />
            {size === "Custom Bespoke" && (
              <label className="custom-dimension">
                Custom bed-frame measurements (Length × Width in inches)
                <input
                  value={customSize}
                  onChange={(event) => {
                    setCustomSize(event.target.value);
                    if (event.target.value.trim()) setCustomError("");
                  }}
                  placeholder="e.g. 78 × 72 in"
                />
                {customError && <small className="form-error">{customError}</small>}
              </label>
            )}
            <OptionGroup
              number="2"
              title="Select core thickness"
              options={product.thicknesses}
              selected={thickness}
              onSelect={setThickness}
            />
            <OptionGroup
              number="3"
              title="Select firmness profile"
              options={product.firmness}
              selected={firmness}
              onSelect={setFirmness}
            />
            {colorGroups.length > 0 && selectedColor && (
              <div className="option-group" role="group" aria-label="Select color">
                <div className="option-heading">
                  <b>4. Select color</b>
                  <span className="pdp-color-heading-meta">
                    <span
                      className="pdp-color-dot"
                      style={{ backgroundColor: selectedColor.hex }}
                      title={selectedColor.hex.toUpperCase()}
                      aria-hidden="true"
                    />
                    <span>{selectedColor.name}</span>
                  </span>
                </div>
                <div className="pdp-color-swatches">
                  {colorGroups.map((group) => {
                    const isSelected = group.name === selectedColor.name;
                    const previewUrl = group.images[0]?.trim();
                    const hexUpper = group.hex.toUpperCase();
                    return (
                      <button
                        type="button"
                        key={group.name}
                        className={`pdp-color-swatch ${isSelected ? "selected" : ""}`}
                        aria-pressed={isSelected}
                        title={`${group.name} (${hexUpper})`}
                        onClick={() => handleSelectColor(group.name)}
                      >
                        {previewUrl && (
                          <span className="pdp-color-thumb" aria-hidden="true">
                            <Image
                              src={previewUrl}
                              alt=""
                              fill
                              loading="lazy"
                              decoding="async"
                              unoptimized={previewUrl.startsWith("data:image/")}
                              sizes="28px"
                            />
                          </span>
                        )}
                        <span
                          className="pdp-color-dot"
                          style={{ backgroundColor: group.hex }}
                          aria-hidden="true"
                        />
                        <span>{group.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="quantity-pin">
              <div>
                <b>Quantity</b>
                <QuantitySelector
                  quantity={effectiveQuantity}
                  min={1}
                  max={maxQty}
                  onChange={setQuantity}
                />
              </div>
              <div>
                <b>Pincode serviceability</b>
                <div className="pin-control">
                  <input
                    value={pincode}
                    maxLength={6}
                    onChange={(event) => {
                      setPincode(event.target.value.replace(/\D/g, ""));
                      setPinResult(null);
                    }}
                    aria-label="Pincode"
                    placeholder="600001"
                  />
                  <button type="button" onClick={handlePinVerify}>
                    Verify
                  </button>
                </div>
              </div>
            </div>
            <div
              className={`delivery-status ${
                pinResult ? (pinResult.serviceable ? "is-verified" : "is-error") : ""
              }`}
            >
              <Truck />
              {pinResult
                ? pinResult.message
                : "Enter a six digit PIN code to check delivery ETA and white-glove availability."}
            </div>

            <div className="purchase-actions">
              <Button type="button" disabled={isOutOfStock} onClick={() => addAndGo(false)}>
                <span>♧</span>{" "}
                {isOutOfStock
                  ? "Out of stock"
                  : `Add to bag · ${formatPrice(pricing.price * effectiveQuantity)}`}
              </Button>
              <Button
                type="button"
                variant="gold"
                disabled={isOutOfStock}
                onClick={() => addAndGo(true)}
              >
                <Zap size={17} fill="currentColor" /> Buy now
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              className="consult"
              onClick={() => openConcierge(`Guidance for ${product.name} (${size}, ${thickness})`)}
            >
              ▢ Consult sleep concierge (+91 98840 47459)
            </Button>

            <div className="trust-cards">
              <span>
                ♧<b>{hospitalityTag}</b>
                <small>Verified build</small>
              </span>
              <span>
                ⌂<b>White glove</b>
                <small>Scheduled delivery</small>
              </span>
            </div>
          </div>
        </section>

        <section className="specs-section shell">
          <div>
            <span className="eyebrow">Deep dive</span>
            <h2>Specifications &amp; Care Details</h2>
            {detailAccordions.map(([label, copy], index) => (
              <div className="spec-accordion" key={label}>
                <button
                  type="button"
                  aria-expanded={openAccordion === index}
                  onClick={() => setOpenAccordion(openAccordion === index ? null : index)}
                >
                  {index + 1}. {label}
                  <ChevronDown className={openAccordion === index ? "rotated" : ""} />
                </button>
                {openAccordion === index && <p>{copy}</p>}
              </div>
            ))}
          </div>
          <aside className="dossier">
            <h3>
              Technical Dossier <span>✺</span>
            </h3>
            {[
              ["Brand atelier", "Sendhur Velan Traders"],
              ["Variant SKU", pricing.sku],
              ...(selectedColor ? [["Color", selectedColor.name] as [string, string]] : []),
              ["Architecture", product.architecture],
              ["Core substance", coreMaterial],
              ["Core density", coreDensity],
              ["Upholstery", upholstery],
              [
                "Selected size",
                size === "Custom Bespoke" && customSize ? `Custom (${customSize})` : size,
              ],
              ["Selected depth", thickness],
              ["Firmness index", firmness],
              ["Craft origin", origin],
              ...(product.warranty ? [["Warranty", product.warranty] as [string, string]] : []),
              ["Certifications", certifications],
            ].map(([key, value]) => (
              <div key={key}>
                <span>{key}</span>
                <b>{value}</b>
              </div>
            ))}
            <p>◉ Specifications reflect your currently selected configuration above.</p>
          </aside>
        </section>

        <section className="reviews-section" id="reviews">
          <div className="shell">
            <div className="reviews-summary">
              <div>
                <span className="eyebrow">Verified owner feedback</span>
                <h2>Restored Mornings, Recorded</h2>
                <p>Approved customer reviews for {product.name}.</p>
              </div>
              <b>
                {effectiveRating}
                <small>Overall · {effectiveReviewCount} ratings</small>
              </b>
              <div className="rating-bars">
                {starDistribution.map((width, index) => (
                  <span key={index}>
                    {5 - index} stars
                    <i>
                      <em style={{ width: `${width}%` }} />
                    </i>
                    {width}%
                  </span>
                ))}
                <Button
                  type="button"
                  className="button-small"
                  onClick={() => setReviewModalOpen(true)}
                >
                  Write a review
                </Button>
              </div>
            </div>

            {productReviews.length > 0 ? (
              <div className="review-cards">
                {productReviews.map((review) => {
                  const stars = Math.max(1, Math.min(5, Math.round(review.rating ?? 5)));
                  return (
                    <article key={review.id}>
                      <div className="stars">
                        {"★".repeat(stars)}
                        {"☆".repeat(5 - stars)}
                      </div>
                      <h3>“{review.title}”</h3>
                      <p>{review.comment}</p>
                      <b>{review.customer}</b>
                      <small className="review-date">{review.createdAt}</small>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="review-empty">
                <p>
                  Be the first verified sleeper to share a review for <b>{product.name}</b>.
                </p>
                <Button
                  type="button"
                  className="button-small"
                  onClick={() => setReviewModalOpen(true)}
                >
                  Submit your review
                </Button>
              </div>
            )}
          </div>
        </section>

        <section className="section shell">
          <div className="section-heading split">
            <div>
              <span className="eyebrow">Complete your suite</span>
              <h2>Related Sleep Architecture</h2>
            </div>
            <Link href="/catalog">Explore all sleep accessories →</Link>
          </div>
          <div className="signature-grid">
            {products
              .filter((candidate) => candidate.id !== product.id)
              .slice(0, 4)
              .map((candidate) => (
                <ProductCard key={candidate.id} product={candidate} />
              ))}
          </div>
        </section>

        {sizeGuideOpen && (
          <div
            className="admin-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Mattress sizing guide"
            onClick={() => setSizeGuideOpen(false)}
          >
            <div className="admin-modal" onClick={(event) => event.stopPropagation()}>
              <header>
                <div>
                  <span>Measuring Guide</span>
                  <h2>Indian Standard &amp; Bespoke Dimensions</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(false)}
                  aria-label="Close sizing guide"
                >
                  <X />
                </button>
              </header>
              <div className="size-guide-body">
                <p>
                  Measure the <b>inner width and inner length</b> of your bedframe ledge from inside
                  wall to inside wall. Leave 0.5 inches clearance for thick cotton fitted sheets.
                </p>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Size</th>
                        <th>Inches (L × W)</th>
                        <th>Centimeters</th>
                        <th>Recommended Room / Sleepers</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <b>Single</b>
                        </td>
                        <td>72 × 36 in</td>
                        <td>183 × 91 cm</td>
                        <td>1 sleeper · Guest or study room</td>
                      </tr>
                      <tr>
                        <td>
                          <b>Double</b>
                        </td>
                        <td>72 × 48 in</td>
                        <td>183 × 122 cm</td>
                        <td>1–2 sleepers · Compact bedroom</td>
                      </tr>
                      <tr>
                        <td>
                          <b>Queen</b>
                        </td>
                        <td>78 × 60 in</td>
                        <td>198 × 152 cm</td>
                        <td>Couple · Standard master suite</td>
                      </tr>
                      <tr>
                        <td>
                          <b>King</b>
                        </td>
                        <td>78 × 72 in</td>
                        <td>198 × 183 cm</td>
                        <td>Couple + child · Spacious master suite</td>
                      </tr>
                      <tr>
                        <td>
                          <b>Custom Bespoke</b>
                        </td>
                        <td>Tailored</td>
                        <td>Exact fit</td>
                        <td>Antique Chettinad / Rosewood frames</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
              <footer>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSizeGuideOpen(false);
                    openConcierge(`Sizing assistance for ${product.name}`);
                  }}
                >
                  <Ruler size={15} /> Ask Craftsman
                </Button>
                <Button type="button" onClick={() => setSizeGuideOpen(false)}>
                  Got it
                </Button>
              </footer>
            </div>
          </div>
        )}

        {reviewModalOpen && (
          <div
            className="admin-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Write a product review"
            onClick={() => setReviewModalOpen(false)}
          >
            <form
              className="admin-modal"
              onClick={(event) => event.stopPropagation()}
              onSubmit={reviewForm.handleSubmit(submitReview)}
            >
              <header>
                <div>
                  <span>Customer feedback</span>
                  <h2>Review {product.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(false)}
                  aria-label="Close review modal"
                >
                  <X />
                </button>
              </header>
              <div className="admin-form-grid">
                <label>
                  Your name
                  <input {...reviewForm.register("customer")} placeholder="Enter your name" />
                  {reviewForm.formState.errors.customer && (
                    <small className="form-error">
                      {reviewForm.formState.errors.customer.message}
                    </small>
                  )}
                </label>
                <div>
                  <span className="rating-picker-label">Star rating</span>
                  <div className="rating-picker">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        className={star <= reviewRating ? "active" : ""}
                        onClick={() => setReviewRating(star)}
                        aria-label={`Rate ${star} out of 5 stars`}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                </div>
                <label className="full">
                  Review headline
                  <input
                    {...reviewForm.register("title")}
                    placeholder="e.g. Remarkable spine alignment and cool sleep surface"
                  />
                  {reviewForm.formState.errors.title && (
                    <small className="form-error">
                      {reviewForm.formState.errors.title.message}
                    </small>
                  )}
                </label>
                <label className="full">
                  Your experience
                  <textarea
                    {...reviewForm.register("comment")}
                    placeholder="Share how this mattress feels after sleeping on it..."
                  />
                  {reviewForm.formState.errors.comment && (
                    <small className="form-error">
                      {reviewForm.formState.errors.comment.message}
                    </small>
                  )}
                </label>
              </div>
              <footer>
                <Button type="button" variant="ghost" onClick={() => setReviewModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={reviewForm.formState.isSubmitting}>
                  {reviewForm.formState.isSubmitting ? "Submitting..." : "Submit for moderation"}
                </Button>
              </footer>
            </form>
          </div>
        )}
      </main>
    </SiteChrome>
  );
}

function OptionGroup({
  number,
  title,
  options,
  selected,
  onSelect,
  meta,
  onMetaClick,
  sublabelResolver,
}: {
  number: string;
  title: string;
  options: string[];
  selected: string;
  onSelect: (value: string) => void;
  meta?: string;
  onMetaClick?: () => void;
  sublabelResolver?: (option: string) => string;
}) {
  return (
    <div className="option-group">
      <div className="option-heading">
        <b>
          {number}. {title}
        </b>
        {meta &&
          (onMetaClick ? (
            <button type="button" className="option-meta-btn" onClick={onMetaClick}>
              {meta}
            </button>
          ) : (
            <span>{meta}</span>
          ))}
      </div>
      <div className="option-buttons">
        {options.map((option) => {
          const tokens = option.trim().split(/\s+/);
          const primaryLabel = sublabelResolver
            ? option
            : tokens.length > 1
              ? tokens.slice(0, -1).join(" ")
              : option;
          const secondaryLabel = sublabelResolver
            ? sublabelResolver(option)
            : tokens.length > 1
              ? tokens[tokens.length - 1]
              : "Standard profile";
          return (
            <button
              type="button"
              onClick={() => onSelect(option)}
              className={selected === option ? "selected" : ""}
              key={option}
            >
              <b>{primaryLabel}</b>
              <small>{secondaryLabel}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
