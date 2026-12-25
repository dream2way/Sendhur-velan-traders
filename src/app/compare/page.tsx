"use client";

import { Check, Scale, ShoppingBag, Star, Trash2, X, Zap } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import { formatPrice, getCategoryProfile, isProductVisible } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

export default function ComparePage() {
  const router = useRouter();
  const hydrated = useHydrated();
  const storeProducts = useProductStore((state) => state.products);
  const storeHiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs);
  const compareIds = useCommerceStore((state) => state.compareIds);
  const cart = useCommerceStore((state) => state.cart);
  const toggleCompare = useCommerceStore((state) => state.toggleCompare);
  const clearCompare = useCommerceStore((state) => state.clearCompare);
  const addToCart = useCommerceStore((state) => state.addToCart);
  const startBuyNow = useCommerceStore((state) => state.startBuyNow);
  const setToast = useCommerceStore((state) => state.setToast);

  const hiddenCatalogs = hydrated ? (storeHiddenCatalogs ?? []) : [];
  const products = (hydrated ? storeProducts : []).filter((p) =>
    isProductVisible(p, hiddenCatalogs),
  );
  const activeCompareIds = hydrated ? compareIds : [];

  const visibleProductIds = products.map((p) => p.id);
  const compared = activeCompareIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const availableToAdd = products.filter((p) => !activeCompareIds.includes(p.id));

  return (
    <SiteChrome>
      <main className="compare-page shell">
        <div className="compare-head">
          <div>
            <span className="eyebrow">Side-by-Side Architecture</span>
            <h1>Compare Sleep Systems</h1>
            <p>
              Evaluate core materials, firmness profiles, warranties, and pricing across up to 3
              mattresses.
            </p>
          </div>
          {compared.length > 0 && (
            <Button type="button" variant="ghost" onClick={clearCompare}>
              <Trash2 size={15} /> Clear comparison
            </Button>
          )}
        </div>

        {compared.length === 0 ? (
          <section className="empty-cart">
            <span>
              <Scale size={24} />
            </span>
            <h1>No sleep systems selected to compare.</h1>
            <p>Pick up to 3 mattresses below or from our catalog to compare specifications.</p>
            <div className="compare-quick-adds">
              {products.slice(0, 4).map((item) => (
                <Button
                  type="button"
                  key={item.id}
                  variant="gold"
                  className="button-small"
                  onClick={() => toggleCompare(item.id, visibleProductIds)}
                >
                  + {item.name}
                </Button>
              ))}
            </div>
            <div className="empty-cart-actions">
              <Link href="/catalog" className="button button-wine">
                Browse catalog
              </Link>
            </div>
          </section>
        ) : (
          <>
            {compared.length < 3 && availableToAdd.length > 0 && (
              <div className="compare-add-bar">
                <label>
                  Add another mattress ({compared.length}/3):
                  <select
                    value=""
                    onChange={(event) => {
                      if (event.target.value) toggleCompare(event.target.value, visibleProductIds);
                    }}
                  >
                    <option value="">Select a mattress to compare...</option>
                    {availableToAdd.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({formatPrice(item.price)})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Specification</th>
                    {compared.map((item) => (
                      <th key={item.id}>
                        <div className="compare-product-head">
                          <button
                            type="button"
                            className="compare-remove"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => toggleCompare(item.id, visibleProductIds)}
                          >
                            <X size={14} />
                          </button>
                          <div className="compare-thumb">
                            <Image
                              src={item.images[0] || "/images/mattress-1.jpg"}
                              alt={item.name}
                              fill
                              unoptimized={Boolean(item.images[0]?.startsWith("data:image/"))}
                              sizes="200px"
                            />
                          </div>
                          <span>{item.category}</span>
                          <Link href={`/products/${item.slug}`}>{item.name}</Link>
                          <strong>
                            {formatPrice(item.price)} <s>{formatPrice(item.originalPrice)}</s>
                          </strong>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Rating</td>
                    {compared.map((item) => (
                      <td key={item.id}>
                        <span className="compare-rating">
                          <Star size={13} fill="currentColor" /> {item.rating} ({item.reviewCount})
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Core Material</td>
                    {compared.map((item) => (
                      <td key={item.id}>
                        {item.coreMaterial ?? getCategoryProfile(item.category).coreMaterial}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Core Density</td>
                    {compared.map((item) => (
                      <td key={item.id}>
                        {item.coreDensity ?? getCategoryProfile(item.category).coreDensity}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Upholstery</td>
                    {compared.map((item) => (
                      <td key={item.id}>
                        {item.upholstery ?? getCategoryProfile(item.category).upholstery}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Firmness Options</td>
                    {compared.map((item) => (
                      <td key={item.id}>{item.firmness.join(", ")}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Thicknesses</td>
                    {compared.map((item) => (
                      <td key={item.id}>{item.thicknesses.join(", ")}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Sizes</td>
                    {compared.map((item) => (
                      <td key={item.id}>{item.sizes.join(", ")}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Warranty</td>
                    {compared.map((item) => (
                      <td key={item.id}>{item.warranty || "—"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td>Availability</td>
                    {compared.map((item) => {
                      const outOfStock =
                        item.stock === "Out of stock" ||
                        (item.stock === "In stock" &&
                          item.stockCount !== undefined &&
                          item.stockCount <= 0);
                      return (
                        <td key={item.id}>
                          {outOfStock
                            ? "Out of stock"
                            : item.stock === "Made to order"
                              ? "Made to order"
                              : "Available"}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td>Key Features</td>
                    {compared.map((item) => (
                      <td key={item.id}>
                        <ul className="compare-features">
                          {item.features.map((f) => (
                            <li key={f}>
                              <Check size={12} /> {f}
                            </li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>Actions</td>
                    {compared.map((item) => {
                      const outOfStock =
                        item.stock === "Out of stock" ||
                        (item.stock === "In stock" &&
                          item.stockCount !== undefined &&
                          item.stockCount <= 0);
                      const defaultSize = item.sizes[0] ?? "Standard";
                      return (
                        <td key={item.id}>
                          <div className="compare-actions">
                            <Button
                              type="button"
                              className="button-small"
                              disabled={outOfStock}
                              onClick={() => {
                                if (defaultSize.startsWith("Custom")) {
                                  setToast("Select custom dimensions on the product page.");
                                  router.push(`/products/${item.slug}`);
                                  return;
                                }
                                if (item.stock === "In stock" && item.stockCount !== undefined) {
                                  const inBagQty = cart
                                    .filter((l) => l.productId === item.id)
                                    .reduce((sum, l) => sum + l.quantity, 0);
                                  if (inBagQty + 1 > item.stockCount) {
                                    setToast(
                                      `Only ${item.stockCount} unit${item.stockCount === 1 ? "" : "s"} in stock.`,
                                    );
                                    return;
                                  }
                                }
                                addToCart({
                                  productId: item.id,
                                  size: defaultSize,
                                  thickness: item.thicknesses[0] ?? "Standard",
                                  firmness: item.firmness[0] ?? "Medium Firm 7/10",
                                  ...(item.colors?.[0]?.name ? { color: item.colors[0].name } : {}),
                                  quantity: 1,
                                });
                              }}
                            >
                              <ShoppingBag size={13} /> Add to cart
                            </Button>
                            <Button
                              type="button"
                              variant="gold"
                              className="button-small"
                              disabled={outOfStock}
                              onClick={() => {
                                if (defaultSize.startsWith("Custom")) {
                                  setToast("Select custom dimensions on the product page.");
                                  router.push(`/products/${item.slug}`);
                                  return;
                                }
                                startBuyNow({
                                  productId: item.id,
                                  size: defaultSize,
                                  thickness: item.thicknesses[0] ?? "Standard",
                                  firmness: item.firmness[0] ?? "Medium Firm 7/10",
                                  ...(item.colors?.[0]?.name ? { color: item.colors[0].name } : {}),
                                  quantity: 1,
                                });
                                router.push("/cart?mode=buy-now");
                              }}
                            >
                              <Zap size={13} fill="currentColor" /> Buy now
                            </Button>
                            <Link
                              href={`/products/${item.slug}`}
                              className="button button-ghost button-small"
                            >
                              Configure
                            </Link>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </SiteChrome>
  );
}
