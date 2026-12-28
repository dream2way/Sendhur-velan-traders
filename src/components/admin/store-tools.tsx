"use client";

import { Check, Database, ImagePlus, Plus, Save, Tag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AdminEmpty } from "@/components/admin/admin-shell";
import { ReportExportBar } from "@/components/admin/report-export-bar";
import { Button } from "@/components/ui";
import { useHydrated } from "@/hooks/use-hydrated";
import {
  firebaseConfig,
  getFirebaseEnvChecklist,
  isFirebaseConfigured,
} from "@/lib/firebase/config";
import { seedFirestoreIfNeeded } from "@/lib/firebase/firestore";
import { buildCouponsSection, buildReviewsSection } from "@/lib/report-export";
import { type StoreSettings, useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

export function MarketingManager() {
  const hydrated = useHydrated();
  const storeCoupons = useAdminStore((state) => state.coupons);
  const toggleCoupon = useAdminStore((state) => state.toggleCoupon);
  const addCoupon = useAdminStore((state) => state.addCoupon);
  const deleteCoupon = useAdminStore((state) => state.deleteCoupon);
  const setToast = useCommerceStore((state) => state.setToast);

  const coupons = hydrated ? storeCoupons : [];
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState(10);
  const [limit, setLimit] = useState(100);
  const [formError, setFormError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  async function createCoupon() {
    if (isCreating) return;
    const clean = code.trim().toUpperCase();
    const intDiscount = Math.round(discount);
    const intLimit = Math.round(limit);
    if (
      !/^[A-Z0-9_-]{3,20}$/.test(clean) ||
      !Number.isInteger(discount) ||
      !Number.isInteger(limit) ||
      intDiscount < 1 ||
      intDiscount > 100 ||
      intLimit < 1 ||
      intLimit > 10000
    ) {
      const msg =
        "Enter an alphanumeric coupon code (3–20 chars), whole discount (1–100%), and usage cap (1–10,000).";
      setFormError(msg);
      setToast(msg);
      return;
    }
    if (coupons.some((c) => c.code.toUpperCase() === clean)) {
      const msg = `Coupon ${clean} already exists.`;
      setFormError(msg);
      setToast(msg);
      return;
    }
    setFormError("");
    setIsCreating(true);
    try {
      const created = await addCoupon({
        code: clean,
        discount: intDiscount,
        active: true,
        limit: intLimit,
      });
      if (!created) {
        setFormError("Could not save coupon to Firebase. Check your admin sign-in and try again.");
        return;
      }
      setCode("");
      setDiscount(10);
      setLimit(100);
      setToast(`Coupon ${clean} is now live at checkout.`);
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="admin-content">
      <section className="admin-grid-two">
        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Promotion maker</span>
              <h2>Create an offer</h2>
            </div>
            <Tag size={20} />
          </div>
          <form
            className="admin-inline-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void createCoupon();
            }}
          >
            <label>
              Coupon code
              <input
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  if (formError) setFormError("");
                }}
                placeholder="e.g. REST10"
              />
            </label>
            <label>
              Discount (%)
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={discount || ""}
                onChange={(event) => {
                  const val = Number(event.target.value);
                  setDiscount(Number.isFinite(val) ? val : 0);
                  if (formError) setFormError("");
                }}
              />
            </label>
            <label>
              Usage cap
              <input
                type="number"
                min="1"
                max="10000"
                step="1"
                value={limit || ""}
                onChange={(event) => {
                  const val = Number(event.target.value);
                  setLimit(Number.isFinite(val) ? val : 0);
                  if (formError) setFormError("");
                }}
              />
            </label>
            {formError && <small className="form-error">{formError}</small>}
            <Button type="submit" disabled={isCreating}>
              <Plus size={16} />
              {isCreating ? "Creating..." : "Create coupon"}
            </Button>
          </form>
          <p className="admin-note">
            Active coupons validate live during checkout in `/cart` and automatically increment uses
            when an order is placed.
          </p>
        </article>
        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Offer guidelines</span>
              <h2>Premium positioning</h2>
            </div>
          </div>
          <ul className="admin-checklist">
            <li>
              <span>Royal perk</span>
              <b>Keep offers selective</b>
            </li>
            <li>
              <span>Live validation</span>
              <b>Active status & caps enforced in Cart</b>
            </li>
            <li>
              <span>Redemption tracking</span>
              <b>Auto-increments on order seal</b>
            </li>
          </ul>
        </article>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-title">
          <div>
            <span>Active & archived</span>
            <h2>Coupon library</h2>
          </div>
          <ReportExportBar
            compact
            buildReport={() => ({
              title: "Coupons & Promotions Report",
              filenameBase: "svt-coupons-report",
              sections: [buildCouponsSection(coupons)],
            })}
          />
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Discount</th>
                <th>Usage</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => (
                <tr key={coupon.id}>
                  <td>
                    <b>{coupon.code}</b>
                  </td>
                  <td>{coupon.discount}% off</td>
                  <td>
                    {coupon.uses} / {coupon.limit}
                  </td>
                  <td>
                    <span
                      className={
                        coupon.active ? "status status-delivered" : "status status-cancelled"
                      }
                    >
                      {coupon.active ? "Active" : "Paused"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="admin-inline-button"
                      onClick={() => {
                        toggleCoupon(coupon.id);
                        setToast(
                          coupon.active ? `${coupon.code} paused.` : `${coupon.code} activated.`,
                        );
                      }}
                    >
                      {coupon.active ? "Pause" : "Activate"}
                    </button>
                    <button
                      type="button"
                      className="admin-inline-button danger"
                      aria-label={`Delete ${coupon.code}`}
                      onClick={() => {
                        deleteCoupon(coupon.id);
                        setToast(`Coupon ${coupon.code} removed.`);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function ReviewManager() {
  const hydrated = useHydrated();
  const storeReviews = useAdminStore((state) => state.reviews);
  const toggleReview = useAdminStore((state) => state.toggleReview);
  const deleteReview = useAdminStore((state) => state.deleteReview);
  const setToast = useCommerceStore((state) => state.setToast);
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");

  const reviews = hydrated ? storeReviews : [];
  const visibleReviews = reviews.filter((review) =>
    filter === "all" ? true : filter === "approved" ? review.approved : !review.approved,
  );

  return (
    <div className="admin-content">
      <section className="admin-toolbar">
        <div>
          <span className="admin-kicker">Voice of the customer</span>
          <p>
            Approve customer reviews to publish them immediately on Product Detail Pages and the
            Homepage.
          </p>
        </div>
        <div className="admin-filter-pills" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={filter === "all" ? "active" : ""}
            onClick={() => setFilter("all")}
          >
            All ({reviews.length})
          </button>
          <button
            type="button"
            className={filter === "pending" ? "active" : ""}
            onClick={() => setFilter("pending")}
          >
            Pending ({reviews.filter((r) => !r.approved).length})
          </button>
          <button
            type="button"
            className={filter === "approved" ? "active" : ""}
            onClick={() => setFilter("approved")}
          >
            Approved ({reviews.filter((r) => r.approved).length})
          </button>
        </div>
        <ReportExportBar
          compact
          buildReport={() => ({
            title: "Customer Reviews Report",
            filenameBase: "svt-reviews-report",
            sections: [buildReviewsSection(visibleReviews)],
          })}
        />
      </section>

      {visibleReviews.length ? (
        <section className="admin-review-grid">
          {visibleReviews.map((review) => {
            const stars = Math.max(1, Math.min(5, Math.round(review.rating ?? 5)));
            return (
              <article className="admin-review-card" key={review.id}>
                <div className="review-stars">
                  {"★".repeat(stars)}
                  {"☆".repeat(5 - stars)}
                </div>
                <h2>{review.title}</h2>
                <p className="review-product-tag">
                  {review.product} · {review.createdAt}
                </p>
                {review.comment && <p className="review-comment-body">{review.comment}</p>}
                <footer>
                  <span>{review.customer}</span>
                  <div className="review-card-actions">
                    <Button
                      type="button"
                      className="button-small"
                      variant={review.approved ? "ghost" : "wine"}
                      onClick={() => {
                        toggleReview(review.id);
                        setToast(
                          review.approved
                            ? "Review hidden from storefront."
                            : "Review approved and published to storefront.",
                        );
                      }}
                    >
                      {review.approved ? (
                        "Hide"
                      ) : (
                        <>
                          <Check size={13} />
                          Approve
                        </>
                      )}
                    </Button>
                    <button
                      type="button"
                      className="admin-inline-button danger"
                      aria-label={`Delete review by ${review.customer}`}
                      onClick={() => {
                        deleteReview(review.id);
                        setToast("Review deleted.");
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </footer>
              </article>
            );
          })}
        </section>
      ) : (
        <AdminEmpty
          title="No reviews in this queue"
          copy="Customer reviews submitted from product pages appear here for approval."
        />
      )}
    </div>
  );
}

export function SettingsManager() {
  const hydrated = useHydrated();
  const savedSettings = useAdminStore((state) => state.settings);
  const saveSettings = useAdminStore((state) => state.saveSettings);
  const setToast = useCommerceStore((state) => state.setToast);

  return (
    <SettingsForm
      key={hydrated ? "hydrated" : "ssr"}
      savedSettings={savedSettings}
      onToggleDeliverySetup={(enabled) => {
        const next = { ...savedSettings, deliverySetupEnabled: enabled };
        saveSettings(next);
        setToast(
          enabled
            ? "Delivery option enabled on checkout."
            : "Delivery option hidden from checkout.",
        );
      }}
      onToggleHomeBanner={(enabled) => {
        const next = { ...savedSettings, homeBannerEnabled: enabled };
        saveSettings(next);
        setToast(
          enabled
            ? "Homepage banner enabled below logo."
            : "Homepage banner hidden from home page.",
        );
      }}
      onSave={(next) => {
        saveSettings(next);
        setToast("Store settings saved and applied to storefront.");
      }}
    />
  );
}

function SettingsForm({
  savedSettings,
  onToggleDeliverySetup,
  onToggleHomeBanner,
  onSave,
}: {
  savedSettings: StoreSettings;
  onToggleDeliverySetup: (enabled: boolean) => void;
  onToggleHomeBanner: (enabled: boolean) => void;
  onSave: (settings: StoreSettings) => void;
}) {
  const setToast = useCommerceStore((state) => state.setToast);
  const [draft, setDraft] = useState<Partial<StoreSettings>>({});
  const settings: StoreSettings = { ...savedSettings, ...draft };

  function update<K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function handleSaveClick() {
    const storeName = settings.storeName.trim();
    const supportEmail = settings.supportEmail.trim();
    if (storeName.length < 2) {
      setToast("Store name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
      setToast("Enter a valid support email address.");
      return;
    }
    onSave({
      ...savedSettings,
      ...draft,
      storeName,
      supportEmail,
      orderNotice: settings.orderNotice.trim(),
      hiddenCatalogs: savedSettings.hiddenCatalogs,
      customCatalogs: savedSettings.customCatalogs,
      removedCatalogs: savedSettings.removedCatalogs,
      homeBannerEnabled: savedSettings.homeBannerEnabled,
      homeBanners: savedSettings.homeBanners,
    });
    setDraft({});
  }

  return (
    <div className="admin-content">
      <section className="admin-settings">
        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Storefront configuration</span>
              <h2>Store settings</h2>
            </div>
            <Save size={20} />
          </div>
          <div className="admin-form-grid">
            <label>
              Store name
              <input
                value={settings.storeName}
                onChange={(event) => update("storeName", event.target.value)}
              />
            </label>
            <label>
              Support email
              <input
                type="email"
                value={settings.supportEmail}
                onChange={(event) => update("supportEmail", event.target.value)}
              />
            </label>
            <label>
              Free delivery threshold (INR)
              <input
                type="number"
                min="0"
                value={settings.freeDeliveryThreshold}
                onChange={(event) => {
                  const val = Number(event.target.value);
                  update("freeDeliveryThreshold", Number.isFinite(val) ? Math.max(0, val) : 0);
                }}
              />
            </label>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={settings.ordersEnabled}
                onChange={(event) => update("ordersEnabled", event.target.checked)}
              />
              <span>Accept new checkout orders</span>
            </label>
            <div className="settings-toggle-row full">
              <div>
                <strong>Delivery option</strong>
                <small>When OFF, the Delivery option and its fee are not listed at checkout.</small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.deliverySetupEnabled}
                aria-label="Toggle Delivery option"
                className={`settings-toggle-btn ${settings.deliverySetupEnabled ? "is-on" : "is-off"}`}
                onClick={() => onToggleDeliverySetup(!settings.deliverySetupEnabled)}
              >
                <span className="toggle-track" aria-hidden="true">
                  <span className="toggle-thumb" />
                </span>
                <span>{settings.deliverySetupEnabled ? "ON" : "OFF"}</span>
              </button>
            </div>
            <div className="settings-toggle-row full">
              <div>
                <strong>Homepage festival / admin banner</strong>
                <small>
                  Show uploaded festival or promotional images below the homepage logo.{" "}
                  <Link href="/admin/banner" style={{ color: "var(--wine)", fontWeight: 700 }}>
                    <ImagePlus size={12} style={{ verticalAlign: "-2px" }} /> Manage images (
                    {(savedSettings.homeBanners ?? []).filter((b) => b.enabled).length} enabled)
                  </Link>
                </small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(settings.homeBannerEnabled)}
                aria-label="Toggle homepage banner"
                className={`settings-toggle-btn ${settings.homeBannerEnabled ? "is-on" : "is-off"}`}
                onClick={() => onToggleHomeBanner(!settings.homeBannerEnabled)}
              >
                <span className="toggle-track" aria-hidden="true">
                  <span className="toggle-thumb" />
                </span>
                <span>{settings.homeBannerEnabled ? "ON" : "OFF"}</span>
              </button>
            </div>
            <label className="full">
              Checkout & order tracking notice
              <textarea
                value={settings.orderNotice}
                onChange={(event) => update("orderNotice", event.target.value)}
              />
            </label>
          </div>
          <Button type="button" onClick={handleSaveClick}>
            <Save size={16} />
            Save settings
          </Button>
        </article>
        <aside className="admin-side-note">
          <span>{isFirebaseConfigured ? "Firebase Connected" : "Local Fallback Mode"}</span>
          <h2>
            {isFirebaseConfigured
              ? `Project: ${firebaseConfig.projectId}`
              : "Connect your Firebase keys."}
          </h2>
          <p>
            {isFirebaseConfigured
              ? process.env.NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED === "false"
                ? "Auth and Firestore collections are wired and syncing live (product image uploads use compressed local fallback until Storage billing is enabled)."
                : "Auth, Firestore collections, and Storage uploads are wired and syncing live."
              : "Copy .env.example to .env.local and fill your Firebase Web App credentials to enable cloud Auth, Firestore, and Storage."}
          </p>
          <FirebaseStatusPanel />
        </aside>
      </section>
    </div>
  );
}

function FirebaseStatusPanel() {
  const products = useProductStore((state) => state.products);
  const orders = useAdminStore((state) => state.orders);
  const customers = useAdminStore((state) => state.customers);
  const coupons = useAdminStore((state) => state.coupons);
  const reviews = useAdminStore((state) => state.reviews);
  const enquiries = useAdminStore((state) => state.enquiries);
  const returns = useAdminStore((state) => state.returns);
  const subscribers = useAdminStore((state) => state.subscribers);
  const settings = useAdminStore((state) => state.settings);
  const setToast = useCommerceStore((state) => state.setToast);
  const [seeding, setSeeding] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const checklist = getFirebaseEnvChecklist();

  async function handleSyncFirestore() {
    if (!isFirebaseConfigured) {
      setToast("Add NEXT_PUBLIC_FIREBASE_* keys to .env.local first.");
      return;
    }
    setSeeding(true);
    setSyncMessage(null);
    try {
      const res = await seedFirestoreIfNeeded({
        products,
        orders,
        customers,
        coupons,
        reviews,
        enquiries,
        returns,
        subscribers,
        settings,
        force: true,
      });
      const text = `Synced ${res.count} products, ${coupons.length} coupons, ${reviews.length} reviews, and store settings to Firestore.`;
      setSyncMessage({ ok: true, text });
      setToast(text);
    } catch (error) {
      const msg = (error as { message?: string })?.message || "Firestore sync failed.";
      setSyncMessage({ ok: false, text: msg });
      setToast(msg);
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="firebase-status-panel">
      <ul>
        {checklist.map((item) => (
          <li key={item.key}>
            <span>{item.label}</span>
            <b className={item.configured ? "ok" : "missing"}>
              {item.configured ? "Configured" : "Missing"}
            </b>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="gold"
        className="full-width"
        disabled={!isFirebaseConfigured || seeding}
        onClick={handleSyncFirestore}
      >
        <Database size={14} />{" "}
        {seeding ? "Syncing to Firestore..." : "Sync Store Data to Firestore"}
      </Button>
      {syncMessage && (
        <p
          role="status"
          style={{
            marginTop: 10,
            fontSize: 12,
            color: syncMessage.ok ? "#ccf2dc" : "#fbd8de",
          }}
        >
          {syncMessage.text}
        </p>
      )}
    </div>
  );
}
