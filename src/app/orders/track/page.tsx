"use client";

import { CheckCircle2, Download, PackageSearch, RotateCcw, Search, Truck, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import { formatPrice } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { fetchFirestoreOrderById } from "@/lib/firebase/firestore";
import { downloadOrderInvoice } from "@/lib/invoice";
import {
  type AdminOrder,
  type OrderStatus,
  type ReturnRequest,
  useAdminStore,
} from "@/store/admin-store";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const trackingSteps: OrderStatus[] = [
  "New",
  "Confirmed",
  "In production",
  "Out for delivery",
  "Delivered",
];

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<main className="catalog-loading shell" aria-busy="true" />}>
      <TrackOrderShell />
    </Suspense>
  );
}

function TrackOrderShell() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("orderId") || "";
  return <TrackOrderContent key={initialQuery} initialQuery={initialQuery} />;
}

function TrackOrderContent({ initialQuery }: { initialQuery: string }) {
  const hydrated = useHydrated();
  const [query, setQuery] = useState(initialQuery);
  const [selectedOrderId, setSelectedOrderId] = useState(
    initialQuery || (isFirebaseConfigured ? "" : "SVT-2026-8492"),
  );
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnType, setReturnType] = useState<ReturnRequest["type"]>("Size Exchange");
  const [returnEmail, setReturnEmail] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

  const orders = useAdminStore((state) => state.orders);
  const returns = useAdminStore((state) => state.returns);
  const settings = useAdminStore((state) => state.settings);
  const user = useAuthStore((state) => state.user);
  const cancelOrder = useAdminStore((state) => state.cancelOrder);
  const requestReturn = useAdminStore((state) => state.requestReturn);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const openConcierge = useCommerceStore((state) => state.openConcierge);
  const setToast = useCommerceStore((state) => state.setToast);

  const activeOrders = useMemo(() => (hydrated ? orders : []), [hydrated, orders]);
  const activeReturns = useMemo(() => (hydrated ? returns : []), [hydrated, returns]);
  const [remoteLookup, setRemoteLookup] = useState<{
    orderId: string;
    order: AdminOrder | null;
  } | null>(null);
  const trimmedOrderId = selectedOrderId.trim();
  const normalizedOrderId = trimmedOrderId.toLowerCase();

  const localMatch = useMemo(
    () => activeOrders.find((order) => order.id.toLowerCase() === normalizedOrderId) ?? null,
    [activeOrders, normalizedOrderId],
  );

  useEffect(() => {
    if (!hydrated || !isFirebaseConfigured || localMatch || !trimmedOrderId) return;
    let cancelled = false;
    void fetchFirestoreOrderById(trimmedOrderId)
      .then((fetched) => {
        if (!cancelled) {
          setRemoteLookup({ orderId: normalizedOrderId, order: fetched });
        }
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) {
          setRemoteLookup({ orderId: normalizedOrderId, order: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, localMatch, normalizedOrderId, trimmedOrderId]);

  const remoteResolved = remoteLookup?.orderId === normalizedOrderId;
  const remoteOrder = remoteResolved ? remoteLookup.order : null;
  const isFetchingRemote =
    hydrated && isFirebaseConfigured && !localMatch && Boolean(trimmedOrderId) && !remoteResolved;

  const matchedOrder =
    localMatch ??
    (remoteOrder && remoteOrder.id.toLowerCase() === normalizedOrderId ? remoteOrder : null);

  const existingReturn = useMemo(
    () =>
      matchedOrder
        ? (activeReturns.find((r) => r.orderId.toLowerCase() === matchedOrder.id.toLowerCase()) ??
          null)
        : null,
    [activeReturns, matchedOrder],
  );

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim()) {
      setSelectedOrderId(query.trim());
    }
  }

  const canCancelOnline =
    !isFirebaseConfigured ||
    Boolean(
      hydrated &&
      user &&
      matchedOrder &&
      (user.role === "admin" ||
        (matchedOrder.email && user.email.toLowerCase() === matchedOrder.email.toLowerCase())),
    );

  async function handleDownloadInvoice(order: AdminOrder) {
    try {
      await downloadOrderInvoice(order, settings.storeName, settings.supportEmail);
    } catch (error) {
      console.error(error);
      setToast("Unable to generate invoice PDF. Please try again.");
    }
  }

  async function handleCancel() {
    if (!matchedOrder || isCancelling) return;
    if (!canCancelOnline) {
      setToast(
        "Sign in with the order email address to cancel online, or message Sleep Concierge.",
      );
      return;
    }
    setIsCancelling(true);
    try {
      const cancelled = await cancelOrder(matchedOrder.id, matchedOrder);
      if (!cancelled) {
        setToast("Could not cancel this order online. Please sign in or contact Sleep Concierge.");
        return;
      }
      setRemoteLookup((prev) =>
        prev && prev.order && prev.order.id === matchedOrder.id
          ? { ...prev, order: { ...prev.order, status: "Cancelled" } }
          : prev,
      );
      if (!isFirebaseConfigured && matchedOrder.lineItems?.length) {
        adjustStock(
          matchedOrder.lineItems
            .filter((l) => l.productId !== "complimentary-protector" && l.unitPrice > 0)
            .map((l) => ({ productId: l.productId, quantity: l.quantity })),
          1,
          { syncRemote: false },
        );
      }
      setToast(`Order ${matchedOrder.id} cancelled and stock restored.`);
    } finally {
      setIsCancelling(false);
    }
  }

  async function handleReturnSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmittingReturn) return;
    const resolvedEmail = (matchedOrder?.email || returnEmail || user?.email || "")
      .trim()
      .toLowerCase();
    if (!matchedOrder) return;
    if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
      setToast("Enter a valid email address so we can send return updates.");
      return;
    }
    if (returnReason.trim().length < 8) {
      setToast("Enter at least 8 characters explaining your return or exchange request.");
      return;
    }
    if (returnReason.trim().length > 1500) {
      setToast("Please keep your return reason under 1500 characters.");
      return;
    }
    setIsSubmittingReturn(true);
    try {
      const created = await requestReturn({
        orderId: matchedOrder.id,
        customer: matchedOrder.customer,
        email: resolvedEmail,
        type: returnType,
        reason: returnReason.trim(),
      });
      if (!created) {
        setToast(
          "Could not submit return request. Verify the email matches the order and that the order is delivered.",
        );
        return;
      }
      setReturnModalOpen(false);
      setReturnEmail("");
      setReturnReason("");
      setToast("Return / exchange request submitted. Our support team will review it shortly.");
    } finally {
      setIsSubmittingReturn(false);
    }
  }

  const stepIndex = matchedOrder ? trackingSteps.indexOf(matchedOrder.status) : -1;

  return (
    <SiteChrome>
      <main className="track-page shell">
        <section className="track-hero">
          <span className="eyebrow">White-glove logistics</span>
          <h1>Track Your Sleep System Order</h1>
          <p>
            Enter your Order ID (e.g. <b>SVT-2026-8492</b> or any order you just placed) to view
            live crafting and delivery progress.
          </p>
          <form className="track-search" onSubmit={handleSearch}>
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Enter Order ID (e.g. SVT-2026-8492)"
              aria-label="Order ID"
            />
            <Button type="submit">Track order</Button>
          </form>

          {activeOrders.length > 0 && (
            <div className="track-quick-picks">
              <span>Recent orders:</span>
              {activeOrders.slice(0, 5).map((order) => (
                <button
                  type="button"
                  key={order.id}
                  className={
                    order.id.toLowerCase() === selectedOrderId.trim().toLowerCase() ? "active" : ""
                  }
                  onClick={() => {
                    setQuery(order.id);
                    setSelectedOrderId(order.id);
                  }}
                >
                  {order.id} · {order.status}
                </button>
              ))}
            </div>
          )}
        </section>

        {!hydrated ? (
          <section className="track-card">Loading order records...</section>
        ) : !selectedOrderId.trim() ? (
          <section className="track-empty">
            <PackageSearch size={34} />
            <h2>Enter your Order ID above</h2>
            <p>
              Provide your Order ID (for example, <b>SVT-2026-XXXXXX</b>) to view live crafting and
              white-glove delivery status.
            </p>
            <Link href="/catalog" className="button button-wine">
              Browse mattresses
            </Link>
          </section>
        ) : isFetchingRemote ? (
          <section className="track-card">Loading order details...</section>
        ) : matchedOrder ? (
          <section className="track-card">
            <div className="track-card-head">
              <div>
                <span>Order #{matchedOrder.id}</span>
                <h2>{matchedOrder.customer}</h2>
                <p>
                  {matchedOrder.addressSummary || matchedOrder.location} · Placed{" "}
                  {matchedOrder.createdAt}
                </p>
              </div>
              <div className="track-card-actions">
                <span
                  className={`status status-${matchedOrder.status
                    .toLowerCase()
                    .replaceAll(" ", "-")}`}
                >
                  {matchedOrder.status}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  className="button-small"
                  onClick={() => void handleDownloadInvoice(matchedOrder)}
                >
                  <Download size={14} /> Invoice
                </Button>
              </div>
            </div>

            {matchedOrder.status === "Cancelled" ? (
              <div className="track-cancelled">
                This order has been cancelled. Contact Sleep Concierge if you need assistance
                re-booking.
              </div>
            ) : (
              <div className="track-timeline">
                {trackingSteps.map((step, index) => {
                  const completed = index <= stepIndex;
                  return (
                    <div key={step} className={completed ? "done" : ""}>
                      <i>{completed ? <CheckCircle2 size={16} /> : index + 1}</i>
                      <b>{step}</b>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="track-details-grid">
              <div>
                <h3>Fulfillment &amp; Payment</h3>
                <ul>
                  <li>
                    <span>Delivery mode</span>
                    <b>{matchedOrder.fulfillmentMethod || "White-Glove Scheduled Delivery"}</b>
                  </li>
                  {matchedOrder.deliverySlot && (
                    <li>
                      <span>Scheduled slot</span>
                      <b>{matchedOrder.deliverySlot}</b>
                    </li>
                  )}
                  <li>
                    <span>Payment mode</span>
                    <b>{matchedOrder.paymentMethod || "Online Settlement"}</b>
                  </li>
                  {matchedOrder.couponCode && (
                    <li>
                      <span>Privilege code</span>
                      <b>
                        {matchedOrder.couponCode}
                        {matchedOrder.discountAmount
                          ? ` (-${formatPrice(matchedOrder.discountAmount)})`
                          : ""}
                      </b>
                    </li>
                  )}
                  {matchedOrder.paymentDiscount ? (
                    <li>
                      <span>Instant UPI rebate</span>
                      <b>-{formatPrice(matchedOrder.paymentDiscount)}</b>
                    </li>
                  ) : null}
                  {matchedOrder.deliveryFee ? (
                    <li>
                      <span>Delivery</span>
                      <b>{formatPrice(matchedOrder.deliveryFee)}</b>
                    </li>
                  ) : null}
                  <li>
                    <span>Order total</span>
                    <b>{formatPrice(matchedOrder.total)}</b>
                  </li>
                </ul>
              </div>
              <div>
                <h3>Items Ordered ({matchedOrder.items})</h3>
                {matchedOrder.lineItems?.length ? (
                  <ul>
                    {matchedOrder.lineItems.map((item, idx) => (
                      <li key={`${item.productId}-${idx}`}>
                        <span>
                          {item.quantity} × {item.name} (
                          {[item.color, item.size, item.thickness].filter(Boolean).join(" · ")})
                        </span>
                        <b>
                          {item.unitPrice === 0
                            ? "Free gift"
                            : formatPrice(item.unitPrice * item.quantity)}
                        </b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="track-note">
                    {matchedOrder.items} curated sleep item{matchedOrder.items > 1 ? "s" : ""} ·
                    Total {formatPrice(matchedOrder.total)}
                  </p>
                )}
              </div>
            </div>

            {existingReturn && (
              <div className="track-return-status">
                <span>
                  <RotateCcw size={14} /> {existingReturn.type} ({existingReturn.id}):{" "}
                  <b>{existingReturn.status}</b>
                </span>
                <small>{existingReturn.reason}</small>
              </div>
            )}

            <div className="track-footer">
              <p>
                <Truck size={15} /> {settings.orderNotice}
              </p>
              <div className="track-footer-actions">
                {(matchedOrder.status === "New" || matchedOrder.status === "Confirmed") &&
                  (canCancelOnline ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="danger-text"
                      disabled={isCancelling}
                      onClick={() => void handleCancel()}
                    >
                      <X size={15} /> {isCancelling ? "Cancelling..." : "Cancel order"}
                    </Button>
                  ) : (
                    <Link
                      href={`/login?next=${encodeURIComponent(`/orders/track?orderId=${matchedOrder.id}`)}`}
                      className="button button-ghost danger-text"
                    >
                      Sign in to cancel
                    </Link>
                  ))}
                {matchedOrder.status === "Delivered" && !existingReturn && (
                  <Button
                    type="button"
                    variant="gold"
                    onClick={() => {
                      if (!returnEmail && user?.email) {
                        setReturnEmail(user.email);
                      }
                      setReturnModalOpen(true);
                    }}
                  >
                    <RotateCcw size={15} /> Request return / exchange
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="track-concierge-btn"
                  onClick={() => openConcierge(`Tracking update for Order ${matchedOrder.id}`)}
                >
                  Ask Sleep Concierge
                </Button>
              </div>
            </div>
          </section>
        ) : (
          <section className="track-empty">
            <PackageSearch size={34} />
            <h2>No order found for “{selectedOrderId}”</h2>
            <p>
              Check the Order ID from your confirmation receipt, or place a new order in the
              storefront to track it live.
            </p>
            <Link href="/catalog" className="button button-wine">
              Browse mattresses
            </Link>
          </section>
        )}

        {returnModalOpen && matchedOrder && (
          <div
            className="admin-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Request return or exchange"
            onClick={() => setReturnModalOpen(false)}
          >
            <form
              className="admin-modal"
              onClick={(event) => event.stopPropagation()}
              onSubmit={handleReturnSubmit}
            >
              <header>
                <div>
                  <span>Order #{matchedOrder.id}</span>
                  <h2>Request Return or Size Exchange</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setReturnModalOpen(false)}
                  aria-label="Close modal"
                >
                  <X />
                </button>
              </header>
              <div className="admin-form-grid">
                {!matchedOrder.email && (
                  <label className="full">
                    Order email address (for verification &amp; updates)
                    <input
                      type="email"
                      value={returnEmail}
                      onChange={(event) => setReturnEmail(event.target.value)}
                      placeholder={user?.email || "you@example.com"}
                      required
                    />
                  </label>
                )}
                <label className="full">
                  Request type
                  <select
                    value={returnType}
                    onChange={(event) => setReturnType(event.target.value as ReturnRequest["type"])}
                  >
                    <option value="Size Exchange">Size Exchange</option>
                    <option value="Return Request">Return Request</option>
                  </select>
                </label>
                <label className="full">
                  Reason &amp; condition details
                  <textarea
                    value={returnReason}
                    onChange={(event) => setReturnReason(event.target.value)}
                    placeholder="Explain comfort or fit reason..."
                  />
                </label>
              </div>
              <footer>
                <Button type="button" variant="ghost" onClick={() => setReturnModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmittingReturn}>
                  {isSubmittingReturn ? "Submitting..." : "Submit request"}
                </Button>
              </footer>
            </form>
          </div>
        )}
      </main>
    </SiteChrome>
  );
}
