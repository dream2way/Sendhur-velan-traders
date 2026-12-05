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
  const suffix = crypto.randomInt(1000, 9999);
  return `SVT-2026-${suffix}`;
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
): Promise<Record<string, unknown>> {
  const intentRef = db.collection("payment_intents").doc(razorpayOrderId);

  return db.runTransaction(async (tx) => {
    const intentSnap = await tx.get(intentRef);
    if (!intentSnap.exists) {
      throw new Error("PAYMENT_INTENT_NOT_FOUND");
    }

    const intent = intentSnap.data() as PaymentIntentDoc;
    const orderRef = db.collection("orders").doc(intent.orderId);
    const existingOrderSnap = await tx.get(orderRef);

    // Idempotent return if already verified by either browser callback or webhook.
    if (intent.status === "verified" && existingOrderSnap.exists) {
      return { ...(existingOrderSnap.data() as Record<string, unknown>), id: existingOrderSnap.id };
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
    if (couponRef && couponSnap?.exists) {
      const couponData = couponSnap.data() as { uses?: number; limit?: number };
      const uses = Number(couponData.uses ?? 0);
      const limit = Number(couponData.limit ?? 0);
      if (uses < limit) {
        tx.update(couponRef, { uses: uses + 1 });
      }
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
      status: "Confirmed",
      paymentStatus: "Paid",
      razorpayOrderId,
      razorpayPaymentId,
      createdAt: formatCreatedAtIst(),
      createdAtServer: FieldValue.serverTimestamp(),
    };

    tx.set(orderRef, finalOrder);
    tx.update(intentRef, {
      status: "verified",
      razorpayPaymentId,
      verifiedAt: FieldValue.serverTimestamp(),
    });

    return finalOrder;
  });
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

  const items = Array.isArray(reqBody.items) ? reqBody.items : [];
  if (items.length === 0) {
    return { statusCode: 400, body: { error: "Cart is empty." } };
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

  if (!customerName || !customerEmail || !mobile || !/^\d{6}$/.test(pin) || !city || !state) {
    return { statusCode: 400, body: { error: "Missing or invalid customer delivery details." } };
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
    return { statusCode: 403, body: { error: "New orders are temporarily paused." } };
  }

  const hiddenCatalogSet = new Set(
    (settingsData.hiddenCatalogs ?? []).map((name) => name.trim().toLowerCase()).filter(Boolean),
  );
  const deliverySetupEnabled = settingsData.deliverySetupEnabled !== false;
  const freeDeliveryThreshold =
    typeof settingsData.freeDeliveryThreshold === "number"
      ? settingsData.freeDeliveryThreshold
      : 10000;

  // Compute authoritative line item prices from Firestore product documents
  const lineItems: PaymentIntentDoc["orderPayload"]["lineItems"] = [];
  let subtotal = 0;

  for (const rawItem of items) {
    const qty = Math.max(1, Math.min(20, Math.round(Number(rawItem.quantity || 1))));
    const productSnap = await db.collection("products").doc(rawItem.productId).get();
    if (!productSnap.exists) {
      return {
        statusCode: 400,
        body: {
          error: `Product "${rawItem.productId}" is not seeded in Firestore yet.`,
          code: "PRODUCT_NOT_SEEDED",
        },
      };
    }

    const product = { ...(productSnap.data() as ProductPricingDoc), id: productSnap.id };
    const categoryHidden =
      typeof product.category === "string" &&
      hiddenCatalogSet.has(product.category.trim().toLowerCase());
    if (product.hidden === true || categoryHidden) {
      return { statusCode: 409, body: { error: `${product.name} is currently unavailable.` } };
    }
    if (product.stock === "Out of stock") {
      return { statusCode: 409, body: { error: `${product.name} is currently out of stock.` } };
    }
    if (
      product.stock === "In stock" &&
      typeof product.stockCount === "number" &&
      product.stockCount < qty
    ) {
      return {
        statusCode: 409,
        body: { error: `Only ${product.stockCount} unit(s) of ${product.name} remain in stock.` },
      };
    }

    const pricing = computeServerVariantPrice(
      product,
      rawItem.size,
      rawItem.thickness,
      extractCustomDimensions(rawItem.size),
    );
    subtotal += pricing.price * qty;
    lineItems.push({
      productId: product.id,
      sku: pricing.sku,
      name: product.name,
      size: rawItem.size,
      thickness: rawItem.thickness,
      firmness: rawItem.firmness,
      quantity: qty,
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
    const couponSnap = await db
      .collection("coupons")
      .where("code", "==", code)
      .limit(1)
      .get();

    if (!couponSnap.empty) {
      const cDoc = couponSnap.docs[0];
      const coupon = cDoc.data() as {
        code: string;
        discount: number;
        active: boolean;
        uses: number;
        limit: number;
      };
      if (coupon.active && coupon.uses < coupon.limit) {
        couponCode = coupon.code;
        couponId = cDoc.id;
        discountAmount = Math.round(subtotal * (coupon.discount / 100));
      }
    }
  }

  const afterCoupon = Math.max(0, subtotal - discountAmount);
  const paymentDiscount = reqBody.payment === "upi" ? Math.round(afterCoupon * 0.02) : 0;
  const qualifiesFreeDelivery = subtotal >= freeDeliveryThreshold;
  const deliveryFee =
    !deliverySetupEnabled || subtotal === 0 || qualifiesFreeDelivery
      ? 0
      : reqBody.delivery === "white-glove"
        ? 499
        : 299;
  const payable = Math.max(1, afterCoupon - paymentDiscount + deliveryFee);
  const amountPaise = payable * 100;

  if (amountPaise < 100) {
    return { statusCode: 400, body: { error: "Order amount must be at least 100 paise (₹1)." } };
  }

  const orderId = generateOrderId();
  const razorpay = new Razorpay({ key_id: creds.keyId, key_secret: creds.keySecret });
  let rzpOrder: { id: string };
  try {
    rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: orderId,
      notes: {
        storeOrderId: orderId,
        customerEmail,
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

  const itemCount = lineItems
    .filter((i) => i.unitPrice > 0)
    .reduce((sum, i) => sum + i.quantity, 0);

  const addressSummary = [house, street, landmark, `${city}, ${state} - ${pin}`]
    .filter(Boolean)
    .join(", ");

  const intentDoc: PaymentIntentDoc = {
    razorpayOrderId: rzpOrder.id,
    orderId,
    amountPaise,
    payable,
    status: "created",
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

  await db.collection("payment_intents").doc(rzpOrder.id).set({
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
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
          process.env.WHATSAPP_ACCESS_TOKEN?.trim(),
      );
      res.status(200).json({
        ok: true,
        razorpayConfigured: Boolean(creds),
        smtpConfigured,
        whatsappConfigured,
      });
      return;
    }

    if (req.method === "POST" && (path === "/api/payments/create-order" || path === "/payments/create-order")) {
      const result = await handleCreateOrder((req.body ?? {}) as CreateOrderRequestBody);
      res.status(result.statusCode).json(result.body);
      return;
    }

    if (req.method === "POST" && (path === "/api/payments/verify-order" || path === "/payments/verify-order")) {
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

      const order = await finalizeVerifiedOrder(razorpayOrderId, razorpayPaymentId);
      res.status(200).json({ ok: true, order });
      return;
    }

    if (req.method === "POST" && (path === "/api/payments/webhook" || path === "/payments/webhook")) {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
      const signature = req.header("x-razorpay-signature") ?? "";
      if (!webhookSecret || !signature) {
        res.status(400).json({ error: "Missing webhook secret or signature." });
        return;
      }

      const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(req.rawBody)
        .digest("hex");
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
        await finalizeVerifiedOrder(entity.order_id, entity.id);
      } else if (event.event === "payment.failed" && entity?.order_id) {
        await db.collection("payment_intents").doc(entity.order_id).set(
          { status: "failed", updatedAt: FieldValue.serverTimestamp() },
          { merge: true },
        );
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

  const data = snap.data() as Parameters<typeof sendOrderConfirmationEmail>[0] & { id?: string };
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
    await snap.ref.set(
      { emailStatus: "failed", emailError: result.error },
      { merge: true },
    );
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
  };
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
    await snap.ref.set(
      { whatsappStatus: "failed", whatsappError: result.error },
      { merge: true },
    );
  }
});

/**
 * Automatically restores product inventory in Firestore when an order transitions to Cancelled.
 */
export const onOrderCancelledRestoreStock = onDocumentUpdated("orders/{orderId}", async (event) => {
  const before = event.data?.before.data() as { status?: string } | undefined;
  const after = event.data?.after.data() as
    | {
        status?: string;
        lineItems?: Array<{ productId?: string; quantity?: number; unitPrice?: number }>;
      }
    | undefined;

  if (!before || !after) return;
  if (before.status === "Cancelled" || after.status !== "Cancelled") return;

  const lineItems = (after.lineItems ?? []).filter(
    (item) =>
      item.productId &&
      item.productId !== "complimentary-protector" &&
      Number(item.unitPrice ?? 0) > 0 &&
      Number(item.quantity ?? 0) > 0,
  );
  if (lineItems.length === 0) return;

  const qtyByProduct = new Map<string, number>();
  for (const item of lineItems) {
    const pid = item.productId as string;
    qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + Number(item.quantity ?? 0));
  }

  await db.runTransaction(async (tx) => {
    const refs = Array.from(qtyByProduct.keys()).map((pid) => db.collection("products").doc(pid));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

    for (const snap of snaps) {
      if (!snap.exists) continue;
      const data = snap.data() as ProductPricingDoc;
      if (data.stock === "Made to order") continue;

      const qty = qtyByProduct.get(snap.id) ?? 0;
      if (qty <= 0) continue;

      const currentCount = typeof data.stockCount === "number" ? data.stockCount : 10;
      const nextCount = currentCount + qty;
      const nextStock = nextCount === 0 ? "Out of stock" : "In stock";
      tx.update(snap.ref, {
        stockCount: nextCount,
        stock: nextStock,
        "specifications.availability": nextStock,
      });
    }
  });

  logger.info("Restored stock for cancelled order", {
    orderId: event.params.orderId,
    restoredProducts: Array.from(qtyByProduct.entries()),
  });
});
