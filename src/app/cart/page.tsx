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
import { formatPrice, isProductVisible } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { downloadOrderInvoice } from "@/lib/invoice";
import { calculateVariantPricing, checkPincodeServiceability } from "@/lib/pricing";
import {
  createHandoverServerOrder,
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
  pin: z
    .string()
    .regex(/^\d{6}$/, "Enter a six digit PIN code")
    .refine((val) => checkPincodeServiceability(val).valid, {
      message: "Enter a valid six-digit Indian PIN code (e.g. 600001).",
    })
    .refine((val) => checkPincodeServiceability(val).serviceable, {
      message: "This PIN requires concierge freight confirmation. Contact Sleep Concierge.",
    }),
  house: z.string().min(2, "Enter house or flat details"),
  street: z.string().min(2, "Enter your street address"),
  landmark: z.string().optional(),
  city: z.string().min(2, "Enter a city"),
  state: z.string().min(2, "Enter a state"),
});
type AddressForm = z.infer<typeof addressSchema>;

const defaultValues: AddressForm = {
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
  const removeLinesFromCart = useCommerceStore((state) => state.removeLinesFromCart);
  const clearCart = useCommerceStore((state) => state.clearCart);
  const clearBuyNow = useCommerceStore((state) => state.clearBuyNow);
  const toggleWishlist = useCommerceStore((state) => state.toggleWishlist);
  const setToast = useCommerceStore((state) => state.setToast);
  const openConcierge = useCommerceStore((state) => state.openConcierge);

  const user = useAuthStore((state) => state.user);
  const storeProducts = useProductStore((state) => state.products);
  const cloudLoaded = useProductStore((state) => state.cloudLoaded);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const coupons = useAdminStore((state) => state.coupons);
  const settings = useAdminStore((state) => state.settings);
  const placeOrder = useAdminStore((state) => state.placeOrder);
  const recordConfirmedOrder = useAdminStore((state) => state.recordConfirmedOrder);

  const products = useMemo(() => (hydrated ? storeProducts : []), [hydrated, storeProducts]);
  const isBuyNowMode = hydrated && mode === "buy-now";
  const activeCart = useMemo(
    () => (hydrated ? (isBuyNowMode ? (buyNowItem ? [buyNowItem] : []) : cart) : []),
    [hydrated, isBuyNowMode, buyNowItem, cart],
  );
  const activeCoupons = useMemo(() => (hydrated ? coupons : []), [hydrated, coupons]);
  const activeUser = hydrated ? user : null;

  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState("");
  const [delivery, setDelivery] = useState("white-glove");
  const [payment, setPayment] = useState("upi");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<AdminOrder | null>(null);

  const lines = useMemo(
    () =>
      activeCart
        .map((line) => {
          const product = products.find((item) => item.id === line.productId);
          if (!product || !isProductVisible(product, settings.hiddenCatalogs ?? [])) return null;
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
    [activeCart, products, settings.hiddenCatalogs],
  );
  const unavailableLineIds = useMemo(
    () =>
      activeCart
        .filter((line) => !lines.some((entry) => entry.line.lineId === line.lineId))
        .map((line) => line.lineId),
    [activeCart, lines],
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
  const hasOutOfStockItem = lines.some(
    ({ product }) =>
      product.stock === "Out of stock" ||
      (product.stock === "In stock" && product.stockCount !== undefined && product.stockCount <= 0),
  );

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
  const paymentDiscount = 0;
  const deliverySetupEnabled = settings.deliverySetupEnabled !== false;
  const qualifiesFreeDelivery = subtotal >= settings.freeDeliveryThreshold;
  const deliveryFee =
    !deliverySetupEnabled || subtotal === 0 || qualifiesFreeDelivery
      ? 0
      : delivery === "white-glove"
        ? 499
        : 299;
  const payable = Math.max(subtotal > 0 ? 1 : 0, afterCoupon - paymentDiscount + deliveryFee);

  const form = useForm<AddressForm>({
    resolver: zodResolver(addressSchema),
    defaultValues,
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
      setCouponError("Invalid coupon code. Check the code and try again.");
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

  function onInvalidAddress() {
    setToast("Please fill in your delivery address details above.");
    document.getElementById("address")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function onPlaceOrder(values: AddressForm) {
    if (!settings.ordersEnabled) {
      setToast("New orders are temporarily paused by store settings.");
      return;
    }
    if (lines.length === 0 || isProcessingPayment) return;

    const pinServiceability = checkPincodeServiceability(values.pin);
    if (!pinServiceability.valid || !pinServiceability.serviceable) {
      setToast(pinServiceability.message);
      return;
    }

    for (const { line } of lines) {
      if (line.quantity < 1 || line.quantity > 20) {
        setToast("Each cart line must have between 1 and 20 units.");
        return;
      }
    }
    const requestedByProduct = new Map<string, number>();
    for (const { line, product } of lines) {
      requestedByProduct.set(product.id, (requestedByProduct.get(product.id) ?? 0) + line.quantity);
    }
    for (const [productId, totalQty] of requestedByProduct.entries()) {
      const product = products.find((p) => p.id === productId);
      if (!product) continue;
      if (product.stock === "Out of stock") {
        setToast(`${product.name} is currently out of stock. Remove it to proceed.`);
        return;
      }
      if (product.stock === "In stock") {
        const availableCount = product.stockCount ?? 10;
        if (totalQty > availableCount) {
          setToast(
            `Only ${availableCount} unit${availableCount === 1 ? "" : "s"} of ${product.name} remain in stock.`,
          );
          return;
        }
      }
    }

    const estimatedDelivery = `Estimated delivery: ${pinServiceability.eta}`;
    const fulfillmentLabel = deliverySetupEnabled
      ? delivery === "white-glove"
        ? "White-Glove Scheduled Delivery"
        : "Express Doorstep Freight"
      : "Standard Doorstep Delivery";
    const paymentLabels: Record<string, string> = {
      upi: "UPI (Google Pay / PhonePe / Paytm)",
      card: "Credit / Debit Card & No-Cost EMI",
      netbanking: "Net Banking",
    };
    const paymentMethodLabel = paymentLabels[payment] ?? payment;

    if (isRazorpayConfigured) {
      setIsProcessingPayment(true);
      setPaymentNotice("");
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
            ...(line.color ? { color: line.color } : {}),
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
              if (!isFirebaseConfigured) {
                adjustStock(
                  lines.map(({ line }) => ({ productId: line.productId, quantity: line.quantity })),
                  -1,
                  { syncRemote: false },
                );
              }
              if (isBuyNowMode) {
                clearBuyNow();
              } else {
                clearCart();
              }
              setConfirmedOrder(verifiedOrder);
              setToast(`Payment verified! Order ${verifiedOrder.id} confirmed.`);
            } catch (err) {
              const reason = err instanceof Error ? err.message : "Payment verification failed.";
              const notice = `Order ${serverOrder.orderId}: ${reason} Check Order Tracking with ID ${serverOrder.orderId} if payment was debited.`;
              setPaymentNotice(notice);
              setToast(notice);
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

    if (isFirebaseConfigured) {
      setIsProcessingPayment(true);
      try {
        const handoverOrder = await createHandoverServerOrder({
          items: lines.map(({ line }) => ({
            productId: line.productId,
            size: line.size,
            thickness: line.thickness,
            firmness: line.firmness,
            ...(line.color ? { color: line.color } : {}),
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
        recordConfirmedOrder(handoverOrder);
        if (isBuyNowMode) {
          clearBuyNow();
        } else {
          clearCart();
        }
        setConfirmedOrder(handoverOrder);
        setToast(`Order ${handoverOrder.id} confirmed!`);
      } catch (err) {
        setToast(err instanceof Error ? err.message : "Unable to place order.");
      } finally {
        setIsProcessingPayment(false);
      }
      return;
    }

    const orderItems = lines.map(({ line, product, variantPricing }) => ({
      productId: product.id,
      sku: variantPricing.sku,
      name: product.name,
      size: line.size,
      thickness: line.thickness,
      firmness: line.firmness,
      ...(line.color ? { color: line.color } : {}),
      ...(product.warranty?.trim() ? { warranty: product.warranty.trim() } : {}),
      quantity: line.quantity,
      unitPrice: variantPricing.price,
    }));

    if (subtotal >= 10000) {
      orderItems.push({
        productId: "complimentary-protector",
        sku: "SVT-GIFT-PROT",
        name: "Luxury Bamboo Mattress Protector",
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

  return (
    <SiteChrome>
      <main className="cart-page">
        <div className="shell">
          <CheckoutStepper current={currentStep} />

          {!hydrated ||
          (isFirebaseConfigured &&
            !cloudLoaded &&
            activeCart.length > 0 &&
            unavailableLineIds.length > 0) ? (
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
            unavailableLineIds.length > 0 ? (
              <section className="empty-cart">
                <span>♧</span>
                <h1>Saved items are currently unavailable.</h1>
                <p>
                  {unavailableLineIds.length} item{unavailableLineIds.length > 1 ? "s" : ""} in your
                  bag {unavailableLineIds.length > 1 ? "were" : "was"} removed or hidden from the
                  catalog.
                </p>
                <div className="empty-cart-actions">
                  <Button
                    type="button"
                    onClick={() => {
                      if (isBuyNowMode) {
                        clearBuyNow();
                        router.replace("/cart");
                      } else {
                        removeLinesFromCart(unavailableLineIds);
                      }
                    }}
                  >
                    Clear unavailable items
                  </Button>
                  <Link href="/catalog" className="button button-gold">
                    Explore mattresses
                  </Link>
                </div>
              </section>
            ) : (
              <EmptyCart />
            )
          ) : (
            <div className="checkout-layout">
              <div className="checkout-main">
                {unavailableLineIds.length > 0 && (
                  <div className="store-paused-banner" role="alert">
                    <AlertTriangle size={18} />
                    <div>
                      <b>
                        {unavailableLineIds.length} unavailable item
                        {unavailableLineIds.length > 1 ? "s" : ""} removed from checkout
                      </b>
                      <p>Some previously saved items are no longer available in the catalog.</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      className="button-small"
                      onClick={() => removeLinesFromCart(unavailableLineIds)}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
                {hasOutOfStockItem && (
                  <div className="store-paused-banner" role="alert">
                    <AlertTriangle size={18} />
                    <div>
                      <b>Out-of-stock item in your bag</b>
                      <p>
                        One or more selected sleep systems are currently out of stock. Remove them
                        to continue with checkout.
                      </p>
                    </div>
                  </div>
                )}
                {paymentNotice && (
                  <div className="store-paused-banner" role="alert">
                    <AlertTriangle size={18} />
                    <div>
                      <b>Payment verification update</b>
                      <p>{paymentNotice}</p>
                    </div>
                  </div>
                )}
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
                    <span>Order Items</span>
                    <mark>
                      {lines.length} item{lines.length !== 1 ? "s" : ""}
                    </mark>
                  </div>
                  {lines.map(({ line, product, variantPricing }) => {
                    const colorMatch = line.color
                      ? product.colors?.find(
                          (c) => c.name.toLowerCase() === line.color?.toLowerCase(),
                        )
                      : undefined;
                    const imgSrc =
                      colorMatch?.images[0] || product.images[0] || "/images/mattress-1.jpg";
                    const otherLinesQty = lines
                      .filter(
                        (entry) =>
                          entry.product.id === product.id && entry.line.lineId !== line.lineId,
                      )
                      .reduce((sum, entry) => sum + entry.line.quantity, 0);
                    const maxLineQty =
                      product.stock === "In stock" && product.stockCount !== undefined
                        ? Math.min(20, Math.max(1, product.stockCount - otherLinesQty))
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
                            {line.color && <span>Color: {line.color}</span>}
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
                          Luxury Bamboo Mattress Protector (Value ₹2,499) has been automatically
                          added to your order at zero charge.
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
                  deliverySetupEnabled={deliverySetupEnabled}
                  delivery={delivery}
                  setDelivery={setDelivery}
                />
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
                <PaymentSection
                  payment={payment}
                  setPayment={setPayment}
                  payable={payable}
                  ordersEnabled={settings.ordersEnabled}
                  hasOutOfStockItem={hasOutOfStockItem}
                  isProcessingPayment={isProcessingPayment}
                  onPay={() => void form.handleSubmit(onPlaceOrder, onInvalidAddress)()}
                />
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
        Explore our natural latex, orthopedic, foam, and luxury hybrid collection to begin
        configuring your sleep suite.
      </p>
      <div className="empty-cart-actions">
        <Link href="/catalog" className="button button-wine">
          Explore mattresses
        </Link>
        <Link href="/orders/track" className="button button-gold">
          Track an order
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
      {saving > 0 && (
        <>
          <p>
            <span>Maximum Retail Price (MRP)</span>
            <s>{formatPrice(mrp)}</s>
          </p>
          <p className="saving">
            <span>♧ Instant Heritage Savings</span>
            <b>-{formatPrice(saving)}</b>
          </p>
        </>
      )}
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
            placeholder="Enter coupon code"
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
    </section>
  );
}

function AddressSection({
  form,
  savedAddresses,
  onFillAddress,
  deliverySetupEnabled,
  delivery,
  setDelivery,
}: {
  form: UseFormReturn<AddressForm>;
  savedAddresses: SavedAddress[];
  onFillAddress: (address: SavedAddress) => void;
  deliverySetupEnabled: boolean;
  delivery: string;
  setDelivery: (value: string) => void;
}) {
  const fields: Array<[keyof Omit<AddressForm, "terms">, string, string]> = [
    ["fullName", "Full name", "Enter your full name"],
    ["mobile", "Mobile number", "+91 98840 47459"],
    ["email", "Email address (for tax invoice & updates)", "you@example.com"],
    ["pin", "PIN code", "600001"],
    ["house", "House / flat no. & estate name", "Flat / House No. & Building"],
    ["street", "Street address & colony", "Street name & locality"],
    ["landmark", "Prominent landmark (optional)", "Nearby landmark (optional)"],
    ["city", "City", "Chennai"],
    ["state", "State", "Tamil Nadu"],
  ];

  return (
    <section className="checkout-card address-card" id="address">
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
              {...form.register(key)}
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
  payable,
  ordersEnabled,
  hasOutOfStockItem,
  isProcessingPayment,
  onPay,
}: {
  payment: string;
  setPayment: (value: string) => void;
  payable: number;
  ordersEnabled: boolean;
  hasOutOfStockItem: boolean;
  isProcessingPayment: boolean;
  onPay: () => void;
}) {
  const methods: Array<{ value: string; title: string; tag: string }> = [
    { value: "upi", title: "UPI", tag: "" },
    { value: "card", title: "Card", tag: "No-Cost EMI" },
    { value: "netbanking", title: "Net Banking", tag: "" },
  ];

  const ctaLabel = !ordersEnabled
    ? "Ordering temporarily paused"
    : hasOutOfStockItem
      ? "Remove out-of-stock item"
      : isProcessingPayment
        ? "Processing payment..."
        : isRazorpayConfigured
          ? `Pay ${formatPrice(payable)}`
          : `Place order · ${formatPrice(payable)}`;

  return (
    <section className="checkout-card fk-pay-card" id="payment">
      <div className="fk-pay-header">
        <h2>Payment Options</h2>
        <span className="fk-safe-badge">
          <ShieldCheck size={13} /> 100% Safe
        </span>
      </div>

      <div className="fk-pay-list" role="radiogroup" aria-label="Payment options">
        {methods.map((method) => {
          const selected = payment === method.value;
          return (
            <label
              className={selected ? "fk-pay-option selected" : "fk-pay-option"}
              key={method.value}
            >
              <input
                type="radio"
                name="payment-method"
                checked={selected}
                onChange={() => setPayment(method.value)}
              />
              <b>{method.title}</b>
              {method.tag && <em className="fk-pay-tag">{method.tag}</em>}
            </label>
          );
        })}
      </div>

      <div className="fk-pay-action">
        <Button
          type="button"
          variant="gold"
          className="fk-pay-cta"
          disabled={!ordersEnabled || hasOutOfStockItem || isProcessingPayment}
          onClick={onPay}
        >
          {ctaLabel}
        </Button>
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
        <b>{formatPrice(order.total)}</b>. You can follow live crafting and delivery updates anytime
        from Order Tracking.
      </p>
      {order.lineItems && order.lineItems.length > 0 && (
        <ul className="confirmed-items-list">
          {order.lineItems.map((item, idx) => (
            <li key={`${item.productId}-${idx}`}>
              <span>
                {item.quantity} × {item.name} (
                {[item.color, item.size, item.thickness, item.firmness].filter(Boolean).join(" · ")}
                )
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
        <Link
          href={`/orders/track?orderId=${encodeURIComponent(order.id)}`}
          className="button button-outline full-width"
        >
          <PackageSearch size={14} /> Track shipment
        </Link>
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            try {
              await downloadOrderInvoice(order, storeName, supportEmail);
            } catch (error) {
              console.error(error);
              useCommerceStore
                .getState()
                .setToast("Unable to generate invoice PDF. Please try again.");
            }
          }}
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
