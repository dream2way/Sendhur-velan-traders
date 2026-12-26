import crypto from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { logger, setGlobalOptions } from "firebase-functions/v2";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onRequest } from "firebase-functions/v2/https";
import Razorpay from "razorpay";
import { sendOrderConfirmationEmail } from "./email";
import { sendOrderConfirmationWhatsApp } from "./whatsapp";
import {
  checkServerPincodeServiceability,
  computeServerVariantPrice,
  extractCustomDimensions,
  type ProductPricingDoc,
} from "./pricing";

setGlobalOptions({ region: "asia-south1" });

initializeApp();
const db = getFirestore();

type CheckoutCartItemInput = {
  productId: string;
  size: string;
  thickness: string;
  firmness: string;
  color?: string;
  quantity: number;
};

type CreateOrderRequestBody = {
  items?: CheckoutCartItemInput[];
  customer?: string;
  email?: string;
  mobile?: string;
  pin?: string;
  house?: string;
  street?: string;
  landmark?: string;
  city?: string;
  state?: string;
  delivery?: "white-glove" | "express";
  deliverySlot?: string;
  payment?: "upi" | "card" | "netbanking";
  paymentMethodLabel?: string;
  couponCode?: string;
};

type VerifyOrderRequestBody = {
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
};

type PaymentIntentDoc = {
  razorpayOrderId: string;
  orderId: string;
  amountPaise: number;
  payable: number;
  status: "created" | "verified" | "failed";
  failureReason?: string;
  conflictProductName?: string;
  couponId?: string;
  customerRecord: {
    id: string;
    name: string;
    email: string;
    total: number;
  };
  orderPayload: {
    id: string;
    customer: string;
    email: string;
    mobile: string;
    location: string;
    addressSummary: string;
    fulfillmentMethod: string;
    deliverySlot: string;
    paymentMethod: string;
    couponCode?: string;
    subtotal: number;
    discountAmount: number;
    paymentDiscount: number;
    deliveryFee: number;
    items: number;
    total: number;
    lineItems: Array<{
      productId: string;
      sku: string;
      name: string;
      size: string;
      thickness: string;
      firmness: string;
      color?: string;
      warranty?: string;
      quantity: number;
      unitPrice: number;
    }>;
  };
};

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, "utf8");
  const actual = Buffer.from(actualHex, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function generateOrderId(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `SVT-${year}-${suffix}`;
}

function isValidCustomDimensions(dims: string | undefined): boolean {
  if (!dims) return false;
  const match = dims.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  if (!match) return false;
  const length = Number(match[1]);
  const width = Number(match[2]);
  return length >= 24 && length <= 120 && width >= 24 && width <= 120;
}

function formatCreatedAtIst(): string {
  return new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function finalizeVerifiedOrder(
  razorpayOrderId: string,
  razorpayPaymentId: string,
): Promise<
  | { conflict: false; order: Record<string, unknown> }
  | {
      conflict: true;
      reason: "INSUFFICIENT_STOCK" | "COUPON_EXHAUSTED";
      productName: string;
      alreadyFailed?: boolean;
    }
> {
  const intentRef = db.collection("payment_intents").doc(razorpayOrderId);

  return db.runTransaction(async (tx) => {
    const intentSnap = await tx.get(intentRef);
    if (!intentSnap.exists) {
      throw new Error("PAYMENT_INTENT_NOT_FOUND");
    }

    const intent = intentSnap.data() as PaymentIntentDoc;
    let targetOrderId = intent.orderId;
    let orderRef = db.collection("orders").doc(targetOrderId);
    let existingOrderSnap = await tx.get(orderRef);

    // Idempotent return if already verified by either browser callback or webhook,
    // including if a delayed payment.failed webhook overwrote intent.status.
    if (existingOrderSnap.exists) {
      const existingData = existingOrderSnap.data() as Record<string, unknown>;
      if (intent.status === "verified" || existingData.razorpayOrderId === razorpayOrderId) {
        if (intent.status !== "verified") {
          tx.update(intentRef, {
            status: "verified",
            razorpayPaymentId,
            verifiedAt: FieldValue.serverTimestamp(),
          });
        }
        return { conflict: false, order: { ...existingData, id: existingOrderSnap.id } };
      }
      // Prevent overwriting an unrelated existing order in the rare event of an ID collision.
      let collisionGuard = 0;
      while (existingOrderSnap.exists && collisionGuard < 5) {
        targetOrderId = `${intent.orderId}-${crypto.randomInt(100, 999)}`;
        orderRef = db.collection("orders").doc(targetOrderId);
        existingOrderSnap = await tx.get(orderRef);
        collisionGuard += 1;
      }
    }

    if (
      intent.status === "failed" &&
      (intent.failureReason === "INSUFFICIENT_STOCK" || intent.failureReason === "COUPON_EXHAUSTED")
    ) {
      return {
        conflict: true,
        reason: intent.failureReason,
        productName: intent.conflictProductName || "An item",
        alreadyFailed: true,
      };
    }

    const productRefs = new Map<string, FirebaseFirestore.DocumentReference>();
    for (const line of intent.orderPayload.lineItems) {
      if (line.unitPrice <= 0) continue;
      if (!productRefs.has(line.productId)) {
        productRefs.set(line.productId, db.collection("products").doc(line.productId));
      }
    }

    const productSnapshots = new Map<string, FirebaseFirestore.DocumentSnapshot>();
    for (const [productId, ref] of productRefs.entries()) {
      productSnapshots.set(productId, await tx.get(ref));
    }

    const customerRef = db.collection("customers").doc(intent.customerRecord.id);
    const customerSnap = await tx.get(customerRef);
    const couponRef = intent.couponId ? db.collection("coupons").doc(intent.couponId) : null;
    const couponSnap = couponRef ? await tx.get(couponRef) : null;

    // Verify sufficient stock inside transaction before mutating anything to prevent overselling.
    for (const [productId, snap] of productSnapshots.entries()) {
      if (!snap.exists) continue;
      const data = snap.data() as ProductPricingDoc;
      if (data.stock === "Made to order") continue;

      const qty = intent.orderPayload.lineItems
        .filter((l) => l.productId === productId && l.unitPrice > 0)
        .reduce((sum, l) => sum + l.quantity, 0);
      if (qty <= 0) continue;

      const currentCount = typeof data.stockCount === "number" ? data.stockCount : 10;
      if (data.stock === "Out of stock" || currentCount < qty) {
        tx.update(intentRef, {
          status: "failed",
          failureReason: "INSUFFICIENT_STOCK",
          conflictProductName: data.name,
          razorpayPaymentId,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return {
          conflict: true,
          reason: "INSUFFICIENT_STOCK",
          productName: data.name,
          alreadyFailed: false,
        };
      }
    }

    // Validate coupon inside transaction before mutating stock or customer records.
    let couponUsesToSet: number | null = null;
    if (couponRef) {
      const couponData =
        (couponSnap?.data() as {
          code?: string;
          active?: boolean;
          uses?: number;
          limit?: number;
        }) ?? {};
      const uses = Number(couponData.uses ?? 0);
      const limit = Number(couponData.limit ?? 0);
      if (!couponSnap?.exists || couponData.active === false || uses >= limit) {
        const failedCode = couponData.code || intent.orderPayload.couponCode || "Applied coupon";
        tx.update(intentRef, {
          status: "failed",
          failureReason: "COUPON_EXHAUSTED",
          conflictProductName: failedCode,
          razorpayPaymentId,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return {
          conflict: true,
          reason: "COUPON_EXHAUSTED",
          productName: failedCode,
          alreadyFailed: false,
        };
      }
      couponUsesToSet = uses + 1;
    }

    // Decrement product stock atomically
    for (const [productId, snap] of productSnapshots.entries()) {
      if (!snap.exists) continue;
      const data = snap.data() as ProductPricingDoc;
      if (data.stock === "Made to order") continue;

      const qty = intent.orderPayload.lineItems
        .filter((l) => l.productId === productId && l.unitPrice > 0)
        .reduce((sum, l) => sum + l.quantity, 0);
      if (qty <= 0) continue;

      const currentCount = typeof data.stockCount === "number" ? data.stockCount : 10;
      const nextCount = Math.max(0, currentCount - qty);
      const nextStock = nextCount === 0 ? "Out of stock" : "In stock";
      tx.update(snap.ref, {
        stockCount: nextCount,
        stock: nextStock,
        "specifications.availability": nextStock,
      });
    }

    // Increment coupon usage atomically
    if (couponRef && couponUsesToSet !== null) {
      tx.update(couponRef, { uses: couponUsesToSet });
    }

    // Upsert customer ledger
    if (customerSnap.exists) {
      const existing = customerSnap.data() as { orders?: number; spent?: number };
      const nextOrders = Number(existing.orders ?? 0) + 1;
      const nextSpent = Number(existing.spent ?? 0) + intent.customerRecord.total;
      const segment = nextSpent >= 50000 ? "Royal" : nextOrders >= 2 ? "Returning" : "New";
      tx.set(
        customerRef,
        {
          id: intent.customerRecord.id,
          name: intent.customerRecord.name,
          email: intent.customerRecord.email,
          orders: nextOrders,
          spent: nextSpent,
          segment,
        },
        { merge: true },
      );
    } else {
      const segment = intent.customerRecord.total >= 50000 ? "Royal" : "New";
      tx.set(customerRef, {
        id: intent.customerRecord.id,
        name: intent.customerRecord.name,
        email: intent.customerRecord.email,
        orders: 1,
        spent: intent.customerRecord.total,
        segment,
      });
    }

    const finalOrder = {
      ...intent.orderPayload,
      id: targetOrderId,
      status: "Confirmed",
      paymentStatus: "Paid",
      razorpayOrderId,
      razorpayPaymentId,
      createdAt: formatCreatedAtIst(),
      createdAtServer: FieldValue.serverTimestamp(),
    };

    tx.set(orderRef, finalOrder);
    tx.update(intentRef, {
      orderId: targetOrderId,
      status: "verified",
      razorpayPaymentId,
      verifiedAt: FieldValue.serverTimestamp(),
    });

    return { conflict: false, order: finalOrder };
  });
}

async function initiateAutoRefund(
  creds: { keyId: string; keySecret: string },
  razorpayOrderId: string,
  razorpayPaymentId: string,
) {
  try {
    const razorpay = new Razorpay({ key_id: creds.keyId, key_secret: creds.keySecret });
    const refund = await razorpay.payments.refund(razorpayPaymentId, {
      notes: { reason: "insufficient_stock_race", razorpayOrderId },
    });
    await db.collection("payment_intents").doc(razorpayOrderId).set(
      {
        refundStatus: "refunded",
        refundId: refund.id,
        refundedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    logger.error("Automatic stock-conflict refund failed; manual review required", {
      razorpayOrderId,
      razorpayPaymentId,
      err,
    });
    await db
      .collection("payment_intents")
      .doc(razorpayOrderId)
      .set(
        {
          refundStatus: "manual_review",
          refundError: err instanceof Error ? err.message : String(err),
        },
        { merge: true },
      );
  }
}

async function prepareValidatedOrder(reqBody: CreateOrderRequestBody): Promise<
  | { ok: false; statusCode: number; body: Record<string, unknown> }
  | {
      ok: true;
      orderId: string;
      amountPaise: number;
      payable: number;
      couponId?: string;
      customerRecord: PaymentIntentDoc["customerRecord"];
      orderPayload: PaymentIntentDoc["orderPayload"];
    }
> {
  const items = Array.isArray(reqBody.items) ? reqBody.items : [];
  if (items.length === 0) {
    return { ok: false, statusCode: 400, body: { error: "Cart is empty." } };
  }

  const customerName = reqBody.customer?.trim() ?? "";
  const customerEmail = reqBody.email?.trim().toLowerCase() ?? "";
  const mobile = reqBody.mobile?.trim() ?? "";
  const pin = reqBody.pin?.trim() ?? "";
  const house = reqBody.house?.trim() ?? "";
  const street = reqBody.street?.trim() ?? "";
  const city = reqBody.city?.trim() ?? "";
  const state = reqBody.state?.trim() ?? "";
  const landmark = reqBody.landmark?.trim() ?? "";

  if (
    !customerName ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ||
    !/^[0-9+ -]{8,16}$/.test(mobile) ||
    !house ||
    !street ||
    !city ||
    !state
  ) {
    return {
      ok: false,
      statusCode: 400,
      body: { error: "Missing or invalid customer delivery details." },
    };
  }

  const pinStatus = checkServerPincodeServiceability(pin);
  if (!pinStatus.valid) {
    return {
      ok: false,
      statusCode: 400,
      body: { error: "Enter a valid six-digit Indian PIN code (e.g. 600001)." },
    };
  }
  if (!pinStatus.serviceable) {
    return {
      ok: false,
      statusCode: 400,
      body: {
        error: `PIN ${pin} requires concierge freight confirmation. Please contact Sleep Concierge before ordering.`,
      },
    };
  }

  const settingsSnap = await db.collection("settings").doc("store").get();
  const settingsData = settingsSnap.exists
    ? (settingsSnap.data() as {
        ordersEnabled?: boolean;
        freeDeliveryThreshold?: number;
        deliverySetupEnabled?: boolean;
        hiddenCatalogs?: string[];
      })
    : {};

  if (settingsData.ordersEnabled === false) {
    return { ok: false, statusCode: 403, body: { error: "New orders are temporarily paused." } };
  }

  const hiddenCatalogSet = new Set(
    (settingsData.hiddenCatalogs ?? []).map((name) => name.trim().toLowerCase()).filter(Boolean),
  );
  const deliverySetupEnabled = settingsData.deliverySetupEnabled !== false;
  const freeDeliveryThreshold =
    typeof settingsData.freeDeliveryThreshold === "number"
      ? settingsData.freeDeliveryThreshold
      : 10000;

  const normalizedItems: Array<{
    productId: string;
    size: string;
    thickness: string;
    firmness: string;
    color?: string;
    quantity: number;
  }> = [];
  const requestedQtyByProduct = new Map<string, number>();

  for (const rawItem of items) {
    const productId = typeof rawItem?.productId === "string" ? rawItem.productId.trim() : "";
    const size = typeof rawItem?.size === "string" ? rawItem.size.trim() : "";
    const thickness = typeof rawItem?.thickness === "string" ? rawItem.thickness.trim() : "";
    const firmness = typeof rawItem?.firmness === "string" ? rawItem.firmness.trim() : "";
    const color =
      typeof rawItem?.color === "string" && rawItem.color.trim()
        ? rawItem.color.trim().slice(0, 60)
        : undefined;
    if (!productId || productId.includes("/") || !size || !thickness || !firmness) {
      return { ok: false, statusCode: 400, body: { error: "Invalid cart item configuration." } };
    }
    const rawQty = rawItem?.quantity === undefined ? 1 : Number(rawItem.quantity);
    if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > 20) {
      return {
        ok: false,
        statusCode: 400,
        body: { error: "Item quantity must be between 1 and 20." },
      };
    }
    const qty = Math.round(rawQty);
    normalizedItems.push({
      productId,
      size,
      thickness,
      firmness,
      ...(color ? { color } : {}),
      quantity: qty,
    });
    requestedQtyByProduct.set(productId, (requestedQtyByProduct.get(productId) ?? 0) + qty);
  }

  const productDocs = new Map<string, ProductPricingDoc>();
  for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
    const productSnap = await db.collection("products").doc(productId).get();
    if (!productSnap.exists) {
      return {
        ok: false,
        statusCode: 400,
        body: {
          error: `Product "${productId}" is not seeded in Firestore yet.`,
          code: "PRODUCT_NOT_SEEDED",
        },
      };
    }
    const product = { ...(productSnap.data() as ProductPricingDoc), id: productSnap.id };
    const categoryHidden =
      typeof product.category === "string" &&
      hiddenCatalogSet.has(product.category.trim().toLowerCase());
    if (product.hidden === true || categoryHidden) {
      return {
        ok: false,
        statusCode: 409,
        body: { error: `${product.name} is currently unavailable.` },
      };
    }
    if (product.stock === "Out of stock") {
      return {
        ok: false,
        statusCode: 409,
        body: { error: `${product.name} is currently out of stock.` },
      };
    }
    if (product.stock === "In stock") {
      const availableCount = typeof product.stockCount === "number" ? product.stockCount : 10;
      if (availableCount < totalQty) {
        return {
          ok: false,
          statusCode: 409,
          body: { error: `Only ${availableCount} unit(s) of ${product.name} remain in stock.` },
        };
      }
    }
    productDocs.set(productId, product);
  }

  const lineItems: PaymentIntentDoc["orderPayload"]["lineItems"] = [];
  let subtotal = 0;

  for (const item of normalizedItems) {
    const product = productDocs.get(item.productId)!;
    const cleanSize = item.size.startsWith("Custom") ? "Custom Bespoke" : item.size;
    if (
      Array.isArray(product.sizes) &&
      product.sizes.length > 0 &&
      !product.sizes.includes(cleanSize)
    ) {
      return {
        ok: false,
        statusCode: 400,
        body: { error: `Selected size "${item.size}" is not valid for ${product.name}.` },
      };
    }
    const customDims = extractCustomDimensions(item.size);
    if (item.size.startsWith("Custom") && !isValidCustomDimensions(customDims)) {
      return {
        ok: false,
        statusCode: 400,
        body: { error: `Enter valid custom dimensions (24–120 in) for ${product.name}.` },
      };
    }
    if (
      Array.isArray(product.thicknesses) &&
      product.thicknesses.length > 0 &&
      !product.thicknesses.includes(item.thickness)
    ) {
      return {
        ok: false,
        statusCode: 400,
        body: { error: `Selected thickness "${item.thickness}" is not valid for ${product.name}.` },
      };
    }
    if (
      Array.isArray(product.firmness) &&
      product.firmness.length > 0 &&
      !product.firmness.includes(item.firmness)
    ) {
      return {
        ok: false,
        statusCode: 400,
        body: { error: `Selected firmness "${item.firmness}" is not valid for ${product.name}.` },
      };
    }

    const pricing = computeServerVariantPrice(product, item.size, item.thickness, customDims);
    subtotal += pricing.price * item.quantity;
    lineItems.push({
      productId: product.id,
      sku: pricing.sku,
      name: product.name,
      size: item.size,
      thickness: item.thickness,
      firmness: item.firmness,
      ...(item.color ? { color: item.color } : {}),
      ...(typeof product.warranty === "string" && product.warranty.trim()
        ? { warranty: product.warranty.trim() }
        : {}),
      quantity: item.quantity,
      unitPrice: pricing.price,
    });
  }

  if (subtotal >= 10000) {
    lineItems.push({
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

  let discountAmount = 0;
  let couponCode: string | undefined;
  let couponId: string | undefined;

  if (reqBody.couponCode?.trim()) {
    const code = reqBody.couponCode.trim().toUpperCase();
    const couponSnap = await db.collection("coupons").where("code", "==", code).limit(1).get();

    if (couponSnap.empty) {
      return { ok: false, statusCode: 400, body: { error: `Coupon "${code}" is not valid.` } };
    }

    const cDoc = couponSnap.docs[0];
    const coupon = cDoc.data() as {
      code: string;
      discount: number;
      active: boolean;
      uses: number;
      limit: number;
    };
    if (!coupon.active) {
      return {
        ok: false,
        statusCode: 409,
        body: { error: `Coupon ${coupon.code} is currently paused.` },
      };
    }
    if (coupon.uses >= coupon.limit) {
      return {
        ok: false,
        statusCode: 409,
        body: { error: `Coupon ${coupon.code} has reached its maximum redemption limit.` },
      };
    }
    couponCode = coupon.code;
    couponId = cDoc.id;
    discountAmount = Math.round(subtotal * (coupon.discount / 100));
  }

  const afterCoupon = Math.max(0, subtotal - discountAmount);
  const paymentDiscount = 0;
  const qualifiesFreeDelivery = subtotal >= freeDeliveryThreshold;
  const deliveryFee =
    !deliverySetupEnabled || subtotal === 0 || qualifiesFreeDelivery
      ? 0
      : reqBody.delivery === "express"
        ? 299
        : 499;
  const payable = Math.max(1, afterCoupon - paymentDiscount + deliveryFee);
  const amountPaise = payable * 100;

  if (amountPaise < 100) {
    return {
      ok: false,
      statusCode: 400,
      body: { error: "Order amount must be at least 100 paise (₹1)." },
    };
  }

  let orderId = generateOrderId();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await db.collection("orders").doc(orderId).get();
    if (!existing.exists) break;
    orderId = generateOrderId();
  }

  const itemCount = lineItems
    .filter((i) => i.unitPrice > 0)
    .reduce((sum, i) => sum + i.quantity, 0);

  const addressSummary = [house, street, landmark, `${city}, ${state} - ${pin}`]
    .filter(Boolean)
    .join(", ");

  return {
    ok: true,
    orderId,
    amountPaise,
    payable,
    ...(couponId ? { couponId } : {}),
    customerRecord: {
      id: `customer-${customerEmail.replace(/[^a-z0-9]/g, "_")}`,
      name: customerName,
      email: customerEmail,
      total: payable,
    },
    orderPayload: {
      id: orderId,
      customer: customerName,
      email: customerEmail,
      mobile,
      location: `${city}, ${state}`,
      addressSummary,
      fulfillmentMethod: !deliverySetupEnabled
        ? "Standard Scheduled Delivery"
        : reqBody.delivery === "express"
          ? "Express Doorstep Freight"
          : "White-Glove Scheduled Delivery",
      deliverySlot: reqBody.deliverySlot?.trim() || "Morning (09:00–13:00)",
      paymentMethod: reqBody.paymentMethodLabel?.trim() || "Razorpay Online Checkout",
      ...(couponCode ? { couponCode } : {}),
      subtotal,
      discountAmount,
      paymentDiscount,
      deliveryFee,
      items: itemCount,
      total: payable,
      lineItems,
    },
  };
}

async function handleCreateOrder(reqBody: CreateOrderRequestBody) {
  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      statusCode: 503,
      body: {
        error: "Razorpay credentials are not configured on the server yet.",
        code: "RAZORPAY_NOT_CONFIGURED",
      },
    };
  }

  const prepared = await prepareValidatedOrder(reqBody);
  if (!prepared.ok) {
    return { statusCode: prepared.statusCode, body: prepared.body };
  }

  const { orderId, amountPaise, payable, couponId, customerRecord, orderPayload } = prepared;
  const razorpay = new Razorpay({ key_id: creds.keyId, key_secret: creds.keySecret });
  let rzpOrder: { id: string };
  try {
    rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: orderId,
      notes: {
        storeOrderId: orderId,
        customerEmail: orderPayload.email,
      },
    });
  } catch (err: unknown) {
    const rzpErr = err as { statusCode?: number; error?: { description?: string } };
    const status = rzpErr?.statusCode === 401 ? 401 : 500;
    const message =
      rzpErr?.error?.description ||
      (err instanceof Error ? err.message : "Failed to create Razorpay order.");
    return { statusCode: status, body: { error: message } };
  }

  const intentDoc: PaymentIntentDoc = {
    razorpayOrderId: rzpOrder.id,
    orderId,
    amountPaise,
    payable,
    status: "created",
    ...(couponId ? { couponId } : {}),
    customerRecord,
    orderPayload,
  };

  await db
    .collection("payment_intents")
    .doc(rzpOrder.id)
    .set({
      ...intentDoc,
      createdAt: FieldValue.serverTimestamp(),
    });

  return {
    statusCode: 200,
    body: {
      keyId: creds.keyId,
      razorpayOrderId: rzpOrder.id,
      orderId,
      amount: amountPaise,
      currency: "INR",
      payable,
    },
  };
}

async function handleHandoverOrder(reqBody: CreateOrderRequestBody) {
  if (getRazorpayCredentials()) {
    return {
      statusCode: 403,
      body: { error: "Online Razorpay checkout is enabled; use /api/payments/create-order." },
    };
  }

  const prepared = await prepareValidatedOrder(reqBody);
  if (!prepared.ok) {
    return { statusCode: prepared.statusCode, body: prepared.body };
  }

  const { orderId, couponId, customerRecord, orderPayload } = prepared;

  const finalOrder = await db.runTransaction(async (tx) => {
    let targetOrderId = orderId;
    let orderRef = db.collection("orders").doc(targetOrderId);
    let existingSnap = await tx.get(orderRef);
    let collisionGuard = 0;
    while (existingSnap.exists && collisionGuard < 5) {
      targetOrderId = `${orderId}-${crypto.randomInt(100, 999)}`;
      orderRef = db.collection("orders").doc(targetOrderId);
      existingSnap = await tx.get(orderRef);
      collisionGuard += 1;
    }

    const productRefs = new Map<string, FirebaseFirestore.DocumentReference>();
    for (const line of orderPayload.lineItems) {
      if (line.unitPrice <= 0) continue;
      if (!productRefs.has(line.productId)) {
        productRefs.set(line.productId, db.collection("products").doc(line.productId));
      }
    }

    const productSnapshots = new Map<string, FirebaseFirestore.DocumentSnapshot>();
    for (const [productId, ref] of productRefs.entries()) {
      productSnapshots.set(productId, await tx.get(ref));
    }

    const customerRef = db.collection("customers").doc(customerRecord.id);
    const customerSnap = await tx.get(customerRef);
    const couponRef = couponId ? db.collection("coupons").doc(couponId) : null;
    const couponSnap = couponRef ? await tx.get(couponRef) : null;

    for (const [productId, snap] of productSnapshots.entries()) {
      if (!snap.exists) continue;
      const data = snap.data() as ProductPricingDoc;
      if (data.stock === "Made to order") continue;

      const qty = orderPayload.lineItems
        .filter((l) => l.productId === productId && l.unitPrice > 0)
        .reduce((sum, l) => sum + l.quantity, 0);
      if (qty <= 0) continue;

      const currentCount = typeof data.stockCount === "number" ? data.stockCount : 10;
      if (data.stock === "Out of stock" || currentCount < qty) {
        throw new Error(`INSUFFICIENT_STOCK:${data.name}`);
      }
      const nextCount = Math.max(0, currentCount - qty);
      const nextStock = nextCount === 0 ? "Out of stock" : "In stock";
      tx.update(snap.ref, {
        stockCount: nextCount,
        stock: nextStock,
        "specifications.availability": nextStock,
      });
    }

    if (couponRef) {
      const couponData =
        (couponSnap?.data() as {
          code?: string;
          active?: boolean;
          uses?: number;
          limit?: number;
        }) ?? {};
      const uses = Number(couponData.uses ?? 0);
      const limit = Number(couponData.limit ?? 0);
      if (!couponSnap?.exists || couponData.active === false || uses >= limit) {
        throw new Error(`COUPON_EXHAUSTED:${couponData.code ?? ""}`);
      }
      tx.update(couponRef, { uses: uses + 1 });
    }

    if (customerSnap.exists) {
      const existing = customerSnap.data() as { orders?: number; spent?: number };
      const nextOrders = Number(existing.orders ?? 0) + 1;
      const nextSpent = Number(existing.spent ?? 0) + customerRecord.total;
      const segment = nextSpent >= 50000 ? "Royal" : nextOrders >= 2 ? "Returning" : "New";
      tx.set(
        customerRef,
        {
          id: customerRecord.id,
          name: customerRecord.name,
          email: customerRecord.email,
          orders: nextOrders,
          spent: nextSpent,
          segment,
        },
        { merge: true },
      );
    } else {
      const segment = customerRecord.total >= 50000 ? "Royal" : "New";
      tx.set(customerRef, {
        id: customerRecord.id,
        name: customerRecord.name,
        email: customerRecord.email,
        orders: 1,
        spent: customerRecord.total,
        segment,
      });
    }

    const record = {
      ...orderPayload,
      id: targetOrderId,
      status: "Confirmed",
      paymentStatus: "Handover",
      createdAt: formatCreatedAtIst(),
      createdAtServer: FieldValue.serverTimestamp(),
    };
    tx.set(orderRef, record);
    return record;
  });

  return { statusCode: 200, body: { ok: true, order: finalOrder } };
}

/**
 * Unified HTTP API endpoint mounted at /api/** via Firebase Hosting rewrites.
 */
export const api = onRequest({ cors: true }, async (req, res) => {
  const path = req.path.replace(/\/+$/, "") || "/";

  try {
    if (req.method === "GET" && (path === "/api/health" || path === "/health")) {
      const creds = getRazorpayCredentials();
      const smtpConfigured = Boolean(
        process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim(),
      );
      const whatsappConfigured = Boolean(
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() && process.env.WHATSAPP_ACCESS_TOKEN?.trim(),
      );
      res.status(200).json({
        ok: true,
        razorpayConfigured: Boolean(creds),
        smtpConfigured,
        whatsappConfigured,
      });
      return;
    }

    if (
      req.method === "POST" &&
      (path === "/api/payments/create-order" || path === "/payments/create-order")
    ) {
      const result = await handleCreateOrder((req.body ?? {}) as CreateOrderRequestBody);
      res.status(result.statusCode).json(result.body);
      return;
    }

    if (req.method === "POST" && (path === "/api/orders/handover" || path === "/orders/handover")) {
      try {
        const result = await handleHandoverOrder((req.body ?? {}) as CreateOrderRequestBody);
        res.status(result.statusCode).json(result.body);
      } catch (handoverErr) {
        if (handoverErr instanceof Error && handoverErr.message.startsWith("INSUFFICIENT_STOCK:")) {
          const itemName = handoverErr.message.slice("INSUFFICIENT_STOCK:".length);
          res.status(409).json({ error: `${itemName} does not have enough stock remaining.` });
          return;
        }
        if (handoverErr instanceof Error && handoverErr.message.startsWith("COUPON_EXHAUSTED:")) {
          const code = handoverErr.message.slice("COUPON_EXHAUSTED:".length);
          res.status(409).json({
            error: code
              ? `Coupon ${code} is no longer available or reached its redemption limit.`
              : "Applied coupon is no longer available.",
          });
          return;
        }
        throw handoverErr;
      }
      return;
    }

    if (
      req.method === "POST" &&
      (path === "/api/payments/verify-order" || path === "/payments/verify-order")
    ) {
      const creds = getRazorpayCredentials();
      if (!creds) {
        res.status(503).json({ error: "Razorpay credentials not configured." });
        return;
      }

      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = (req.body ??
        {}) as VerifyOrderRequestBody;

      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        res.status(400).json({ error: "Missing Razorpay verification parameters." });
        return;
      }

      const expectedSignature = crypto
        .createHmac("sha256", creds.keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      if (!timingSafeHexEqual(expectedSignature, razorpaySignature)) {
        res.status(400).json({ error: "Invalid Razorpay payment signature." });
        return;
      }

      try {
        const result = await finalizeVerifiedOrder(razorpayOrderId, razorpayPaymentId);
        if (result.conflict) {
          if (!result.alreadyFailed) {
            await initiateAutoRefund(creds, razorpayOrderId, razorpayPaymentId);
          }
          res.status(409).json({
            error:
              result.reason === "COUPON_EXHAUSTED"
                ? `Coupon ${result.productName} was exhausted before payment settled. An automatic refund has been initiated.`
                : `${result.productName} just sold out before payment settled. An automatic refund has been initiated.`,
          });
          return;
        }
        res.status(200).json({ ok: true, order: result.order });
      } catch (verifyErr) {
        if (verifyErr instanceof Error && verifyErr.message === "PAYMENT_INTENT_NOT_FOUND") {
          res.status(404).json({ error: "Payment order record was not found." });
          return;
        }
        throw verifyErr;
      }
      return;
    }

    if (req.method === "GET" && (path === "/api/orders/track" || path === "/orders/track")) {
      const orderId = String(req.query.orderId ?? "")
        .trim()
        .toUpperCase();
      if (!orderId || orderId.includes("/")) {
        res.status(400).json({ error: "Valid orderId query parameter is required." });
        return;
      }
      const orderSnap = await db.collection("orders").doc(orderId).get();
      if (!orderSnap.exists) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      const d = orderSnap.data() as Record<string, unknown>;
      const rawCustomer = String(d.customer ?? "Valued Guest").trim();
      const firstName = rawCustomer.split(/\s+/)[0] || "Valued Guest";
      res.status(200).json({
        order: {
          id: orderSnap.id,
          customer: firstName,
          location: d.location,
          fulfillmentMethod: d.fulfillmentMethod,
          deliverySlot: d.deliverySlot,
          paymentMethod: d.paymentMethod,
          couponCode: d.couponCode,
          subtotal: d.subtotal,
          discountAmount: d.discountAmount,
          paymentDiscount: d.paymentDiscount,
          deliveryFee: d.deliveryFee,
          items: d.items,
          total: d.total,
          status: d.status,
          createdAt: d.createdAt,
          lineItems: d.lineItems,
        },
      });
      return;
    }

    if (
      req.method === "POST" &&
      (path === "/api/payments/webhook" || path === "/payments/webhook")
    ) {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
      const signature = req.header("x-razorpay-signature") ?? "";
      if (!webhookSecret || !signature || !req.rawBody) {
        res.status(400).json({ error: "Missing webhook secret, body, or signature." });
        return;
      }

      const expected = crypto.createHmac("sha256", webhookSecret).update(req.rawBody).digest("hex");
      if (!timingSafeHexEqual(expected, signature)) {
        res.status(401).json({ error: "Invalid webhook signature." });
        return;
      }

      const event = req.body as {
        event?: string;
        payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
      };
      const entity = event?.payload?.payment?.entity;

      if (event.event === "payment.captured" && entity?.order_id && entity?.id) {
        try {
          const result = await finalizeVerifiedOrder(entity.order_id, entity.id);
          if (result.conflict && !result.alreadyFailed) {
            const creds = getRazorpayCredentials();
            if (creds) {
              await initiateAutoRefund(creds, entity.order_id, entity.id);
            }
          }
        } catch (webhookErr) {
          if (webhookErr instanceof Error && webhookErr.message === "PAYMENT_INTENT_NOT_FOUND") {
            logger.info("Ignoring webhook for unknown payment intent", {
              razorpayOrderId: entity.order_id,
            });
            res.status(200).json({ received: true, ignored: "intent_not_found" });
            return;
          }
          throw webhookErr;
        }
      } else if (event.event === "payment.failed" && entity?.order_id) {
        const failedOrderId = entity.order_id;
        await db.runTransaction(async (tx) => {
          const ref = db.collection("payment_intents").doc(failedOrderId);
          const snap = await tx.get(ref);
          const current = snap.data() as { status?: string } | undefined;
          if (current?.status === "verified") return;
          tx.set(
            ref,
            { status: "failed", updatedAt: FieldValue.serverTimestamp() },
            { merge: true },
          );
        });
      }

      res.status(200).json({ received: true });
      return;
    }

    res.status(404).json({ error: `Route not found: ${req.method} ${path}` });
  } catch (err) {
    logger.error("API error", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Internal server error",
    });
  }
});

/**
 * Automatically sends an order confirmation email whenever a new order document is created.
 */
export const onOrderCreatedSendEmail = onDocumentCreated("orders/{orderId}", async (event) => {
  const snap = event.data;
  if (!snap) return;

  const data = snap.data() as Parameters<typeof sendOrderConfirmationEmail>[0] & {
    id?: string;
    emailStatus?: string;
  };
  if (data.emailStatus === "sent") return;
  const result = await sendOrderConfirmationEmail({
    ...data,
    id: data.id ?? event.params.orderId,
  });

  if (result.status === "sent") {
    logger.info("Sent order confirmation email", {
      orderId: event.params.orderId,
      messageId: result.messageId,
    });
    await snap.ref.set(
      { emailStatus: "sent", emailSentAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  } else if (result.status === "skipped_unconfigured") {
    logger.info("SMTP not configured; skipping order confirmation email", {
      orderId: event.params.orderId,
    });
    await snap.ref.set({ emailStatus: "skipped_unconfigured" }, { merge: true });
  } else {
    logger.warn("Failed to send order confirmation email", {
      orderId: event.params.orderId,
      error: result.error,
    });
    await snap.ref.set({ emailStatus: "failed", emailError: result.error }, { merge: true });
  }
});

/**
 * Automatically sends a WhatsApp order confirmation template whenever a new order document is created.
 */
export const onOrderCreatedSendWhatsApp = onDocumentCreated("orders/{orderId}", async (event) => {
  const snap = event.data;
  if (!snap) return;

  const data = snap.data() as {
    id?: string;
    customer?: string;
    mobile?: string;
    total?: number;
    whatsappStatus?: string;
  };
  if (data.whatsappStatus === "sent") return;
  const result = await sendOrderConfirmationWhatsApp({
    id: data.id ?? event.params.orderId,
    customer: data.customer,
    mobile: data.mobile,
    total: Number(data.total ?? 0),
  });

  if (result.status === "sent") {
    logger.info("Sent order confirmation WhatsApp", {
      orderId: event.params.orderId,
      messageId: result.messageId,
    });
    await snap.ref.set(
      {
        whatsappStatus: "sent",
        whatsappMessageId: result.messageId,
        whatsappSentAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  } else if (
    result.status === "skipped_unconfigured" ||
    result.status === "skipped_invalid_phone"
  ) {
    logger.info("Skipping WhatsApp order confirmation", {
      orderId: event.params.orderId,
      reason: result.status,
    });
    await snap.ref.set({ whatsappStatus: result.status }, { merge: true });
  } else {
    logger.warn("Failed to send order confirmation WhatsApp", {
      orderId: event.params.orderId,
      error: result.error,
    });
    await snap.ref.set({ whatsappStatus: "failed", whatsappError: result.error }, { merge: true });
  }
});

/**
 * Automatically restores product inventory when an order transitions to Cancelled,
 * and re-deducts it if a Cancelled order is reopened, preventing double-restoration.
 */
export const onOrderCancelledRestoreStock = onDocumentUpdated("orders/{orderId}", async (event) => {
  const before = event.data?.before.data() as
    { status?: string; stockRestored?: boolean } | undefined;
  const after = event.data?.after.data() as
    | {
        status?: string;
        stockRestored?: boolean;
        lineItems?: Array<{ productId?: string; quantity?: number; unitPrice?: number }>;
      }
    | undefined;

  if (!before || !after) return;

  const shouldRestore =
    before.status !== "Cancelled" && after.status === "Cancelled" && after.stockRestored !== true;
  const shouldRededuct =
    before.status === "Cancelled" && after.status !== "Cancelled" && after.stockRestored === true;

  if (!shouldRestore && !shouldRededuct) return;

  const direction = shouldRestore ? 1 : -1;
  const lineItems = (after.lineItems ?? []).filter(
    (item) =>
      item.productId &&
      item.productId !== "complimentary-protector" &&
      Number(item.unitPrice ?? 0) > 0 &&
      Number(item.quantity ?? 0) > 0,
  );

  const qtyByProduct = new Map<string, number>();
  for (const item of lineItems) {
    const pid = item.productId as string;
    qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + Number(item.quantity ?? 0));
  }

  let insufficientForReopen: string | null = null;

  await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(event.data!.after.ref);
    const currentOrder = orderSnap.data() as
      { status?: string; stockRestored?: boolean } | undefined;
    const liveShouldRestore =
      currentOrder?.status === "Cancelled" && currentOrder?.stockRestored !== true;
    const liveShouldRededuct =
      currentOrder?.status !== "Cancelled" && currentOrder?.stockRestored === true;
    if (shouldRestore && !liveShouldRestore) return;
    if (shouldRededuct && !liveShouldRededuct) return;

    if (qtyByProduct.size > 0) {
      const refs = Array.from(qtyByProduct.keys()).map((pid) => db.collection("products").doc(pid));
      const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

      if (shouldRededuct) {
        for (const snap of snaps) {
          if (!snap.exists) continue;
          const data = snap.data() as ProductPricingDoc;
          if (data.stock === "Made to order") continue;

          const qty = qtyByProduct.get(snap.id) ?? 0;
          const currentCount = typeof data.stockCount === "number" ? data.stockCount : 10;
          if (qty > 0 && (data.stock === "Out of stock" || currentCount < qty)) {
            insufficientForReopen = data.name;
            tx.update(event.data!.after.ref, { status: "Cancelled", stockRestored: true });
            return;
          }
        }
      }

      for (const snap of snaps) {
        if (!snap.exists) continue;
        const data = snap.data() as ProductPricingDoc;
        if (data.stock === "Made to order") continue;

        const qty = qtyByProduct.get(snap.id) ?? 0;
        if (qty <= 0) continue;

        const currentCount = typeof data.stockCount === "number" ? data.stockCount : 10;
        const nextCount = Math.max(0, currentCount + direction * qty);
        const nextStock = nextCount === 0 ? "Out of stock" : "In stock";
        tx.update(snap.ref, {
          stockCount: nextCount,
          stock: nextStock,
          "specifications.availability": nextStock,
        });
      }
    }

    tx.update(event.data!.after.ref, { stockRestored: shouldRestore });
  });

  if (insufficientForReopen) {
    logger.warn("Reverted reopening cancelled order due to insufficient stock", {
      orderId: event.params.orderId,
      product: insufficientForReopen,
    });
    return;
  }

  logger.info(
    shouldRestore ? "Restored stock for cancelled order" : "Re-deducted stock for reopened order",
    {
      orderId: event.params.orderId,
      products: Array.from(qtyByProduct.entries()),
    },
  );
});
