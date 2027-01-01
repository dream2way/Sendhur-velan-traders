"use client";

import {
  Check,
  Grid2X2,
  Heart,
  Leaf,
  List,
  RotateCcw,
  SlidersHorizontal,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ProductCard } from "@/components/product-card";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import { compareProductsBySize, isProductVisible } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

type Filters = {
  architecture: string[];
  price: string[];
  dimensions: string[];
  firmness: string[];
  depth: string[];
  availability: string[];
};

const emptyFilters: Filters = {
  architecture: [],
  price: [],
  dimensions: [],
  firmness: [],
  depth: [],
  availability: [],
};

const groups: Array<{ key: keyof Filters; label: string; options: Array<[string, string]> }> = [
  {
    key: "architecture",
    label: "Mattress architecture",
    options: [
      ["Natural Latex", "Natural Latex"],
      ["Orthopedic", "Orthopedic Spine-Support"],
      ["Memory Foam", "Memory Foam Contouring"],
      ["Premium Foam", "Premium High-Resilience"],
      ["Luxury Hybrid", "Royal Euro-Top Hybrid"],
      ["Pillows & Accessories", "Pillows & Accessories"],
    ],
  },
  {
    key: "price",
    label: "Starting price",
    options: [
      ["under-10", "Under ₹10,000"],
      ["10-15", "₹10,000 – ₹15,000"],
      ["15-25", "₹15,000 – ₹25,000"],
      ["25-40", "₹25,000 – ₹40,000"],
      ["40-plus", "Above ₹40,000"],
    ],
  },
  {
    key: "dimensions",
    label: "Dimensions",
    options: [
      ["Single", "Single (72×36 in)"],
      ["Double", "Double (72×48 in)"],
      ["Queen", "Queen (78×60 in)"],
      ["King", "King (78×72 in)"],
      ["Custom", "Custom Bespoke Size"],
    ],
  },
  {
    key: "firmness",
    label: "Firmness rating",
    options: [
      ["Medium Soft", "Medium Soft · 5/10"],
      ["Medium Firm", "Medium Firm (Doctor Rec.) · 7/10"],
      ["Orthopedic Firm", "Firm (Orthopedic) · 9/10"],
    ],
  },
  {
    key: "depth",
    label: "Mattress depth",
    options: [
      ["1", "1 Inch (Slim/Topper)"],
      ["2", "2 Inches (Travel/Folding)"],
      ["3", "3 Inches (Compact)"],
      ["4", "4 Inches (Minimalist/Guest)"],
      ["6", "6 Inches (Standard Luxury)"],
      ["8", "8 Inches (Royal Deep Comfort)"],
      ["10", "10–12 Inches (Grand Suite)"],
    ],
  },
  {
    key: "availability",
    label: "Stock & crafting",
    options: [
      ["In stock", "Ready to Ship"],
      ["Made to order", "Handcrafted to Order"],
    ],
  },
];

function matchesPrice(price: number, filter: string) {
  if (filter === "under-10") return price < 10000;
  if (filter === "10-15") return price >= 10000 && price < 15000;
  if (filter === "15-25") return price >= 15000 && price < 25000;
  if (filter === "25-40") return price >= 25000 && price < 40000;
  return price >= 40000;
}

export default function CatalogPage() {
  return (
    <Suspense fallback={<main className="catalog-loading" aria-busy="true" />}>
      <CatalogContent />
    </Suspense>
  );
}

function CatalogContent() {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category") || "";
  const searchParam = searchParams.get("search")?.trim() || "";
  const warrantyParam = searchParams.get("warranty")?.trim() || "";
  const showWishlist = searchParams.get("wishlist") === "true";
  const urlKey = `${categoryParam}|${searchParam}|${warrantyParam}|${showWishlist}`;

  return (
    <CatalogInner
      key={urlKey}
      categoryParam={categoryParam}
      searchParam={searchParam}
      warrantyParam={warrantyParam}
      showWishlist={showWishlist}
      urlKey={urlKey}
    />
  );
}

function CatalogInner({
  categoryParam,
  searchParam,
  warrantyParam,
  showWishlist,
  urlKey,
}: {
  categoryParam: string;
  searchParam: string;
  warrantyParam: string;
  showWishlist: boolean;
  urlKey: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();

  const [filterOverride, setFilterOverride] = useState<Filters | null>(null);
  const [sort, setSort] = useState("recommended");
  const [pageState, setPageState] = useState<{ forKey: string; page: number }>({
    forKey: "",
    page: 1,
  });
  const [drawer, setDrawer] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");

  const setToast = useCommerceStore((state) => state.setToast);
  const openConcierge = useCommerceStore((state) => state.openConcierge);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const storeProducts = useProductStore((state) => state.products);
  const cloudLoaded = useProductStore((state) => state.cloudLoaded);
  const customCatalogs = useProductStore((state) => state.customCatalogs);
  const removedDefaultCatalogs = useProductStore((state) => state.removedDefaultCatalogs);
  const storeHiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs);

  const hiddenCatalogs = useMemo(
    () => (hydrated ? (storeHiddenCatalogs ?? []) : []),
    [hydrated, storeHiddenCatalogs],
  );
  const removedCatalogs = useMemo(
    () => (hydrated ? removedDefaultCatalogs : []),
    [hydrated, removedDefaultCatalogs],
  );
  const products = useMemo(
    () =>
      (hydrated ? storeProducts : []).filter((product) =>
        isProductVisible(product, hiddenCatalogs),
      ),
    [hiddenCatalogs, hydrated, storeProducts],
  );
  const isLoadingCatalog =
    !products.length && (!hydrated || (isFirebaseConfigured && !cloudLoaded));
  const extraCategories = useMemo(() => {
    const base = new Set(groups[0].options.map(([value]) => value.toLowerCase()));
    const hiddenSet = new Set(hiddenCatalogs.map((c) => c.toLowerCase()));
    const extras: string[] = [];
    const candidates = [
      ...(hydrated ? customCatalogs : []),
      ...products.map((product) => product.category),
    ];
    for (const cat of candidates) {
      const clean = cat.trim();
      if (clean && !base.has(clean.toLowerCase()) && !hiddenSet.has(clean.toLowerCase())) {
        base.add(clean.toLowerCase());
        extras.push(clean);
      }
    }
    return extras;
  }, [customCatalogs, hiddenCatalogs, hydrated, products]);
  const activeWishlist = useMemo(() => (hydrated ? wishlist : []), [hydrated, wishlist]);

  const filters = useMemo<Filters>(() => {
    if (filterOverride) {
      return filterOverride;
    }
    return categoryParam ? { ...emptyFilters, architecture: [categoryParam] } : emptyFilters;
  }, [categoryParam, filterOverride]);

  useEffect(() => {
    if (!drawer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawer]);

  const filtered = useMemo(() => {
    const normalizeQuery = (value: string) => value.toLowerCase().replace(/\s*[×*x]\s*/g, "x");
    const query = normalizeQuery(searchParam);
    const result = products.filter((product) => {
      const prop: Record<keyof Filters, boolean> = {
        architecture:
          !filters.architecture.length ||
          filters.architecture.some(
            (filter) =>
              product.category.trim().toLowerCase() === filter.trim().toLowerCase() ||
              product.architecture.toLowerCase().includes(filter.trim().toLowerCase()) ||
              (filter === "Pillows & Accessories" && product.architecture.includes("Pillows")),
          ),
        price:
          !filters.price.length ||
          filters.price.some((filter) => matchesPrice(product.price, filter)),
        dimensions:
          !filters.dimensions.length ||
          filters.dimensions.some((filter) =>
            filter === "Custom"
              ? product.sizes.includes("Custom Bespoke")
              : product.sizes.includes(filter),
          ),
        firmness:
          !filters.firmness.length ||
          filters.firmness.some((filter) =>
            product.firmness.some((firmness) =>
              filter === "Orthopedic Firm"
                ? firmness.includes("Orthopedic") || firmness.startsWith("Firm")
                : firmness.startsWith(filter),
            ),
          ),
        depth:
          !filters.depth.length ||
          filters.depth.some((filter) =>
            product.thicknesses.some((thickness) => thickness.startsWith(`${filter}"`)),
          ),
        availability: !filters.availability.length || filters.availability.includes(product.stock),
      };

      const matchesWishlist = !showWishlist || activeWishlist.includes(product.id);
      const productWarranty = product.warranty?.trim() ?? "";
      const matchesWarranty =
        !warrantyParam ||
        (warrantyParam.toLowerCase() === "all"
          ? Boolean(productWarranty)
          : productWarranty.toLowerCase() === warrantyParam.toLowerCase());
      const matchesSearch =
        !query ||
        normalizeQuery(
          `${product.name} ${product.category} ${product.description} ${product.architecture} ${product.sizes.join(" ")}`,
        ).includes(query);

      return (
        Object.values(prop).every(Boolean) && matchesWishlist && matchesWarranty && matchesSearch
      );
    });

    return [...result].sort((a, b) =>
      sort === "price-low"
        ? a.price - b.price
        : sort === "price-high"
          ? b.price - a.price
          : sort === "rating"
            ? b.rating - a.rating
            : compareProductsBySize(a, b) || b.reviewCount - a.reviewCount,
    );
  }, [filters, products, searchParam, showWishlist, sort, warrantyParam, activeWishlist]);

  const perPage = 8;
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const filterKey = `${urlKey}|${sort}|${JSON.stringify(filters)}`;
  const rawPage = pageState.forKey === filterKey ? pageState.page : 1;
  const safePage = Math.min(rawPage, pages);
  const shown = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  function setPage(nextPage: number) {
    setPageState({ forKey: filterKey, page: nextPage });
  }

  function toggle(key: keyof Filters, value: string) {
    const exists = filters[key].some((item) => item.toLowerCase() === value.toLowerCase());
    const nextFilters: Filters = {
      ...filters,
      [key]: exists
        ? filters[key].filter((item) => item.toLowerCase() !== value.toLowerCase())
        : [...filters[key], value],
    };
    setFilterOverride(nextFilters);
    setPageState({ forKey: `${urlKey}|${sort}|${JSON.stringify(nextFilters)}`, page: 1 });
  }

  function reset() {
    setFilterOverride(emptyFilters);
    setPageState({ forKey: `${urlKey}|${sort}|${JSON.stringify(emptyFilters)}`, page: 1 });
    if (categoryParam || searchParam || warrantyParam || showWishlist) {
      router.replace("/catalog", { scroll: false });
    }
  }

  const totalFilters = Object.values(filters).flat().length;
  const headingCategory =
    filters.architecture.length === 1 && !searchParam && !warrantyParam && !showWishlist
      ? filters.architecture[0]
      : "";
  const headingWarranty =
    warrantyParam && !searchParam && !showWishlist
      ? warrantyParam.toLowerCase() === "all"
        ? "Warranty Protected"
        : warrantyParam
      : "";
  const activeFilterChips = groups.flatMap((group) =>
    filters[group.key].map((value) => ({ groupKey: group.key, value })),
  );

  return (
    <SiteChrome>
      <main>
        <section className="catalog-intro shell">
          <span className="eyebrow">
            {showWishlist ? "♥ Saved collection" : "◉ Bespoke sleep systems"}
          </span>
          <h1>
            {showWishlist
              ? "Your Saved Sanctuary Wishlist."
              : headingWarranty
                ? `${headingWarranty} Collection.`
                : headingCategory
                  ? `${headingCategory} Collection.`
                  : "Find Your Perfect Mattress."}
          </h1>
          <p>
            {showWishlist ? (
              <>
                Review your shortlisted mattresses and sleep accessories.{" "}
                <Link href="/catalog" className="inline-catalog-link">
                  Browse the full collection →
                </Link>
              </>
            ) : warrantyParam ? (
              <>
                Showing products backed by <b>{headingWarranty}</b>.{" "}
                <Link href="/catalog" className="inline-catalog-link">
                  View all products →
                </Link>
              </>
            ) : searchParam ? (
              <>
                Showing collection matches for <b>“{searchParam}”</b>.{" "}
                <Link href="/catalog" className="inline-catalog-link">
                  Clear search →
                </Link>
              </>
            ) : (
              "Explore our complete mattress collection and discover comfort designed around your individual posture and sleep architecture. Handcrafted in Tamil Nadu with precision support and breathable comfort."
            )}
          </p>
          <div className="catalog-benefits">
            <span>
              <Leaf /> <b>Breathable Comfort</b>
              <small>Crafted for restful sleep</small>
            </span>
            <span>
              <Truck /> <b>White Glove Delivery</b>
              <small>Complimentary setup</small>
            </span>
          </div>
        </section>

        <section className="catalog-body shell">
          <button
            type="button"
            className="mobile-filter-trigger"
            onClick={() => setDrawer(true)}
            aria-expanded={drawer}
          >
            <SlidersHorizontal size={17} /> Filters {totalFilters > 0 && `(${totalFilters})`}
          </button>
          <FilterPanel
            filters={filters}
            toggle={toggle}
            reset={reset}
            onApply={() => setToast("Filters applied to the collection.")}
            onConcierge={() => openConcierge("Mattress & Firmness Consultation")}
            extraCategories={extraCategories}
            hiddenCatalogs={hiddenCatalogs}
            removedCatalogs={removedCatalogs}
            className="desktop-filters"
          />
          {drawer && (
            <div
              className="filter-drawer-overlay"
              role="dialog"
              aria-modal="true"
              aria-label="Filter collection"
              onClick={() => setDrawer(false)}
            >
              <aside className="filter-drawer" onClick={(event) => event.stopPropagation()}>
                <div className="drawer-title">
                  <b>Refine Suite</b>
                  <button type="button" onClick={() => setDrawer(false)} aria-label="Close filters">
                    <X />
                  </button>
                </div>
                <FilterPanel
                  filters={filters}
                  toggle={toggle}
                  reset={reset}
                  onApply={() => {
                    setToast("Filters applied to the collection.");
                    setDrawer(false);
                  }}
                  onConcierge={() => {
                    setDrawer(false);
                    openConcierge("Mattress & Firmness Consultation");
                  }}
                  extraCategories={extraCategories}
                  hiddenCatalogs={hiddenCatalogs}
                  removedCatalogs={removedCatalogs}
                />
              </aside>
            </div>
          )}

          <div className="catalog-products">
            <div className="catalog-toolbar">
              <div>
                <span>
                  Showing{" "}
                  <b>
                    {filtered.length ? (safePage - 1) * perPage + 1 : 0}–
                    {Math.min(safePage * perPage, filtered.length)}
                  </b>{" "}
                  of <b>{filtered.length}</b> Mastercrafted Sleep Systems
                </span>
                {(totalFilters > 0 || searchParam || warrantyParam || showWishlist) && (
                  <div className="filter-tags">
                    {warrantyParam && (
                      <button
                        type="button"
                        onClick={() => router.replace("/catalog", { scroll: false })}
                      >
                        {headingWarranty} <X size={11} />
                      </button>
                    )}
                    {activeFilterChips.map(({ groupKey, value }) => (
                      <button
                        type="button"
                        key={`${groupKey}-${value}`}
                        onClick={() => toggle(groupKey, value)}
                      >
                        {value} <X size={11} />
                      </button>
                    ))}
                    <button type="button" onClick={reset}>
                      Clear all
                    </button>
                  </div>
                )}
              </div>
              <div className="sort-control">
                <label>
                  Sort by:{" "}
                  <select
                    value={sort}
                    onChange={(event) => {
                      setSort(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="recommended">Recommended</option>
                    <option value="rating">Top rated</option>
                    <option value="price-low">Price: Low to high</option>
                    <option value="price-high">Price: High to low</option>
                  </select>
                </label>
                <button
                  type="button"
                  className={view === "grid" ? "selected" : ""}
                  aria-label="Grid view"
                  aria-pressed={view === "grid"}
                  onClick={() => setView("grid")}
                >
                  <Grid2X2 />
                </button>
                <button
                  type="button"
                  className={view === "list" ? "selected" : ""}
                  aria-label="Two-column view"
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                >
                  <List />
                </button>
              </div>
            </div>

            {shown.length ? (
              <div className={`catalog-grid ${view === "list" ? "catalog-list" : ""}`}>
                {shown.map((product) => (
                  <ProductCard product={product} key={product.id} />
                ))}
              </div>
            ) : isLoadingCatalog ? (
              <div className="empty-results" aria-busy="true">
                <h2>Loading collection...</h2>
                <p>Fetching live sleep systems from the atelier catalog.</p>
              </div>
            ) : (
              <div className="empty-results">
                <h2>
                  {showWishlist ? (
                    <>
                      <Heart size={24} style={{ display: "inline", marginRight: 8 }} />
                      Your wishlist is empty
                    </>
                  ) : (
                    "No mattresses found"
                  )}
                </h2>
                <p>
                  {showWishlist
                    ? "Tap the heart icon on any mattress to save it for side-by-side comparison."
                    : "Try changing the filters or use a broader search."}
                </p>
                <Button type="button" onClick={reset}>
                  {showWishlist ? "Explore all mattresses" : "Reset filters"}
                </Button>
              </div>
            )}

            {filtered.length > 0 && (
              <div className="pagination">
                <span>
                  Page {safePage} of {pages} ({filtered.length} total items)
                </span>
                <div>
                  <button
                    type="button"
                    disabled={safePage === 1}
                    onClick={() => setPage(safePage - 1)}
                  >
                    Previous
                  </button>
                  {Array.from({ length: pages }, (_, index) => (
                    <button
                      type="button"
                      className={safePage === index + 1 ? "selected" : ""}
                      key={index}
                      onClick={() => setPage(index + 1)}
                    >
                      {index + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safePage === pages}
                    onClick={() => setPage(safePage + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="custom-banner">
          <div className="shell custom-banner-inner">
            <div>
              <span className="eyebrow dark">⌁ Master craftsmen atelier</span>
              <h2>Need a Custom Sized Mattress for Antique or Designer Bed Frames?</h2>
              <p>
                From imperial four-poster beds to contemporary floating frames, our master craftsmen
                handcraft any dimension in centimeters or inches.
              </p>
            </div>
            <div>
              <a href="tel:+919884047459">☎ +91 98840 47459</a>
              <a href="tel:+918072542772">☎ +91 80725 42772</a>
              <Button
                type="button"
                variant="gold"
                onClick={() => openConcierge("Custom Bespoke Bed Dimensions")}
              >
                Request custom dimensions
              </Button>
            </div>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}

function FilterPanel({
  filters,
  toggle,
  reset,
  onApply,
  onConcierge,
  extraCategories = [],
  hiddenCatalogs = [],
  removedCatalogs = [],
  className = "",
}: {
  filters: Filters;
  toggle: (key: keyof Filters, value: string) => void;
  reset: () => void;
  onApply: () => void;
  onConcierge: () => void;
  extraCategories?: string[];
  hiddenCatalogs?: string[];
  removedCatalogs?: string[];
  className?: string;
}) {
  const excludedSet = new Set([
    ...hiddenCatalogs.map((c) => c.toLowerCase()),
    ...removedCatalogs.map((c) => c.toLowerCase()),
  ]);
  const dynamicGroups = groups.map((group) =>
    group.key === "architecture"
      ? {
          ...group,
          options: [
            ...group.options.filter(([value]) => !excludedSet.has(value.toLowerCase())),
            ...extraCategories
              .filter((cat) => !excludedSet.has(cat.toLowerCase()))
              .map((cat): [string, string] => [cat, cat]),
          ],
        }
      : group,
  );

  return (
    <aside className={`filters ${className}`}>
      <div className="filter-head">
        <b>
          <SlidersHorizontal size={15} /> Refine suite
        </b>
        <button type="button" onClick={reset}>
          <RotateCcw size={13} /> Reset all
        </button>
      </div>
      {dynamicGroups.map((group) => (
        <fieldset key={group.key}>
          <legend>{group.label}</legend>
          {group.options.map(([value, label]) => (
            <label key={value}>
              <input
                type="checkbox"
                checked={filters[group.key].some(
                  (item) => item.toLowerCase() === value.toLowerCase(),
                )}
                onChange={() => toggle(group.key, value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <Button type="button" onClick={onApply} className="apply-button">
        <Check size={15} /> Apply filters
      </Button>
      <div className="concierge-card">
        <span>☼ Sleep concierge</span>
        <h3>Need guidance selecting density?</h3>
        <p>Talk directly to master mattress craftsmen in Coimbatore.</p>
        <a href="tel:+919884047459">☎ Direct: +91 98840 47459</a>
        <a href="tel:+918072542772">☎ Support: +91 80725 42772</a>
        <button type="button" className="concierge-card-btn" onClick={onConcierge}>
          Request sleep consultation →
        </button>
      </div>
    </aside>
  );
}
