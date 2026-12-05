"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Check,
  Download,
  Heart,
  MapPin,
  PackageSearch,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { type UseFormReturn, useForm } from "react-hook-form";
import { z } from "zod";
import { SiteChrome } from "@/components/site-chrome";
import { Button, QuantitySelector } from "@/components/ui";
import { formatPrice, products as seedProducts } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { downloadOrderInvoice } from "@/lib/invoice";
import { calculateVariantPricing, checkPincodeServiceability } from "@/lib/pricing";
import {
  createRazorpayServerOrder,
  isRazorpayConfigured,
  loadRazorpayCheckoutScript,
  verifyRazorpayServerOrder,
} from "@/lib/razorpay";
import { type AdminOrder, useAdminStore } from "@/store/admin-store";
import { type SavedAddress, useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const addressSchema = z.object({
  fullName: z.string().min(2, "Enter your full name"),
  mobile: z.string().regex(/^[0-9+ -]{8,16}$/, "Enter a valid mobile number"),
  email: z.string().email("Enter a valid email address"),
  pin: z.string().regex(/^\d{6}$/, "Enter a six digit PIN code"),
  house: z.string().min(2, "Enter house or flat details"),
  street: z.string().min(2, "Enter your street address"),
  landmark: z.string().optional(),
  city: z.string().min(2, "Enter a city"),
  state: z.string().min(2, "Enter a state"),
  terms: z.boolean().refine((value) => value, { message: "Please accept the terms of service" }),
});
type AddressForm = z.infer<typeof addressSchema>;

const defaultValues: Omit<AddressForm, "terms"> = {
  fullName: "",
  mobile: "",
  email: "",
  pin: "",
  house: "",
  street: "",
  landmark: "",
  city: "",
  state: "",
};

function extractCustomDims(sizeLabel: string): string | undefined {
  const match = sizeLabel.match(/^Custom\s*\((.+)\)$/i);
  return match ? match[1] : undefined;
}

export default function CartPage() {
  return (
    <Suspense
      fallback={
        <SiteChrome>
          <main className="cart-page">
            <div className="shell">
              <div className="empty-cart" aria-busy="true">
                <p>Loading your sanctuary bag...</p>
              </div>
            </div>
          </main>
        </SiteChrome>
      }
    >
      <CartPageShell />
    </Suspense>
  );
}

function CartPageShell() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") === "buy-now" ? "buy-now" : "bag";
  return <CartPageContent key={mode} mode={mode} />;
}

function CartPageContent({ mode }: { mode: "buy-now" | "bag" }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const cart = useCommerceStore((state) => state.cart);
  const buyNowItem = useCommerceStore((state) => state.buyNowItem);
  const updateQuantity = useCommerceStore((state) => state.updateQuantity);
  const updateBuyNowQuantity = useCommerceStore((state) => state.updateBuyNowQuantity);
  const removeFromCart = useCommerceStore((state) => state.removeFromCart);
  const clearCart = useCommerceStore((state) => state.clearCart);
  const clearBuyNow = useCommerceStore((state) => state.clearBuyNow);
  const toggleWishlist = useCommerceStore((state) => state.toggleWishlist);
  const setToast = useCommerceStore((state) => state.setToast);
  const openConcierge = useCommerceStore((state) => state.openConcierge);

  const user = useAuthStore((state) => state.user);
  const storeProducts = useProductStore((state) => state.products);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const coupons = useAdminStore((state) => state.coupons);
  const settings = useAdminStore((state) => state.settings);
  const placeOrder = useAdminStore((state) => state.placeOrder);
  const recordConfirmedOrder = useAdminStore((state) => state.recordConfirmedOrder);

  const products = hydrated ? storeProducts : seedProducts;
  const isBuyNowMode = hydrated && mode === "buy-now" && Boolean(buyNowItem);
  const activeCart = useMemo(
    () => (hydrated ? (isBuyNowMode && buyNowItem ? [buyNowItem] : cart) : []),
    [hydrated, isBuyNowMode, buyNowItem, cart],
  );
  const activeCoupons = useMemo(() => (hydrated ? coupons : []), [hydrated, coupons]);
  const activeUser = hydrated ? user : null;

  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState("");
  const [delivery, setDelivery] = useState("white-glove");
  const [payment, setPayment] = useState("upi");
  const [upiHandle, setUpiHandle] = useState("");
  const [emiPlan, setEmiPlan] = useState("full");
  const [netBank, setNetBank] = useState("HDFC Bank");
  const [pinPreview, setPinPreview] = useState("");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<AdminOrder | null>(null);

  const lines = useMemo(
    () =>
      activeCart
        .map((line) => {
          const product = products.find((item) => item.id === line.productId);
          if (!product) return null;
          const variantPricing = calculateVariantPricing(
            product,
            line.size,
            line.thickness,
            extractCustomDims(line.size),
          );
          return { line, product, variantPricing };
        })
        .filter(
          (
            entry,
          ): entry is {
            line: (typeof activeCart)[number];
            product: (typeof products)[number];
            variantPricing: ReturnType<typeof calculateVariantPricing>;
          } => Boolean(entry),
        ),
    [activeCart, products],
  );

  const subtotal = lines.reduce(
    (sum, { line, variantPricing }) => sum + variantPricing.price * line.quantity,
    0,
  );
  const mrp = lines.reduce(
    (sum, { line, variantPricing }) => sum + variantPricing.originalPrice * line.quantity,
    0,
  );
  const saving = mrp - subtotal;

  const appliedCoupon = useMemo(() => {
    if (!appliedCouponCode) return null;
    const match = activeCoupons.find(
      (c) => c.code.toUpperCase() === appliedCouponCode.toUpperCase(),
    );
    if (!match || !match.active || match.uses >= match.limit) return null;
    return match;
  }, [activeCoupons, appliedCouponCode]);

  const couponSaving = appliedCoupon ? Math.round(subtotal * (appliedCoupon.discount / 100)) : 0;
  const afterCoupon = Math.max(0, subtotal - couponSaving);
  const paymentDiscount = payment === "upi" ? Math.round(afterCoupon * 0.02) : 0;
  const deliverySetupEnabled = settings.deliverySetupEnabled !== false;
  const qualifiesFreeDelivery = subtotal >= settings.freeDeliveryThreshold;
  const deliveryFee =
    !deliverySetupEnabled || subtotal === 0 || qualifiesFreeDelivery
      ? 0
      : delivery === "white-glove"
        ? 499
        : 299;
  const payable = Math.max(0, afterCoupon - paymentDiscount + deliveryFee);

  const form = useForm<AddressForm>({
    resolver: zodResolver(addressSchema),
    defaultValues: { ...defaultValues, terms: false },
  });

  function fillFromSavedAddress(addr: SavedAddress) {
    form.setValue("fullName", addr.fullName, { shouldValidate: true });
    form.setValue("mobile", addr.mobile, { shouldValidate: true });
    if (activeUser?.email) {
      form.setValue("email", activeUser.email, { shouldValidate: true });
    }
    form.setValue("pin", addr.pin, { shouldValidate: true });
    form.setValue("house", addr.house, { shouldValidate: true });
    form.setValue("street", addr.street, { shouldValidate: true });
    form.setValue("landmark", addr.landmark || "");
    form.setValue("city", addr.city, { shouldValidate: true });
    form.setValue("state", addr.state, { shouldValidate: true });
    setPinPreview(addr.pin);
    setToast(`Filled address: ${addr.label}`);
  }

  function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError("Enter a coupon code.");
      return;
    }
    const found = activeCoupons.find((item) => item.code.toUpperCase() === code);
    if (!found) {
      setAppliedCouponCode(null);
      setCouponError("Invalid code. Try ROYALREST (5% off) or FIRSTSLEEP (10% off).");
      return;
    }
    if (!found.active) {
      setAppliedCouponCode(null);
      setCouponError(`Coupon ${found.code} is currently paused.`);
      return;
    }
    if (found.uses >= found.limit) {
      setAppliedCouponCode(null);
      setCouponError(`Coupon ${found.code} has reached its maximum redemption limit.`);
      return;
    }
    setAppliedCouponCode(found.code);
    setCouponError("");
    setToast(`${found.code} applied for ${found.discount}% off.`);
  }

  function removeCoupon() {
    setAppliedCouponCode(null);
    setCouponInput("");
    setCouponError("");
  }

  function moveToWishlist(lineId: string, productId: string) {
    toggleWishlist(productId);
    if (isBuyNowMode) {
      clearBuyNow();
      router.replace("/cart");
      return;
    }
    removeFromCart(lineId);
  }

  function handleRemoveLine(lineId: string) {
    if (isBuyNowMode) {
      clearBuyNow();
      router.replace("/cart");
      return;
    }
    removeFromCart(lineId);
  }

  async function onPlaceOrder(values: AddressForm) {
    if (!settings.ordersEnabled) {
      setToast("New orders are temporarily paused by store settings.");
      return;
    }
    if (lines.length === 0 || isProcessingPayment) return;

    const pinServiceability = checkPincodeServiceability(values.pin);
    if (payment === "handover") {
      if (!pinServiceability.codEligible) {
        setToast(
          `Payment on Handover is only eligible for Tamil Nadu & South India PIN codes. Select UPI, Card, or NetBanking for PIN ${values.pin}.`,
        );
        return;
      }
    }

    const estimatedDelivery = `Estimated delivery: ${pinServiceability.eta}`;
    const fulfillmentLabel = deliverySetupEnabled
      ? delivery === "white-glove"
        ? "White-Glove Scheduled Delivery"
        : "Express Doorstep Freight"
      : "Standard Doorstep Delivery";
    const paymentLabels: Record<string, string> = {
      upi: upiHandle.trim() ? `Instant UPI (${upiHandle.trim()})` : "Instant UPI & Dynamic QR",
      card:
        emiPlan === "full"
          ? "Credit / Debit Card (Full Payment)"
          : `Credit / Debit Card (${emiPlan}-Month No-Cost EMI)`,
      netbanking: `Net Banking (${netBank})`,
      handover: "Payment on White-Glove Handover",
    };
    const paymentMethodLabel = paymentLabels[payment] ?? payment;

    if (isRazorpayConfigured && payment !== "handover") {
      setIsProcessingPayment(true);
      try {
        const scriptReady = await loadRazorpayCheckoutScript();
        if (!scriptReady || !window.Razorpay) {
          throw new Error("Could not load Razorpay Checkout. Check your connection and retry.");
        }

        const serverOrder = await createRazorpayServerOrder({
          items: lines.map(({ line }) => ({
            productId: line.productId,
            size: line.size,
            thickness: line.thickness,
            firmness: line.firmness,
            quantity: line.quantity,
          })),
          customer: values.fullName.trim(),
          email: values.email.trim(),
          mobile: values.mobile.trim(),
          pin: values.pin.trim(),
          house: values.house.trim(),
          street: values.street.trim(),
          landmark: values.landmark?.trim(),
          city: values.city.trim(),
          state: values.state.trim(),
          delivery: delivery === "express" ? "express" : "white-glove",
          deliverySlot: estimatedDelivery,
          payment: payment === "card" || payment === "netbanking" ? payment : "upi",
          paymentMethodLabel,
          couponCode: appliedCoupon?.code,
        });

        const checkout = new window.Razorpay({
          key: serverOrder.keyId,
          amount: serverOrder.amount,
          currency: serverOrder.currency,
          name: settings.storeName,
          description: `Order #${serverOrder.orderId}`,
          order_id: serverOrder.razorpayOrderId,
          prefill: {
            name: values.fullName.trim(),
            email: values.email.trim(),
            contact: values.mobile.trim(),
          },
          notes: {
            storeOrderId: serverOrder.orderId,
          },
          theme: { color: "#650a19" },
          modal: {
            ondismiss: () => {
              setIsProcessingPayment(false);
              setToast("Payment window closed. Your bag is preserved.");
            },
          },
          handler: async (response) => {
            try {
              const verifiedOrder = await verifyRazorpayServerOrder(response);
              recordConfirmedOrder(verifiedOrder);
              adjustStock(
                lines.map(({ line }) => ({ productId: line.productId, quantity: line.quantity })),
                -1,
              );
              if (isBuyNowMode) {
                clearBuyNow();
              } else {
                clearCart();
              }
              setConfirmedOrder(verifiedOrder);
              setToast(`Payment verified! Order ${verifiedOrder.id} confirmed.`);
            } catch (err) {
              setToast(err instanceof Error ? err.message : "Payment verification failed.");
            } finally {
              setIsProcessingPayment(false);
            }
          },
        });

        checkout.on("payment.failed", (failure) => {
          setIsProcessingPayment(false);
          setToast(failure.error?.description || "Payment declined. Please try another method.");
        });

        checkout.open();
        return;
      } catch (err) {
        setIsProcessingPayment(false);
        setToast(err instanceof Error ? err.message : "Unable to start Razorpay checkout.");
        return;
      }
    }

    const orderItems = lines.map(({ line, product, variantPricing }) => ({
      productId: product.id,
      sku: variantPricing.sku,
      name: product.name,
      size: line.size,
      thickness: line.thickness,
      firmness: line.firmness,
      quantity: line.quantity,
      unitPrice: variantPricing.price,
    }));

    if (subtotal >= 10000) {
      orderItems.push({
        productId: "complimentary-protector",
        sku: "SVT-GIFT-PROT",
        name: "Luxury Organic Bamboo Mattress Protector",
        size: "Matched",
        thickness: "Quilted",
        firmness: "Complimentary Gift",
        quantity: 1,
        unitPrice: 0,
      });
    }

    const created = placeOrder({
      customer: values.fullName.trim(),
      email: values.email.trim(),
      mobile: values.mobile.trim(),
      location: `${values.city.trim()}, ${values.state.trim()}`,
      addressSummary: [
        values.house.trim(),
        values.street.trim(),
        values.landmark?.trim(),
        `${values.city.trim()}, ${values.state.trim()} - ${values.pin.trim()}`,
      ]
        .filter(Boolean)
        .join(", "),
      fulfillmentMethod: fulfillmentLabel,
      deliverySlot: estimatedDelivery,
      paymentMethod: paymentMethodLabel,
      couponCode: appliedCoupon?.code,
      subtotal,
      discountAmount: couponSaving,
      paymentDiscount,
      deliveryFee,
      total: payable,
      lineItems: orderItems,
    });

    adjustStock(
      lines.map(({ line }) => ({ productId: line.productId, quantity: line.quantity })),
      -1,
    );
    if (isBuyNowMode) {
      clearBuyNow();
    } else {
      clearCart();
    }
    setConfirmedOrder(created);
    setToast(`Order ${created.id} confirmed!`);
  }

  const currentStep = confirmedOrder ? 4 : form.formState.isValid ? 3 : lines.length > 0 ? 2 : 1;
  const pinCheck = pinPreview.length === 6 ? checkPincodeServiceability(pinPreview) : null;

  return (
    <SiteChrome>
      <main className="cart-page">
        <div className="shell">
          <CheckoutStepper current={currentStep} />

          {!hydrated ? (
            <div className="empty-cart" aria-busy="true">
              <p>Loading your sanctuary bag...</p>
            </div>
          ) : confirmedOrder ? (
            <BookingConfirmation
              order={confirmedOrder}
              storeName={settings.storeName}
              supportEmail={settings.supportEmail}
              onConcierge={() => openConcierge(`Order assistance for ${confirmedOrder.id}`)}
            />
          ) : lines.length === 0 ? (
            <EmptyCart />
          ) : (
            <div className="checkout-layout">
              <div className="checkout-main">
                {!settings.ordersEnabled && (
                  <div className="store-paused-banner" role="alert">
                    <AlertTriangle size={18} />
                    <div>
                      <b>Ordering temporarily paused</b>
                      <p>
                        New order placement is currently disabled in Store Settings. You can still
                        manage your bag or reach out via Sleep Concierge.
                      </p>
                    </div>
                  </div>
                )}

                <section className="checkout-card selected-items">
                  <div className="card-title">
                    <span>
                      {isBuyNowMode
                        ? "⚡ Direct single-product checkout"
                        : "▣ Selected sleeping systems"}
                    </span>
                    <mark>
                      {isBuyNowMode
                        ? "Buy now · 1 item"
                        : `${lines.length} curated item${lines.length !== 1 ? "s" : ""}`}
                    </mark>
                  </div>
                  {isBuyNowMode && cart.length > 0 && (
                    <div className="buy-now-banner">
                      <span>
                        Purchasing this single product directly. Your {cart.length} bag item
                        {cart.length === 1 ? "" : "s"} will stay saved.
                      </span>
                      <Link href="/cart">View full bag ({cart.length})</Link>
                    </div>
                  )}
                  {lines.map(({ line, product, variantPricing }) => {
                    const imgSrc = product.images[0] || "/images/mattress-1.jpg";
                    const maxLineQty =
                      product.stock === "In stock" && product.stockCount !== undefined
                        ? Math.max(1, product.stockCount)
                        : 20;
                    return (
                      <article className="cart-line" key={line.lineId}>
                        <div className="cart-image">
                          <Image
                            src={imgSrc}
                            alt={product.name}
                            fill
                            unoptimized={imgSrc.startsWith("data:image/")}
                            sizes="140px"
                          />
                        </div>
                        <div className="cart-line-info">
                          <Link href={`/products/${product.slug}`}>
                            <h2>{product.name}</h2>
                          </Link>
                          <p>{product.description}</p>
                          <div className="line-tags">
                            <span>SKU: {variantPricing.sku}</span>
                            <span>Size: {line.size}</span>
                            <span>Thickness: {line.thickness}</span>
                            <span>Firmness: {line.firmness}</span>
                          </div>
                          <div className="line-actions">
                            <QuantitySelector
                              compact
                              min={0}
                              max={maxLineQty}
                              quantity={line.quantity}
                              onChange={(amount) => {
                                if (isBuyNowMode) {
                                  updateBuyNowQuantity(amount);
                                  if (amount < 1) {
                                    router.replace("/cart");
                                  }
                                  return;
                                }
                                updateQuantity(line.lineId, amount);
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => moveToWishlist(line.lineId, product.id)}
                            >
                              <Heart size={15} /> Move to Wishlist
                            </button>
                            <button type="button" onClick={() => handleRemoveLine(line.lineId)}>
                              <Trash2 size={14} /> Remove
                            </button>
                          </div>
                        </div>
                        <div className="line-price">
                          <b>{formatPrice(variantPricing.price * line.quantity)}</b>
                          <s>{formatPrice(variantPricing.originalPrice * line.quantity)}</s>
                          <small className="unit-price-note">
                            {formatPrice(variantPricing.price)} each
                          </small>
                        </div>
                      </article>
                    );
                  })}
                  {subtotal >= 10000 && (
                    <div className="gift-banner">
                      <span>♧</span>
                      <div>
                        <b>Royal house privilege · complimentary addition</b>
                        <p>
                          Luxury Organic Bamboo Mattress Protector (Value ₹2,499) has been
                          automatically added to your order at zero charge.
                        </p>
                      </div>
                      <em>Free gift</em>
                    </div>
                  )}
                </section>

                <AddressSection
                  form={form}
                  savedAddresses={activeUser?.addresses ?? []}
                  onFillAddress={fillFromSavedAddress}
                  onPinChange={setPinPreview}
                  deliverySetupEnabled={deliverySetupEnabled}
                  delivery={delivery}
                  setDelivery={setDelivery}
                />
                <PaymentSection
                  payment={payment}
                  setPayment={setPayment}
                  upiHandle={upiHandle}
                  setUpiHandle={setUpiHandle}
                  emiPlan={emiPlan}
                  setEmiPlan={setEmiPlan}
                  netBank={netBank}
                  setNetBank={setNetBank}
                  payable={payable}
                  pinCheck={pinCheck}
                />

                <section className="checkout-card place-order">
                  <label className="terms">
                    <input type="checkbox" {...form.register("terms")} />{" "}
                    <span>
                      I agree to the <Link href="/terms">Terms of Service</Link>,{" "}
                      <Link href="/warranty">Craftsmanship Warranty</Link>, and the{" "}
                      <Link href="/shipping-returns">100-Night Sleep Trial Policy</Link>.
                    </span>
                  </label>
                  {form.formState.errors.terms && (
                    <small className="form-error">{form.formState.errors.terms.message}</small>
                  )}
                  <Button
                    type="button"
                    className="place-button"
                    disabled={!settings.ordersEnabled || isProcessingPayment}
                    onClick={form.handleSubmit(onPlaceOrder)}
                  >
                    <ShieldCheck />{" "}
                    {!settings.ordersEnabled
                      ? "Ordering temporarily paused"
                      : isProcessingPayment
                        ? "Processing payment..."
                        : isRazorpayConfigured && payment !== "handover"
                          ? `Pay securely & place order (${formatPrice(payable)})`
                          : `Place order (${formatPrice(payable)})`}
                  </Button>
                  <small>{settings.orderNotice}</small>
                </section>
              </div>

              <aside className="checkout-side">
                <OrderSummary
                  storeName={settings.storeName}
                  subtotal={subtotal}
                  mrp={mrp}
                  saving={saving}
                  paymentDiscount={paymentDiscount}
                  deliverySetupEnabled={deliverySetupEnabled}
                  deliveryFee={deliveryFee}
                  freeDeliveryThreshold={settings.freeDeliveryThreshold}
                  coupon={couponInput}
                  setCoupon={setCouponInput}
                  appliedCoupon={appliedCoupon}
                  couponError={couponError}
                  onApply={applyCoupon}
                  onRemoveCoupon={removeCoupon}
                  couponSaving={couponSaving}
                  payable={payable}
                />
                <div className="concierge-card pale">
                  <span>♧ Atelier concierge</span>
                  <h3>Unsure about bedframe measurements?</h3>
                  <p>
                    Custom sizing or high-value payment modes? Our sleep system advisors are at your
                    service.
                  </p>
                  <a href="tel:+919840012345">☎ +91 98400 12345</a>
                  <button
                    type="button"
                    className="concierge-pale-btn"
                    onClick={() => openConcierge("Checkout & Custom Bedframe Assistance")}
                  >
                    ▣ Message sleep advisor
                  </button>
                </div>
              </aside>
            </div>
          )}
        </div>
      </main>
    </SiteChrome>
  );
}

function CheckoutStepper({ current }: { current: number }) {
  return (
    <div className="checkout-stepper">
      {[
        [1, "Sanctuary Cart"],
        [2, "White-Glove Address"],
        [3, "Payment Suite"],
        [4, "Order Seal"],
      ].map(([step, label]) => (
        <div className={Number(step) <= current ? "done" : ""} key={step}>
          <i>{Number(step) < current ? <Check size={13} /> : step}</i>
          <span>
            Step 0{step}
            <b>{label}</b>
          </span>
        </div>
      ))}
    </div>
  );
}

function EmptyCart() {
  return (
    <section className="empty-cart">
      <span>♧</span>
      <h1>Your sanctuary cart is resting.</h1>
      <p>
        Explore our organic latex, orthopedic, and luxury hybrid collection to begin configuring
        your sleep suite.
      </p>
      <div className="empty-cart-actions">
        <Link href="/catalog">
          <Button>Explore mattresses</Button>
        </Link>
        <Link href="/orders/track">
          <Button variant="gold">Track an order</Button>
        </Link>
      </div>
    </section>
  );
}

function OrderSummary({
  storeName,
  subtotal,
  mrp,
  saving,
  paymentDiscount,
  deliverySetupEnabled,
  deliveryFee,
  freeDeliveryThreshold,
  coupon,
  setCoupon,
  appliedCoupon,
  couponError,
  onApply,
  onRemoveCoupon,
  couponSaving,
  payable,
}: {
  storeName: string;
  subtotal: number;
  mrp: number;
  saving: number;
  paymentDiscount: number;
  deliverySetupEnabled: boolean;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  coupon: string;
  setCoupon: (value: string) => void;
  appliedCoupon: { code: string; discount: number } | null;
  couponError: string;
  onApply: () => void;
  onRemoveCoupon: () => void;
  couponSaving: number;
  payable: number;
}) {
  return (
    <section className="order-summary">
      <h2>♢ Atelier Summary</h2>
      <small>{storeName} · Chennai &amp; Coimbatore Hub</small>
      <hr />
      <p>
        <span>Items subtotal</span>
        <b>{formatPrice(subtotal)}</b>
      </p>
      <p>
        <span>Maximum Retail Price (MRP)</span>
        <s>{formatPrice(mrp)}</s>
      </p>
      <p className="saving">
        <span>♧ Instant Heritage Savings</span>
        <b>-{formatPrice(saving)}</b>
      </p>
      {paymentDiscount > 0 && (
        <p className="saving">
          <span>⚡ Instant UPI Rebate (2%)</span>
          <b>-{formatPrice(paymentDiscount)}</b>
        </p>
      )}
      {deliverySetupEnabled && (
        <>
          <p>
            <span>Delivery</span>
            {deliveryFee === 0 ? <mark>Complimentary</mark> : <b>{formatPrice(deliveryFee)}</b>}
          </p>
          {deliveryFee > 0 && freeDeliveryThreshold > subtotal && (
            <small className="delivery-threshold-note">
              Add {formatPrice(freeDeliveryThreshold - subtotal)} more for complimentary delivery.
            </small>
          )}
        </>
      )}
      <p>
        <span>Integrated GST (18% included)</span>
        <b>Included</b>
      </p>
      <div className="coupon">
        <b>Private privilege voucher</b>
        <div>
          <input
            value={coupon}
            onChange={(event) => setCoupon(event.target.value)}
            placeholder="Try ROYALREST or FIRSTSLEEP"
            aria-label="Coupon code"
          />
          <button type="button" onClick={onApply}>
            Apply
          </button>
        </div>
        {appliedCoupon && (
          <div className="applied-coupon-row">
            <small className="success-text">
              {appliedCoupon.code}: {appliedCoupon.discount}% off (−{formatPrice(couponSaving)})
            </small>
            <button type="button" onClick={onRemoveCoupon} aria-label="Remove coupon">
              <X size={12} /> Remove
            </button>
          </div>
        )}
        {couponError && <small className="form-error">{couponError}</small>}
      </div>
      <div className="payable">
        <span>
          Net payable amount
          <small>
            {deliverySetupEnabled
              ? "Inclusive of taxes & scheduled delivery"
              : "Inclusive of taxes"}
          </small>
        </span>
        <b>{formatPrice(payable)}</b>
      </div>
      <ul>
        <li>◉ Manufacturer warranty registered with Order ID</li>
        <li>♧ 100-night comfort adjustment support</li>
      </ul>
    </section>
  );
}

function AddressSection({
  form,
  savedAddresses,
  onFillAddress,
  onPinChange,
  deliverySetupEnabled,
  delivery,
  setDelivery,
}: {
  form: UseFormReturn<AddressForm>;
  savedAddresses: SavedAddress[];
  onFillAddress: (address: SavedAddress) => void;
  onPinChange: (pin: string) => void;
  deliverySetupEnabled: boolean;
  delivery: string;
  setDelivery: (value: string) => void;
}) {
  const fields: Array<[keyof Omit<AddressForm, "terms">, string, string]> = [
    ["fullName", "Full name", "Dr. Arvind Narayanan"],
    ["mobile", "Mobile number", "+91 98401 54321"],
    ["email", "Email address (for tax invoice & warranty)", "arvind@example.com"],
    ["pin", "PIN code", "600028"],
    ["house", "House / flat no. & estate name", "Villa 4B, Royal Palms Enclave"],
    ["street", "Street address & colony", "Greenways Road, R.A. Puram"],
    ["landmark", "Prominent landmark (optional)", "Near Chettinad Palace"],
    ["city", "City", "Chennai"],
    ["state", "State", "Tamil Nadu"],
  ];

  return (
    <section className="checkout-card address-card">
      <h1>
        <Truck /> Delivery Address
      </h1>
      <p>Enter your delivery details — our team will deliver directly to your doorstep.</p>

      {savedAddresses.length > 0 && (
        <div className="saved-address-pills">
          <span>
            <MapPin size={13} /> Saved addresses:
          </span>
          {savedAddresses.map((addr) => (
            <button type="button" key={addr.id} onClick={() => onFillAddress(addr)}>
              Fill: {addr.label} ({addr.city})
            </button>
          ))}
        </div>
      )}

      <div className="address-grid">
        {fields.map(([key, label, placeholder]) => (
          <label key={key}>
            {label}
            <input
              {...form.register(key, {
                onChange:
                  key === "pin"
                    ? (event) => onPinChange(event.target.value.replace(/\D/g, ""))
                    : undefined,
              })}
              placeholder={placeholder}
              aria-invalid={Boolean(form.formState.errors[key])}
            />
            {form.formState.errors[key] && (
              <small className="form-error">{form.formState.errors[key]?.message}</small>
            )}
          </label>
        ))}
      </div>

      {deliverySetupEnabled && (
        <>
          <b className="subheading">Select fulfillment method</b>
          <div className="method-options">
            {[
              [
                "white-glove",
                "White-Glove Scheduled Delivery",
                "Priority doorstep delivery and room setup by our logistics team.",
                "Recommended",
              ],
              [
                "express",
                "Express Doorstep Freight",
                "Dispatched via air cargo directly to your building foyer. Unpacking not included.",
                "1–2 days faster",
              ],
            ].map(([value, title, copy, tag]) => (
              <label className={delivery === value ? "selected" : ""} key={value}>
                <input
                  type="radio"
                  checked={delivery === value}
                  onChange={() => setDelivery(value)}
                />
                <span>
                  <b>{title}</b>
                  <small>{copy}</small>
                </span>
                <em>{tag}</em>
              </label>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function PaymentSection({
  payment,
  setPayment,
  upiHandle,
  setUpiHandle,
  emiPlan,
  setEmiPlan,
  netBank,
  setNetBank,
  payable,
  pinCheck,
}: {
  payment: string;
  setPayment: (value: string) => void;
  upiHandle: string;
  setUpiHandle: (value: string) => void;
  emiPlan: string;
  setEmiPlan: (value: string) => void;
  netBank: string;
  setNetBank: (value: string) => void;
  payable: number;
  pinCheck: ReturnType<typeof checkPincodeServiceability> | null;
}) {
  const methods = [
    [
      "upi",
      "Instant UPI & Dynamic QR",
      "Supported platforms: Google Pay · PhonePe · Paytm UPI · BHIM",
      "2% Instant Rebate",
    ],
    [
      "card",
      "Credit / Debit Card (No-Cost EMI Available)",
      "Visa · Master · Amex · Rupay",
      "No-Cost EMI",
    ],
    ["netbanking", "Indian Net Banking", "HDFC, ICICI, SBI, Axis, Kotak", ""],
    [
      "handover",
      "Payment on White-Glove Handover",
      "Pay via UPI or card upon delivery handover (TN & South India PINs)",
      "",
    ],
  ];

  return (
    <section className="checkout-card payment-card" id="payment">
      <h1>▣ Payment Architecture</h1>
      <p>
        {isRazorpayConfigured
          ? "Razorpay checkout active for Instant UPI, Cards, No-Cost EMI & Net Banking."
          : "Gateway ready — add Razorpay keys to enable live capture (Handover & demo fallback active)."}
      </p>
      <div className="method-options">
        {methods.map(([value, title, copy, tag]) => (
          <label className={payment === value ? "selected" : ""} key={value}>
            <input type="radio" checked={payment === value} onChange={() => setPayment(value)} />
            <span>
              <b>{title}</b>
              <small>{copy}</small>
            </span>
            {tag && <em>{tag}</em>}
          </label>
        ))}
      </div>

      <div className="payment-subpanel">
        {payment === "upi" && (
          <label>
            Optional UPI ID for payment request (2% rebate automatically deducted)
            <input
              value={upiHandle}
              onChange={(event) => setUpiHandle(event.target.value)}
              placeholder="e.g. yourname@okicici (or pay via QR)"
            />
          </label>
        )}
        {payment === "card" && (
          <label>
            Select card installment plan
            <select value={emiPlan} onChange={(event) => setEmiPlan(event.target.value)}>
              <option value="full">Pay in full — {formatPrice(payable)}</option>
              <option value="3">
                3-Month No-Cost EMI — {formatPrice(Math.round(payable / 3))}/mo
              </option>
              <option value="6">
                6-Month No-Cost EMI — {formatPrice(Math.round(payable / 6))}/mo
              </option>
            </select>
          </label>
        )}
        {payment === "netbanking" && (
          <label>
            Choose bank
            <select value={netBank} onChange={(event) => setNetBank(event.target.value)}>
              <option>HDFC Bank</option>
              <option>ICICI Bank</option>
              <option>State Bank of India</option>
              <option>Axis Bank</option>
              <option>Kotak Mahindra Bank</option>
            </select>
          </label>
        )}
        {payment === "handover" && (
          <p className="handover-note">
            {pinCheck
              ? pinCheck.codEligible
                ? "✓ Your entered PIN code is eligible for Payment on White-Glove Handover."
                : "✕ Your entered PIN code requires prepaid UPI, Card, or NetBanking."
              : "Enter a 6-digit South India PIN code above to confirm handover payment eligibility."}
          </p>
        )}
      </div>

      <div className="security-row">
        <span>
          ♙<b>256-bit SSL</b>
          <small>Encrypted protocol</small>
        </span>
        <span>
          ✺<b>GST Invoice</b>
          <small>Auto-generated receipt</small>
        </span>
        <span>
          ♜<b>RBI Mandate</b>
          <small>Tokenized architecture</small>
        </span>
      </div>
    </section>
  );
}

function BookingConfirmation({
  order,
  storeName,
  supportEmail,
  onConcierge,
}: {
  order: AdminOrder;
  storeName: string;
  supportEmail: string;
  onConcierge: () => void;
}) {
  return (
    <section className="booking-confirmation">
      <div>
        <span>◉ Order confirmed &amp; queued for crafting</span>
        <small>
          Order ID #{order.id}
          {order.razorpayPaymentId ? ` · Payment Ref ${order.razorpayPaymentId}` : ""}
        </small>
      </div>
      <h2>Thank You for Choosing {storeName.toUpperCase()}.</h2>
      <p>
        We have recorded your order for <b>{order.customer}</b> ({order.location}) totaling{" "}
        <b>{formatPrice(order.total)}</b>. Your order is now visible in Order Tracking and Admin →
        Orders.
      </p>
      {order.lineItems && order.lineItems.length > 0 && (
        <ul className="confirmed-items-list">
          {order.lineItems.map((item, idx) => (
            <li key={`${item.productId}-${idx}`}>
              <span>
                {item.quantity} × {item.name} ({item.size} · {item.thickness} · {item.firmness})
              </span>
              <b>
                {item.unitPrice === 0 ? "Free gift" : formatPrice(item.unitPrice * item.quantity)}
              </b>
            </li>
          ))}
        </ul>
      )}
      <strong>
        <small>Delivery &amp; Fulfillment</small>
        {order.fulfillmentMethod}
        <br />
        <em>{order.deliverySlot || "Estimated delivery: 3–5 business days"}</em>
      </strong>
      <div>
        <Link href={`/orders/track?orderId=${encodeURIComponent(order.id)}`}>
          <Button type="button" variant="outline" className="full-width">
            <PackageSearch size={14} /> Track shipment
          </Button>
        </Link>
        <Button
          type="button"
          variant="outline"
          onClick={() => downloadOrderInvoice(order, storeName, supportEmail)}
        >
          <Download size={14} /> Download invoice
        </Button>
        <Button type="button" variant="gold" onClick={onConcierge}>
          ▤ Sleep concierge
        </Button>
      </div>
    </section>
  );
}
