import nodemailer from "nodemailer";

export type OrderEmailLineItem = {
  sku?: string;
  name: string;
  size: string;
  thickness: string;
  firmness: string;
  warranty?: string;
  quantity: number;
  unitPrice: number;
};

export type OrderEmailPayload = {
  id: string;
  customer: string;
  email?: string;
  mobile?: string;
  location: string;
  addressSummary?: string;
  fulfillmentMethod?: string;
  deliverySlot?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  razorpayPaymentId?: string;
  couponCode?: string;
  subtotal?: number;
  discountAmount?: number;
  paymentDiscount?: number;
  deliveryFee?: number;
  total: number;
  lineItems?: OrderEmailLineItem[];
};

export type EmailSendResult =
  | { status: "sent"; messageId: string }
  | { status: "skipped_unconfigured" }
  | { status: "failed"; error: string };

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Sends a branded order confirmation email via SMTP when configured; otherwise skips cleanly.
 */
export async function sendOrderConfirmationEmail(
  order: OrderEmailPayload,
): Promise<EmailSendResult> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const recipient = order.email?.trim();

  if (!host || !user || !pass || !recipient) {
    return { status: "skipped_unconfigured" };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const from = process.env.SMTP_FROM?.trim() || `Sendhur Velan Traders <${user}>`;
  const adminCopy = process.env.ADMIN_NOTIFY_EMAIL?.trim();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const siteUrl = (process.env.SITE_URL?.trim() || "https://senthurvelantraders.com").replace(
    /\/+$/,
    "",
  );
  const trackingUrl = `${siteUrl}/orders/track?orderId=${encodeURIComponent(order.id)}`;

  const items = order.lineItems ?? [];
  const itemRowsHtml = items
    .map((item) => {
      const warrantyClean = item.warranty?.trim();
      const warrantyLine = warrantyClean
        ? `<br/><span style="color:#650a19;font-size:11px;font-weight:600;">${escapeHtml(/warranty/i.test(warrantyClean) ? warrantyClean : `Warranty: ${warrantyClean}`)}</span>`
        : "";
      return `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #f0e4e1;">
            <strong>${escapeHtml(item.name)}</strong><br/>
            <span style="color:#6d5659;font-size:12px;">
              ${item.sku ? `${escapeHtml(item.sku)} · ` : ""}${escapeHtml(item.size)} · ${escapeHtml(item.thickness)} · ${escapeHtml(item.firmness)}
            </span>${warrantyLine}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #f0e4e1;text-align:center;">${item.quantity}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #f0e4e1;text-align:right;">
            ${item.unitPrice === 0 ? "Complimentary" : formatInr(item.unitPrice * item.quantity)}
          </td>
        </tr>`;
    })
    .join("");

  const itemsText = items
    .map(
      (item) =>
        `- ${item.quantity} x ${item.name} (${item.size}, ${item.thickness}, ${item.firmness}): ${
          item.unitPrice === 0 ? "Complimentary" : formatInr(item.unitPrice * item.quantity)
        }`,
    )
    .join("\n");

  const html = `
    <div style="font-family:Georgia,serif;max-width:640px;margin:0 auto;padding:24px;color:#35151b;background:#fffaf8;border:1px solid #eadad6;">
      <div style="border-bottom:2px solid #650a19;padding-bottom:16px;margin-bottom:20px;">
        <p style="margin:0;font-family:Arial,sans-serif;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#9f7a18;">
          Sendhur Velan Traders · Atelier Confirmation
        </p>
        <h1 style="margin:6px 0 0;font-size:24px;color:#650a19;">Order #${escapeHtml(order.id)} Confirmed</h1>
      </div>

      <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;">
        Dear ${escapeHtml(order.customer)},<br/>
        Thank you for choosing Sendhur Velan Traders. Your handcrafted sleep system order has been confirmed and queued for crafting.
      </p>

      <table style="width:100%;border-collapse:collapse;margin:20px 0;font-family:Arial,sans-serif;font-size:13px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:8px;border-bottom:1px solid #650a19;color:#650a19;">Sleep System</th>
            <th style="text-align:center;padding:8px;border-bottom:1px solid #650a19;color:#650a19;">Qty</th>
            <th style="text-align:right;padding:8px;border-bottom:1px solid #650a19;color:#650a19;">Amount</th>
          </tr>
        </thead>
        <tbody>${itemRowsHtml}</tbody>
      </table>

      <div style="font-family:Arial,sans-serif;font-size:13px;background:#fff;border:1px solid #eadad6;padding:14px;border-radius:6px;">
        <p style="margin:0 0 6px;"><strong>Total Payable:</strong> ${formatInr(order.total)} (Inclusive of 18% GST)</p>
        <p style="margin:0 0 6px;"><strong>Payment:</strong> ${escapeHtml(order.paymentMethod || "Confirmed")}${order.paymentStatus ? ` (${escapeHtml(order.paymentStatus)})` : ""}${order.razorpayPaymentId ? ` · Ref: ${escapeHtml(order.razorpayPaymentId)}` : ""}</p>
        <p style="margin:0 0 6px;"><strong>Fulfillment:</strong> ${escapeHtml(order.fulfillmentMethod || "White-Glove Scheduled Delivery")}${order.deliverySlot ? ` · ${escapeHtml(order.deliverySlot)}` : ""}</p>
        <p style="margin:0;"><strong>Delivery Address:</strong> ${escapeHtml(order.addressSummary || order.location)}</p>
      </div>

      <p style="font-family:Arial,sans-serif;font-size:12px;color:#6d5659;margin-top:20px;">
        Track your shipment anytime at ${escapeHtml(trackingUrl)}
      </p>
    </div>`;

  const text = [
    `Order #${order.id} Confirmed - Sendhur Velan Traders`,
    "",
    `Dear ${order.customer},`,
    "Your handcrafted sleep system order has been confirmed.",
    "",
    itemsText,
    "",
    `Total Payable: ${formatInr(order.total)} (18% GST included)`,
    `Payment: ${order.paymentMethod || "Confirmed"}${order.razorpayPaymentId ? ` (Ref: ${order.razorpayPaymentId})` : ""}`,
    `Delivery: ${order.fulfillmentMethod || "White-Glove Scheduled Delivery"} (${order.deliverySlot || "Scheduled"})`,
    `Address: ${order.addressSummary || order.location}`,
    `Track order: ${trackingUrl}`,
  ].join("\n");

  try {
    const info = await transporter.sendMail({
      from,
      to: recipient,
      bcc: adminCopy || undefined,
      subject: `Order Confirmed (#${order.id}) · Sendhur Velan Traders`,
      text,
      html,
    });
    return { status: "sent", messageId: info.messageId };
  } catch (err) {
    return {
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
