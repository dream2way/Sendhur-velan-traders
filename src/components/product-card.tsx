"use client";

import { Heart, Scale, ShoppingBag, ShoppingCart, Star, Zap } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Product } from "@/data/products";
import { formatPrice, formatProductSizeLabel, isProductVisible } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

export function ProductCard({
  product,
  variant = "full",
}: {
  product: Product;
  variant?: "full" | "simple";
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const cart = useCommerceStore((state) => state.cart);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const compareIds = useCommerceStore((state) => state.compareIds);
  const toggleWishlist = useCommerceStore((state) => state.toggleWishlist);
  const toggleCompare = useCommerceStore((state) => state.toggleCompare);
  const addToCart = useCommerceStore((state) => state.addToCart);
  const startBuyNow = useCommerceStore((state) => state.startBuyNow);
  const setToast = useCommerceStore((state) => state.setToast);
  const storeProducts = useProductStore((state) => state.products);
  const hiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs ?? []);
  const visibleProductIds = (hydrated ? storeProducts : [])
    .filter((p) => isProductVisible(p, hydrated ? hiddenCatalogs : []))
    .map((p) => p.id);

  const saved = hydrated && wishlist.includes(product.id);
  const inCompare = hydrated && compareIds.includes(product.id);
  const discount = product.discountPercentage;
  const defaultSize = product.sizes[0] ?? "Standard";
  const defaultThickness = product.thicknesses[0] ?? "Standard";
  const defaultFirmness = product.firmness[0] ?? "Medium Firm 7/10";
  const stockCount = product.stockCount;
  const isOutOfStock =
    product.stock === "Out of stock" ||
    (product.stock === "In stock" && stockCount !== undefined && stockCount <= 0);
  const primaryImage = product.images[0] || "/images/mattress-1.jpg";
  const isDataUrl = primaryImage.startsWith("data:image/");

  const stockCue = isOutOfStock
    ? "Out of stock"
    : product.stock === "Made to order"
      ? "Made to order"
      : "";

  const defaultColor = product.colors?.[0]?.name;
  const defaultVariant = {
    productId: product.id,
    size: defaultSize,
    thickness: defaultThickness,
    firmness: defaultFirmness,
    ...(defaultColor ? { color: defaultColor } : {}),
    quantity: 1,
  };

  function handleAddToCart() {
    if (isOutOfStock) return;
    if (defaultSize.startsWith("Custom")) {
      setToast("Select custom dimensions on the product page.");
      router.push(`/products/${product.slug}`);
      return;
    }
    if (product.stock === "In stock" && stockCount !== undefined) {
      const inBagQty = cart
        .filter((line) => line.productId === product.id)
        .reduce((sum, line) => sum + line.quantity, 0);
      if (inBagQty + 1 > stockCount) {
        setToast(`Only ${stockCount} unit${stockCount === 1 ? "" : "s"} in stock.`);
        return;
      }
    }
    addToCart(defaultVariant);
  }

  function handleBuyNow() {
    if (isOutOfStock) return;
    if (defaultSize.startsWith("Custom")) {
      setToast("Select custom dimensions on the product page.");
      router.push(`/products/${product.slug}`);
      return;
    }
    if (product.stock === "In stock" && stockCount !== undefined && stockCount < 1) {
      setToast("This item is currently out of stock.");
      return;
    }
    startBuyNow(defaultVariant);
    router.push("/cart?mode=buy-now");
  }

  if (variant === "simple") {
    const sizePill =
      formatProductSizeLabel(product) ??
      (defaultSize && !defaultSize.startsWith("Custom") ? defaultSize : product.category);
    const specPill =
      defaultThickness && defaultThickness !== "Standard"
        ? defaultThickness
        : product.warranty || product.category;

    return (
      <article className="product-card product-card-simple">
        <div className="product-media">
          <Link href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
            <Image
              src={primaryImage}
              alt={product.name}
              fill
              unoptimized={isDataUrl}
              className={isDataUrl ? "contain-fit" : undefined}
              sizes="(max-width: 680px) 48vw, (max-width: 1100px) 30vw, 260px"
            />
          </Link>
        </div>
        <div className="product-body product-body-simple">
          <Link href={`/products/${product.slug}`}>
            <h3>{product.name}</h3>
          </Link>
          <span className="product-pill-size">{sizePill}</span>
          <span className="product-pill-spec">{specPill}</span>
          <div className="product-price product-price-simple">
            <strong>{formatPrice(product.price)}</strong>
          </div>
          {isOutOfStock ? (
            <button type="button" className="order-now-pill" disabled>
              Out of stock
            </button>
          ) : (
            <button type="button" className="order-now-pill" onClick={handleBuyNow}>
              <ShoppingCart size={14} /> Order Now
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="product-card">
      <div className="product-media">
        <Link href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
          <Image
            src={primaryImage}
            alt={product.name}
            fill
            unoptimized={isDataUrl}
            className={isDataUrl ? "contain-fit" : undefined}
            sizes="(max-width: 680px) 48vw, (max-width: 1100px) 30vw, 260px"
          />
        </Link>
        <span className="product-badge">{product.badge}</span>
        <div className="product-media-actions">
          <button
            type="button"
            className={`wishlist-button ${saved ? "saved" : ""}`}
            onClick={() => toggleWishlist(product.id)}
            aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          >
            <Heart size={16} fill={saved ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            className={`compare-icon-button ${inCompare ? "saved" : ""}`}
            onClick={() => toggleCompare(product.id, visibleProductIds)}
            aria-label={inCompare ? "Remove from comparison" : "Add to comparison"}
            title={inCompare ? "In comparison" : "Compare"}
          >
            <Scale size={15} />
          </button>
        </div>
      </div>
      <div className="product-body">
        <span className="product-category">{product.category}</span>
        <Link href={`/products/${product.slug}`}>
          <h3>{product.name}</h3>
        </Link>
        <div className="rating">
          <Star size={13} fill="currentColor" /> <b>{product.rating}</b> ({product.reviewCount})
        </div>
        <div className="product-price">
          <strong>{formatPrice(product.price)}</strong>
          {product.originalPrice > product.price && discount > 0 && (
            <>
              <s>{formatPrice(product.originalPrice)}</s>
              <em>{discount}% off</em>
            </>
          )}
        </div>
        {(product.warranty || stockCue) && (
          <div className="warranty">
            {product.warranty || ""}
            {stockCue && <span>{stockCue}</span>}
          </div>
        )}
        {isOutOfStock ? (
          <button type="button" className="add-bag" disabled>
            <ShoppingBag size={14} /> Out of stock
          </button>
        ) : (
          <div className="product-card-actions">
            <button type="button" className="add-bag" onClick={handleAddToCart}>
              <ShoppingBag size={14} /> Add to cart
            </button>
            <button type="button" className="buy-now" onClick={handleBuyNow}>
              <Zap size={14} fill="currentColor" /> Buy now
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
