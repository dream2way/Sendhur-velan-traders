export type WhatsAppOrderPayload = {
  id: string;
  customer?: string;
  mobile?: string;
  total: number;
};

export type WhatsAppSendResult =
  | { status: "sent"; messageId: string }
  | { status: "skipped_unconfigured" }
  | { status: "skipped_invalid_phone" }
  | { status: "failed"; error: string };

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function sanitizeParam(value: string, fallback: string): string {
  const cleaned = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {5,}/g, "    ")
    .trim();
  return cleaned || fallback;
}

/**
 * Normalizes a customer mobile number into E.164 digits without '+' (defaults 10-digit numbers to India +91).
 */
export function normalizeWhatsAppRecipient(mobile?: string): string | null {
  const digits = (mobile ?? "").replace(/\D/g, "");
  if (!digits) return null;

  if (digits.length === 10) {
    return digits.startsWith("0") ? null : `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return null;
}

/**
 * Sends an approved Meta WhatsApp Cloud API utility template notification for a confirmed order.
 */
export async function sendOrderConfirmationWhatsApp(
  order: WhatsAppOrderPayload,
): Promise<WhatsAppSendResult> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!phoneNumberId || !accessToken) {
    return { status: "skipped_unconfigured" };
  }

  const recipient = normalizeWhatsAppRecipient(order.mobile);
  if (!recipient) {
    return { status: "skipped_invalid_phone" };
  }

  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || "order_confirmed";
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "en";
  const graphVersion = process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v25.0";
  const siteUrl = (process.env.SITE_URL?.trim() || "https://senthurvelantraders.com").replace(
    /\/+$/,
    "",
  );
  const trackingUrl = `${siteUrl}/orders/track?orderId=${encodeURIComponent(order.id)}`;

  const payload = {
    messaging_product: "whatsapp",
    to: recipient,
    type: "template",
    template: {
      name: templateName,
      language: { code: templateLang },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: sanitizeParam(order.customer ?? "", "Valued Customer") },
            { type: "text", text: sanitizeParam(order.id, "ORDER") },
            { type: "text", text: formatInr(order.total) },
            { type: "text", text: trackingUrl },
          ],
        },
      ],
    },
  };

  try {
    const response = await fetch(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!response.ok) {
      const msg = data.error?.message || `HTTP ${response.status}`;
      return {
        status: "failed",
        error: data.error?.code ? `(#${data.error.code}) ${msg}` : msg,
      };
    }

    const messageId = data.messages?.[0]?.id ?? "accepted";
    return { status: "sent", messageId };
  } catch (err) {
    return {
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
