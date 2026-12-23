"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Heart, Menu, PackageCheck, Scale, Search, ShoppingBag, UserRound, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ConciergeModal } from "@/components/concierge-modal";
import { WhatsAppBot } from "@/components/whatsapp-bot";
import { Button } from "@/components/ui";
import { isProductVisible, products as seedProducts } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { SITE_EMAIL, SITE_PHONE_PRIMARY, SITE_PHONE_SECONDARY } from "@/lib/site";
import { useAdminStore } from "@/store/admin-store";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const navItems = [
  { label: "Home", href: "/", categoryMatch: null },
  { label: "Shop Mattresses", href: "/catalog", categoryMatch: "" },
  { label: "Compare", href: "/compare", categoryMatch: null },
  { label: "Track Order", href: "/orders/track", categoryMatch: null },
  { label: "About Us", href: "/#about", categoryMatch: null },
] as const;

export function AnnouncementBar() {
  return (
    <div className="announcement-bar">
      <span>‹ Discover premium comfort | explore our mattress collection</span>
      <span>
        ☎ {SITE_PHONE_PRIMARY} · {SITE_PHONE_SECONDARY}
      </span>
    </div>
  );
}

function DesktopNavLinks() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeCategory = pathname === "/catalog" ? (searchParams.get("category") ?? "") : null;

  return (
    <nav className="desktop-nav" aria-label="Primary navigation">
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/"
            : item.categoryMatch !== null
              ? pathname === "/catalog" && activeCategory === item.categoryMatch
              : item.href.startsWith("/") && !item.href.includes("#")
                ? pathname.startsWith(item.href)
                : false;

        return (
          <Link key={item.label} href={item.href} className={isActive ? "active" : ""}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopNavFallback() {
  return (
    <nav className="desktop-nav" aria-label="Primary navigation">
      {navItems.map((item) => (
        <Link key={item.label} href={item.href}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function Navbar() {
  const router = useRouter();
  const hydrated = useHydrated();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("");
  const cart = useCommerceStore((state) => state.cart);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const openConcierge = useCommerceStore((state) => state.openConcierge);
  const user = useAuthStore((state) => state.user);
  const storeProducts = useProductStore((state) => state.products);
  const hiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs);

  const activeProducts = hydrated ? storeProducts : seedProducts;
  const activeHiddenCatalogs = hydrated ? (hiddenCatalogs ?? []) : [];

  const cartCount = hydrated
    ? cart.reduce((total, line) => {
        const product = activeProducts.find((item) => item.id === line.productId);
        if (!product || !isProductVisible(product, activeHiddenCatalogs)) return total;
        return total + line.quantity;
      }, 0)
    : 0;
  const wishlistCount = hydrated
    ? wishlist.filter((productId) => {
        const product = activeProducts.find((item) => item.id === productId);
        return Boolean(product && isProductVisible(product, activeHiddenCatalogs));
      }).length
    : 0;
  const activeUser = hydrated ? user : null;

  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, searchOpen]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = term.trim();
    router.push(clean ? `/catalog?search=${encodeURIComponent(clean)}` : "/catalog");
    setSearchOpen(false);
  }

  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="Sendhur Velan Traders home">
          <Image
            src="/images/logo.png"
            alt="Sendhur Velan Traders"
            width={480}
            height={346}
            priority
            className="brand-logo"
          />
        </Link>
        <Suspense fallback={<DesktopNavFallback />}>
          <DesktopNavLinks />
        </Suspense>
        <div className="nav-actions">
          <span className="currency" aria-label="Currency">
            ₹ INR
          </span>
          <button
            type="button"
            aria-label="Search"
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen((open) => !open)}
          >
            <Search size={19} />
          </button>
          <Link
            href={activeUser ? "/account" : "/login"}
            aria-label={activeUser ? "Your account" : "Sign in"}
            className="icon-count"
            title={activeUser ? `${activeUser.name} (Account)` : "Sign in"}
          >
            {activeUser ? (
              <span className="nav-user-pill">
                {activeUser.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2) || "U"}
              </span>
            ) : (
              <UserRound size={19} />
            )}
          </Link>
          <Link href="/catalog?wishlist=true" aria-label="Wishlist" className="icon-count">
            <Heart size={19} />
            {wishlistCount > 0 && <i>{wishlistCount}</i>}
          </Link>
          <Link href="/cart" aria-label="Shopping bag" className="icon-count">
            <ShoppingBag size={20} />
            {cartCount > 0 && <i>{cartCount}</i>}
          </Link>
          <button
            type="button"
            className="menu-button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={24} />
          </button>
        </div>
      </header>
      {searchOpen && (
        <form className="search-panel" onSubmit={submitSearch}>
          <Search size={18} />
          <input
            autoFocus
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search mattresses, pillows and collections"
            aria-label="Search products"
          />
          <Button type="submit" className="button-small">
            Search
          </Button>
          <button
            type="button"
            className="search-close"
            aria-label="Close search"
            onClick={() => setSearchOpen(false)}
          >
            <X size={16} />
          </button>
        </form>
      )}
      {menuOpen && (
        <div
          className="mobile-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={() => setMenuOpen(false)}
        >
          <div className="mobile-nav" onClick={(event) => event.stopPropagation()}>
            <div className="mobile-nav-head">
              <Image
                src="/images/logo.png"
                alt="Sendhur Velan Traders"
                width={480}
                height={346}
                className="brand-logo-mobile"
              />
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <X />
              </button>
            </div>
            {navItems.map((item) => (
              <Link key={item.label} href={item.href} onClick={() => setMenuOpen(false)}>
                {item.label}
              </Link>
            ))}
            <Link href={activeUser ? "/account" : "/login"} onClick={() => setMenuOpen(false)}>
              {activeUser ? `My Account (${activeUser.name})` : "Sign In / Register"}
            </Link>
            <Link href="/catalog?wishlist=true" onClick={() => setMenuOpen(false)}>
              Saved Wishlist {wishlistCount > 0 ? `(${wishlistCount})` : ""}
            </Link>
            <button
              type="button"
              className="mobile-concierge"
              onClick={() => {
                setMenuOpen(false);
                openConcierge("Mattress & Firmness Consultation");
              }}
            >
              Sleep Concierge &amp; Custom Quote
            </button>
            <Link href="/cart" onClick={() => setMenuOpen(false)} className="mobile-cart">
              Shopping Bag <span>{cartCount}</span>
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

const newsletterSchema = z.object({ email: z.string().email("Enter a valid email address.") });
type NewsletterForm = z.infer<typeof newsletterSchema>;

export function Newsletter() {
  const [statusMessage, setStatusMessage] = useState("");
  const addSubscriber = useAdminStore((state) => state.addSubscriber);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NewsletterForm>({ resolver: zodResolver(newsletterSchema) });

  function onSubmit(values: NewsletterForm) {
    const added = addSubscriber(values.email);
    setStatusMessage(
      added
        ? "Welcome to the atelier — your subscription is confirmed."
        : "This email is already subscribed to our atelier correspondence.",
    );
    reset();
  }

  return (
    <section className="newsletter shell" aria-labelledby="newsletter-heading">
      <span className="eyebrow">✉ Private correspondence</span>
      <h2 id="newsletter-heading">Join Our World of Better Sleep</h2>
      <p>
        Receive private previews of limited edition mattresses, sleep wellness notes, and seasonal
        curation guides.
      </p>
      <form onSubmit={handleSubmit(onSubmit)}>
        <input
          {...register("email", {
            onChange: () => {
              if (statusMessage) setStatusMessage("");
            },
          })}
          type="email"
          placeholder="Enter your private email address"
          aria-label="Email address"
        />
        <Button type="submit">{statusMessage ? "Subscribed" : "Subscribe"}</Button>
      </form>
      {errors.email && <small className="form-error">{errors.email.message}</small>}
      {statusMessage && <small className="success-text">{statusMessage}</small>}
    </section>
  );
}

export function Footer() {
  const hydrated = useHydrated();
  const [statusMessage, setStatusMessage] = useState("");
  const storeName = useAdminStore((state) => state.settings.storeName);
  const supportEmail = useAdminStore((state) => state.settings.supportEmail);
  const addSubscriber = useAdminStore((state) => state.addSubscriber);
  const openConcierge = useCommerceStore((state) => state.openConcierge);
  const footerForm = useForm<NewsletterForm>({ resolver: zodResolver(newsletterSchema) });

  const displayName = hydrated ? storeName : "Sendhur Velan Traders";
  const displayEmail = hydrated ? supportEmail : SITE_EMAIL;

  function onFooterSubscribe(values: NewsletterForm) {
    const added = addSubscriber(values.email);
    setStatusMessage(
      added ? "Subscription confirmed." : "Already subscribed to our private newsletter.",
    );
    footerForm.reset();
  }

  return (
    <footer className="footer" id="contact">
      <div className="footer-grid shell">
        <div>
          <Link href="/" className="footer-brand" aria-label={displayName}>
            <span className="brand-crest">
              <Image
                src="/images/logo.png"
                alt={displayName}
                width={480}
                height={346}
                className="brand-logo-footer"
              />
            </span>
          </Link>
          <p>
            {displayName.toUpperCase()} — Where Comfort Meets Luxury. Handcrafted mattresses
            combining natural comfort, ergonomic support, and royal sleep heritage.
          </p>
          <small>✺ Eco-certified organic latex &amp; master hand-tufting · {displayEmail}</small>
        </div>
        <div>
          <h3>Shop</h3>
          <Link href="/catalog?category=Natural%20Latex">Natural Latex</Link>
          <Link href="/catalog?category=Orthopedic">Orthopedic Support</Link>
          <Link href="/catalog?category=Memory%20Foam">Memory Foam</Link>
          <Link href="/catalog?category=Luxury%20Hybrid">Luxury Hybrid</Link>
          <Link href="/catalog?category=Pillows%20%26%20Accessories">
            Pillows &amp; Accessories
          </Link>
        </div>
        <div>
          <h3>Atelier &amp; Legal</h3>
          <Link href="/#about">Our Heritage</Link>
          <Link href="/compare">Compare Mattresses</Link>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/admin">Atelier Control Room</Link>
        </div>
        <div>
          <h3>Customer Care</h3>
          <button
            type="button"
            className="footer-link-button"
            onClick={() => openConcierge("Mattress & Firmness Consultation")}
          >
            Mattress Enquiry
          </button>
          <Link href="/orders/track">
            <PackageCheck size={12} style={{ display: "inline", marginRight: 4 }} />
            Track Order
          </Link>
          <Link href="/account">My Account</Link>
          <Link href="/shipping-returns">Shipping &amp; Delivery</Link>
          <a href={`tel:${SITE_PHONE_PRIMARY.replace(/\s+/g, "")}`}>☎ {SITE_PHONE_PRIMARY}</a>
          <a href={`tel:${SITE_PHONE_SECONDARY.replace(/\s+/g, "")}`}>☎ {SITE_PHONE_SECONDARY}</a>
          <a href={`mailto:${displayEmail}`}>{displayEmail}</a>
        </div>
        <div>
          <h3>Private Newsletter</h3>
          <p>
            Join Our World of Better Sleep. Receive exclusive previews and sleep wellness guides.
          </p>
          <form onSubmit={footerForm.handleSubmit(onFooterSubscribe)}>
            <input
              {...footerForm.register("email", {
                onChange: () => {
                  if (statusMessage) setStatusMessage("");
                },
              })}
              type="email"
              placeholder="Your royal email address"
              aria-label="Footer email address"
            />
            <button type="submit">{statusMessage ? "Subscribed" : "Subscribe"}</button>
          </form>
          {footerForm.formState.errors.email && (
            <small className="footer-form-error">{footerForm.formState.errors.email.message}</small>
          )}
          {statusMessage && <small className="footer-form-success">{statusMessage}</small>}
        </div>
      </div>
      <div className="footer-bottom shell">
        <span>© 2026 {displayName}. All Rights Reserved. Luxury Sleep Systems.</span>
        <span>
          <Link href="/privacy-policy">Privacy</Link> · <Link href="/terms">Terms</Link> ·{" "}
          <Link href="/shipping-returns">Shipping &amp; Delivery</Link>
        </span>
      </div>
    </footer>
  );
}

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AnnouncementBar />
      <Navbar />
      {children}
      <Footer />
      <CompareBar />
      <ConciergeModal />
      <WhatsAppBot />
      <Toast />
    </>
  );
}

function CompareBar() {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const compareIds = useCommerceStore((state) => state.compareIds);
  const clearCompare = useCommerceStore((state) => state.clearCompare);
  const storeProducts = useProductStore((state) => state.products);
  const hiddenCatalogs = useAdminStore((state) => state.settings.hiddenCatalogs ?? []);

  const visibleProducts = (hydrated ? storeProducts : seedProducts).filter((p) =>
    isProductVisible(p, hydrated ? hiddenCatalogs : []),
  );
  const visibleCompareIds = hydrated
    ? compareIds.filter((id) => visibleProducts.some((p) => p.id === id))
    : [];

  if (!hydrated || visibleCompareIds.length === 0 || pathname === "/compare") return null;

  return (
    <div className="compare-bar" role="region" aria-label="Mattress comparison tray">
      <span>
        <Scale size={16} /> <b>{visibleCompareIds.length}</b> sleep system
        {visibleCompareIds.length > 1 ? "s" : ""} selected to compare
      </span>
      <div>
        <button type="button" onClick={clearCompare}>
          Clear
        </button>
        <Link href="/compare">Compare now →</Link>
      </div>
    </div>
  );
}

function Toast() {
  const toast = useCommerceStore((state) => state.toast);
  const dismiss = useCommerceStore((state) => state.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(dismiss, 3600);
    return () => window.clearTimeout(timer);
  }, [toast, dismiss]);

  if (!toast) return null;
  return (
    <button
      type="button"
      className="toast"
      role="status"
      aria-live="polite"
      onClick={dismiss}
      title="Dismiss notification"
    >
      ✓ {toast.message}
    </button>
  );
}
