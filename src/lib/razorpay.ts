import type { AdminOrder } from "@/store/admin-store";

export const razorpayKeyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ?? "";
export const isRazorpayConfigured = Boolean(razorpayKeyId);

export type RazorpayCheckoutItem = {
  productId: string;
  size: string;
  thickness: string;
  firmness: string;
  color?: string;
  quantity: number;
};

export type CreateServerOrderPayload = {
  items: RazorpayCheckoutItem[];
  customer: string;
  email: string;
  mobile: string;
  pin: string;
  house: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  delivery: "white-glove" | "express";
  deliverySlot: string;
  payment: "upi" | "card" | "netbanking";
  paymentMethodLabel: string;
  couponCode?: string;
};

export type CreateServerOrderResponse = {
  keyId: string;
  razorpayOrderId: string;
  orderId: string;
  amount: number;
  currency: string;
  payable: number;
};

export type RazorpayPaymentSuccessPayload = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
  handler: (response: RazorpayPaymentSuccessPayload) => void | Promise<void>;
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
      on: (event: string, handler: (err: { error?: { description?: string } }) => void) => void;
    };
  }
}

let scriptPromise: Promise<boolean> | null = null;

/**
 * Dynamically loads Razorpay Checkout script once in the browser.
 */
export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      const loaded = Boolean(window.Razorpay);
      if (!loaded) scriptPromise = null;
      resolve(loaded);
    };
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Requests a server-validated Razorpay order from the Firebase Cloud Function API.
 */
export async function createRazorpayServerOrder(
  payload: CreateServerOrderPayload,
): Promise<CreateServerOrderResponse> {
  const res = await fetch("/api/payments/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Partial<CreateServerOrderResponse> & { error?: string };
  if (!res.ok || !data.razorpayOrderId || !data.keyId) {
    throw new Error(data.error || "Unable to initialize Razorpay payment order.");
  }
  return data as CreateServerOrderResponse;
}

/**
 * Verifies Razorpay HMAC signature on the server and records the confirmed order in Firestore.
 */
export async function verifyRazorpayServerOrder(
  payload: RazorpayPaymentSuccessPayload,
): Promise<AdminOrder> {
  const res = await fetch("/api/payments/verify-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      razorpayOrderId: payload.razorpay_order_id,
      razorpayPaymentId: payload.razorpay_payment_id,
      razorpaySignature: payload.razorpay_signature,
    }),
  });
  const data = (await res.json()) as { ok?: boolean; order?: AdminOrder; error?: string };
  if (!res.ok || !data.ok || !data.order) {
    throw new Error(data.error || "Payment signature verification failed.");
  }
  return data.order;
}

/**
 * Submits a server-validated handover order when Razorpay is not configured in Firebase mode.
 */
export async function createHandoverServerOrder(
  payload: CreateServerOrderPayload,
): Promise<AdminOrder> {
  const res = await fetch("/api/orders/handover", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { ok?: boolean; order?: AdminOrder; error?: string };
  if (!res.ok || !data.ok || !data.order) {
    throw new Error(data.error || "Unable to place handover order on the server.");
  }
  return data.order;
}
