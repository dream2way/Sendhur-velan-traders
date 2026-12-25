"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Check,
  Download,
  Heart,
  LogOut,
  MapPin,
  PackageSearch,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import { formatPrice } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { downloadOrderInvoice } from "@/lib/invoice";
import { checkPincodeServiceability } from "@/lib/pricing";
import { type AdminOrder, type ReturnRequest, useAdminStore } from "@/store/admin-store";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const addressSchema = z.object({
  label: z.string().min(2, "Enter a label (e.g. Home)"),
  fullName: z.string().min(2, "Enter recipient name"),
  mobile: z.string().regex(/^[0-9+ -]{8,16}$/, "Enter valid mobile"),
  pin: z
    .string()
    .regex(/^\d{6}$/, "6-digit PIN required")
    .refine((val) => checkPincodeServiceability(val).valid, "Enter a valid Indian PIN code"),
  house: z.string().min(2, "Enter house/flat"),
  street: z.string().min(2, "Enter street"),
  landmark: z.string().optional(),
  city: z.string().min(2, "Enter city"),
  state: z.string().min(2, "Enter state"),
});

type AddressInput = z.infer<typeof addressSchema>;

export default function AccountPage() {
  const hydrated = useHydrated();
  const user = useAuthStore((state) => state.user);
  const authReady = useAuthStore((state) => state.authReady);
  const logout = useAuthStore((state) => state.logout);
  const resendVerification = useAuthStore((state) => state.resendVerification);
  const refreshSession = useAuthStore((state) => state.refreshSession);
  const addAddress = useAuthStore((state) => state.addAddress);
  const removeAddress = useAuthStore((state) => state.removeAddress);
  const setDefaultAddress = useAuthStore((state) => state.setDefaultAddress);

  const storeOrders = useAdminStore((state) => state.orders);
  const storeReturns = useAdminStore((state) => state.returns);
  const settings = useAdminStore((state) => state.settings);
  const cancelOrder = useAdminStore((state) => state.cancelOrder);
  const requestReturn = useAdminStore((state) => state.requestReturn);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const setToast = useCommerceStore((state) => state.setToast);
  const wishlist = useCommerceStore((state) => state.wishlist);

  const [showAddressForm, setShowAddressForm] = useState(false);
  const [returnOrder, setReturnOrder] = useState<AdminOrder | null>(null);
  const [returnType, setReturnType] = useState<ReturnRequest["type"]>("Size Exchange");
  const [returnReason, setReturnReason] = useState("");
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [isResendingVerify, setIsResendingVerify] = useState(false);
  const [isRefreshingVerify, setIsRefreshingVerify] = useState(false);

  const activeUser = hydrated ? user : null;
  const orders = useMemo(() => (hydrated ? storeOrders : []), [hydrated, storeOrders]);
  const returns = useMemo(() => (hydrated ? storeReturns : []), [hydrated, storeReturns]);

  const myOrders = useMemo(() => {
    if (!activeUser) return [];
    return orders.filter((order) => order.email?.toLowerCase() === activeUser.email.toLowerCase());
  }, [activeUser, orders]);

  const myReturns = useMemo(() => {
    if (!activeUser) return [];
    return returns.filter((r) => r.email.toLowerCase() === activeUser.email.toLowerCase());
  }, [activeUser, returns]);

  const form = useForm<AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: "Home",
      fullName: "",
      mobile: "",
      pin: "",
      house: "",
      street: "",
      landmark: "",
      city: "",
      state: "",
    },
  });

  function onSaveAddress(values: AddressInput) {
    addAddress({ ...values, isDefault: (activeUser?.addresses.length ?? 0) === 0 });
    form.reset();
    setShowAddressForm(false);
    setToast("Delivery address saved to your account.");
  }

  async function handleDownloadInvoice(order: AdminOrder) {
    try {
      await downloadOrderInvoice(order, settings.storeName, settings.supportEmail);
    } catch (error) {
      console.error(error);
      setToast("Unable to generate invoice PDF. Please try again.");
    }
  }

  async function handleCancelOrder(order: AdminOrder) {
    if (cancellingOrderId) return;
    setCancellingOrderId(order.id);
    try {
      const cancelled = await cancelOrder(order.id);
      if (!cancelled) {
        setToast("Could not cancel this order online. Please contact Sleep Concierge.");
        return;
      }
      if (!isFirebaseConfigured && order.lineItems?.length) {
        adjustStock(
          order.lineItems
            .filter((l) => l.unitPrice > 0)
            .map((l) => ({ productId: l.productId, quantity: l.quantity })),
          1,
          { syncRemote: false },
        );
      }
      setToast(`Order ${order.id} cancelled and stock restored.`);
    } finally {
      setCancellingOrderId(null);
    }
  }

  async function handleSubmitReturn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmittingReturn) return;
    if (!returnOrder || !activeUser || returnReason.trim().length < 8) {
      setToast("Please describe the reason for your request (at least 8 characters).");
      return;
    }
    if (returnReason.trim().length > 1500) {
      setToast("Please keep your return reason under 1500 characters.");
      return;
    }
    setIsSubmittingReturn(true);
    try {
      const created = await requestReturn({
        orderId: returnOrder.id,
        customer: activeUser.name,
        email: activeUser.email,
        type: returnType,
        reason: returnReason.trim(),
      });
      if (!created) {
        setToast("Could not submit return request right now. Please try again.");
        return;
      }
      setReturnOrder(null);
      setReturnReason("");
      setToast("Return / exchange request submitted for review.");
    } finally {
      setIsSubmittingReturn(false);
    }
  }

  async function handleResendVerification() {
    if (isResendingVerify) return;
    setIsResendingVerify(true);
    try {
      const result = await resendVerification();
      setToast(
        result.ok
          ? "Verification email sent. Please check your inbox and spam folder."
          : result.error || "Unable to resend verification email right now.",
      );
    } finally {
      setIsResendingVerify(false);
    }
  }

  async function handleRefreshVerification() {
    if (isRefreshingVerify) return;
    setIsRefreshingVerify(true);
    try {
      const refreshed = await refreshSession();
      if (refreshed?.emailVerified) {
        setToast("Email verified — your account orders are now unlocked.");
      } else {
        setToast("Verification not detected yet. Open the link in your email and try again.");
      }
    } finally {
      setIsRefreshingVerify(false);
    }
  }

  return (
    <SiteChrome>
      <main className="account-page shell">
        {!hydrated || !authReady ? (
          <div className="empty-cart" aria-busy="true">
            <p>Loading your sanctuary account...</p>
          </div>
        ) : !activeUser ? (
          <section className="empty-cart">
            <h1>Sign in to view your sanctuary account</h1>
            <p>
              Manage saved addresses, download GST tax invoices, cancel recent orders, or request a
              return or size exchange.
            </p>
            <div className="empty-cart-actions">
              <Link href="/login" className="button button-wine">
                Sign in
              </Link>
              <Link href="/register" className="button button-gold">
                Create account
              </Link>
            </div>
          </section>
        ) : (
          <>
            <header className="account-header">
              <div>
                <span className="eyebrow">
                  {activeUser.role === "admin" ? "Administrator" : "Private Client"} ·{" "}
                  {activeUser.email}
                </span>
                <h1>Welcome, {activeUser.name}</h1>
                <p>
                  {activeUser.phone} · Saved wishlist: {wishlist.length} item
                  {wishlist.length !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="account-header-actions">
                <Link href="/catalog?wishlist=true" className="button button-ghost">
                  <Heart size={15} /> Wishlist ({wishlist.length})
                </Link>
                {activeUser.role === "admin" && (
                  <Link href="/admin" className="button button-gold">
                    Open Admin Console
                  </Link>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="account-logout-btn"
                  onClick={async () => {
                    await logout();
                    setToast("You have signed out.");
                  }}
                >
                  <LogOut size={15} /> Sign out
                </Button>
              </div>
            </header>

            {isFirebaseConfigured && activeUser.emailVerified === false && (
              <div className="account-verify-banner" role="status">
                <div>
                  <strong>Verify your email to view order history &amp; returns</strong>
                  <p>
                    Security rules keep order history locked until you confirm the link sent to{" "}
                    {activeUser.email}.
                  </p>
                </div>
                <div className="account-verify-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    className="button-small"
                    disabled={isResendingVerify}
                    onClick={() => void handleResendVerification()}
                  >
                    {isResendingVerify ? "Sending..." : "Resend verification email"}
                  </Button>
                  <Button
                    type="button"
                    variant="gold"
                    className="button-small"
                    disabled={isRefreshingVerify}
                    onClick={() => void handleRefreshVerification()}
                  >
                    {isRefreshingVerify ? "Checking..." : "I verified — refresh"}
                  </Button>
                </div>
              </div>
            )}

            <section className="account-grid">
              <div className="account-panel">
                <div className="account-panel-head">
                  <div>
                    <span className="eyebrow">Order History</span>
                    <h2>Your Orders ({myOrders.length})</h2>
                  </div>
                  <Link href="/orders/track">Lookup any order →</Link>
                </div>

                {myOrders.length ? (
                  <div className="account-orders-list">
                    {myOrders.map((order) => (
                      <article className="account-order-card" key={order.id}>
                        <div className="account-order-top">
                          <div>
                            <b>#{order.id}</b>
                            <small>
                              {order.createdAt} · {order.items} item{order.items !== 1 ? "s" : ""} ·{" "}
                              {order.location}
                            </small>
                          </div>
                          <div>
                            <span
                              className={`status status-${order.status
                                .toLowerCase()
                                .replaceAll(" ", "-")}`}
                            >
                              {order.status}
                            </span>
                            <strong>{formatPrice(order.total)}</strong>
                          </div>
                        </div>
                        <div className="account-order-actions">
                          <Link
                            href={`/orders/track?orderId=${encodeURIComponent(order.id)}`}
                            className="button button-ghost button-small"
                          >
                            <PackageSearch size={13} /> Track
                          </Link>
                          <Button
                            type="button"
                            variant="ghost"
                            className="button-small"
                            onClick={() => void handleDownloadInvoice(order)}
                          >
                            <Download size={13} /> Invoice
                          </Button>
                          {(order.status === "New" || order.status === "Confirmed") && (
                            <Button
                              type="button"
                              variant="ghost"
                              className="button-small danger-text"
                              disabled={cancellingOrderId === order.id}
                              onClick={() => void handleCancelOrder(order)}
                            >
                              <X size={13} />{" "}
                              {cancellingOrderId === order.id ? "Cancelling..." : "Cancel order"}
                            </Button>
                          )}
                          {order.status === "Delivered" &&
                            !myReturns.some(
                              (ret) => ret.orderId.toLowerCase() === order.id.toLowerCase(),
                            ) && (
                              <Button
                                type="button"
                                variant="gold"
                                className="button-small"
                                onClick={() => setReturnOrder(order)}
                              >
                                <RotateCcw size={13} /> Request Return / Exchange
                              </Button>
                            )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="account-empty-note">
                    No orders found for {activeUser.email}.{" "}
                    <Link href="/catalog">Explore mattresses →</Link>
                  </p>
                )}

                {myReturns.length > 0 && (
                  <div className="account-returns-box">
                    <h3>Return &amp; Exchange Requests</h3>
                    {myReturns.map((ret) => (
                      <div key={ret.id} className="account-return-row">
                        <div>
                          <b>
                            {ret.id} · Order #{ret.orderId}
                          </b>
                          <small>
                            {ret.type} — {ret.reason}
                          </small>
                        </div>
                        <span className="status">{ret.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="account-panel">
                <div className="account-panel-head">
                  <div>
                    <span className="eyebrow">Delivery Estates</span>
                    <h2>Saved Addresses ({activeUser.addresses.length})</h2>
                  </div>
                  <Button
                    type="button"
                    className="button-small"
                    onClick={() => setShowAddressForm((v) => !v)}
                  >
                    <Plus size={14} /> Add address
                  </Button>
                </div>

                {showAddressForm && (
                  <form
                    className="account-address-form"
                    onSubmit={form.handleSubmit(onSaveAddress)}
                  >
                    <div className="admin-form-grid" style={{ padding: 0 }}>
                      <label>
                        Label
                        <input {...form.register("label")} placeholder="Home / Studio" />
                        {form.formState.errors.label && (
                          <small className="form-error">
                            {form.formState.errors.label.message}
                          </small>
                        )}
                      </label>
                      <label>
                        Recipient name
                        <input {...form.register("fullName")} />
                        {form.formState.errors.fullName && (
                          <small className="form-error">
                            {form.formState.errors.fullName.message}
                          </small>
                        )}
                      </label>
                      <label>
                        Mobile
                        <input {...form.register("mobile")} />
                        {form.formState.errors.mobile && (
                          <small className="form-error">
                            {form.formState.errors.mobile.message}
                          </small>
                        )}
                      </label>
                      <label>
                        PIN code
                        <input {...form.register("pin")} maxLength={6} />
                        {form.formState.errors.pin && (
                          <small className="form-error">{form.formState.errors.pin.message}</small>
                        )}
                      </label>
                      <label>
                        House / Flat
                        <input {...form.register("house")} />
                        {form.formState.errors.house && (
                          <small className="form-error">
                            {form.formState.errors.house.message}
                          </small>
                        )}
                      </label>
                      <label>
                        Street
                        <input {...form.register("street")} />
                        {form.formState.errors.street && (
                          <small className="form-error">
                            {form.formState.errors.street.message}
                          </small>
                        )}
                      </label>
                      <label>
                        Landmark (optional)
                        <input {...form.register("landmark")} placeholder="Near landmark" />
                      </label>
                      <label>
                        City
                        <input {...form.register("city")} />
                        {form.formState.errors.city && (
                          <small className="form-error">{form.formState.errors.city.message}</small>
                        )}
                      </label>
                      <label>
                        State
                        <input {...form.register("state")} />
                        {form.formState.errors.state && (
                          <small className="form-error">
                            {form.formState.errors.state.message}
                          </small>
                        )}
                      </label>
                    </div>
                    <div className="account-address-form-actions">
                      <Button
                        type="button"
                        variant="ghost"
                        className="button-small"
                        onClick={() => setShowAddressForm(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" className="button-small">
                        Save address
                      </Button>
                    </div>
                  </form>
                )}

                {activeUser.addresses.length ? (
                  <div className="account-addresses-list">
                    {activeUser.addresses.map((addr) => (
                      <article
                        key={addr.id}
                        className={`account-address-card ${addr.isDefault ? "default" : ""}`}
                      >
                        <div>
                          <b>
                            <MapPin size={13} /> {addr.label}
                          </b>
                          {addr.isDefault && <mark>Default</mark>}
                        </div>
                        <p>
                          {addr.fullName} · {addr.mobile}
                          <br />
                          {addr.house}, {addr.street}
                          {addr.landmark ? `, ${addr.landmark}` : ""}, {addr.city}, {addr.state} -{" "}
                          {addr.pin}
                        </p>
                        <footer>
                          {!addr.isDefault && (
                            <button
                              type="button"
                              onClick={() => {
                                setDefaultAddress(addr.id);
                                setToast("Default address updated.");
                              }}
                            >
                              <Check size={12} /> Set default
                            </button>
                          )}
                          <button
                            type="button"
                            className="danger-text"
                            onClick={() => {
                              removeAddress(addr.id);
                              setToast("Address removed.");
                            }}
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </footer>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="account-empty-note">No saved delivery addresses yet.</p>
                )}
              </div>
            </section>
          </>
        )}

        {returnOrder && (
          <div
            className="admin-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Request return or exchange"
            onClick={() => setReturnOrder(null)}
          >
            <form
              className="admin-modal"
              onClick={(event) => event.stopPropagation()}
              onSubmit={handleSubmitReturn}
            >
              <header>
                <div>
                  <span>Order #{returnOrder.id}</span>
                  <h2>Request Return or Size Exchange</h2>
                </div>
                <button type="button" onClick={() => setReturnOrder(null)} aria-label="Close modal">
                  <X />
                </button>
              </header>
              <div className="admin-form-grid">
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
                  Tell us how we can make your sleep comfortable
                  <textarea
                    value={returnReason}
                    onChange={(event) => setReturnReason(event.target.value)}
                    placeholder="Describe firmness comfort, sizing fit, or issue details..."
                  />
                </label>
              </div>
              <footer>
                <Button type="button" variant="ghost" onClick={() => setReturnOrder(null)}>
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
