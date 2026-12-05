import type { AdminOrder } from "@/store/admin-store";
import { formatPrice } from "@/data/products";

export function downloadOrderInvoice(order: AdminOrder, storeName: string, supportEmail: string) {
  const subtotal = order.subtotal ?? order.total;
  const discount = order.discountAmount ?? 0;
  const paymentDiscount = order.paymentDiscount ?? 0;
  const delivery = order.deliveryFee ?? 0;
  const taxable = Math.round(order.total / 1.18);
  const gst = order.total - taxable;

  const linesHtml = order.lineItems?.length
    ? order.lineItems
        .map(
          (item) => `
          <tr>
            <td><strong>${item.name}</strong><br/><small>${item.sku ? `${item.sku} · ` : ""}${item.size} · ${item.thickness} · ${item.firmness}</small></td>
            <td>${item.quantity}</td>
            <td>${item.unitPrice === 0 ? "Complimentary" : formatPrice(item.unitPrice)}</td>
            <td>${item.unitPrice === 0 ? "Free" : formatPrice(item.unitPrice * item.quantity)}</td>
          </tr>`,
        )
        .join("")
    : `<tr><td>Sleep System Order (${order.items} item${order.items > 1 ? "s" : ""})</td><td>${order.items}</td><td>-</td><td>${formatPrice(order.total)}</td></tr>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Tax Invoice ${order.id} - ${storeName}</title>
<style>
  body { font-family: Georgia, serif; color: #35151b; max-width: 780px; margin: 40px auto; padding: 24px; border: 1px solid #e9d7d5; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #650a19; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { color: #650a19; margin: 0; font-size: 24px; }
  small, p { font-family: Arial, sans-serif; font-size: 12px; color: #6b5357; }
  table { width: 100%; border-collapse: collapse; margin: 24px 0; font-family: Arial, sans-serif; font-size: 13px; }
  th { text-align: left; border-bottom: 1px solid #650a19; padding: 10px 8px; color: #650a19; text-transform: uppercase; font-size: 11px; }
  td { padding: 10px 8px; border-bottom: 1px solid #efe0de; }
  .totals { width: 320px; margin-left: auto; font-family: Arial, sans-serif; font-size: 13px; }
  .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
  .totals .grand { font-weight: bold; font-size: 16px; color: #650a19; border-top: 2px solid #650a19; margin-top: 8px; padding-top: 8px; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${storeName}</h1>
      <p>Luxury Sleep Systems · Coimbatore & Chennai Atelier<br/>Support: ${supportEmail} · +91 98840 47459 · +91 8072 542 772</p>
    </div>
    <div style="text-align:right">
      <strong>TAX INVOICE</strong>
      <p>Order ID: <b>${order.id}</b><br/>Status: ${order.status}<br/>Date: ${order.createdAt}</p>
    </div>
  </header>
  <p><strong>Billed & Shipped To:</strong><br/>${order.customer}<br/>${order.addressSummary || order.location}<br/>${order.mobile ? `Phone: ${order.mobile}` : ""} ${order.email ? `· ${order.email}` : ""}</p>
  <table>
    <thead><tr><th>Item Description</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead>
    <tbody>${linesHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${formatPrice(subtotal)}</span></div>
    ${discount > 0 ? `<div><span>Coupon (${order.couponCode || "Privilege"})</span><span>-${formatPrice(discount)}</span></div>` : ""}
    ${paymentDiscount > 0 ? `<div><span>Instant UPI Rebate (2%)</span><span>-${formatPrice(paymentDiscount)}</span></div>` : ""}
    <div><span>Delivery</span><span>${delivery === 0 ? "Complimentary" : formatPrice(delivery)}</span></div>
    <div><span>Taxable Value (Excl. 18% GST)</span><span>${formatPrice(taxable)}</span></div>
    <div><span>Included GST (18%)</span><span>${formatPrice(gst)}</span></div>
    <div class="grand"><span>Total Payable</span><span>${formatPrice(order.total)}</span></div>
  </div>
  <p style="margin-top:32px">Payment Mode: ${order.paymentMethod || "Online"}${order.paymentStatus ? ` (${order.paymentStatus})` : ""}${order.razorpayPaymentId ? ` · Ref: ${order.razorpayPaymentId}` : ""} · Fulfillment: ${order.fulfillmentMethod || "White-Glove Delivery"}${order.deliverySlot ? ` · Slot: ${order.deliverySlot}` : ""}</p>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${order.id}-invoice.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
