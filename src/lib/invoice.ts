import { formatPrice, type Product } from "@/data/products";
import { SITE_PHONE_PRIMARY, SITE_PHONE_SECONDARY } from "@/lib/site";
import type { AdminOrder } from "@/store/admin-store";
import { useProductStore } from "@/store/product-store";

function formatPdfPrice(amount: number): string {
  return formatPrice(amount).replaceAll("₹", "Rs. ");
}

function formatWarrantyNote(raw?: string): string {
  const clean = raw?.trim() ?? "";
  if (!clean) return "";
  return /warranty/i.test(clean) ? clean : `Warranty: ${clean}`;
}

/**
 * Generates an A4 Tax Invoice PDF document for an order using jsPDF and jspdf-autotable.
 */
export async function buildOrderInvoicePdf(
  order: AdminOrder,
  storeName: string,
  supportEmail: string,
  products: Product[] = useProductStore.getState().products,
) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const subtotal = order.subtotal ?? order.total;
  const discount = order.discountAmount ?? 0;
  const paymentDiscount = order.paymentDiscount ?? 0;
  const delivery = order.deliveryFee ?? 0;
  const taxable = Math.round(order.total / 1.18);
  const gst = order.total - taxable;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 36;
  const contentWidth = pageWidth - marginX * 2;

  // Burgundy brand banner
  doc.setFillColor(101, 10, 25);
  doc.rect(0, 0, pageWidth, 84, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(storeName, marginX, 32);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Luxury Sleep Systems · Coimbatore & Chennai Atelier", marginX, 49);
  doc.text(
    `Support: ${supportEmail} · ${SITE_PHONE_PRIMARY} · ${SITE_PHONE_SECONDARY}`,
    marginX,
    63,
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(
    order.status === "Cancelled" ? "CANCELLED INVOICE" : "TAX INVOICE",
    pageWidth - marginX,
    30,
    {
      align: "right",
    },
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Order ID: ${order.id}`, pageWidth - marginX, 46, { align: "right" });
  doc.text(`Status: ${order.status}`, pageWidth - marginX, 59, { align: "right" });
  doc.text(`Date: ${order.createdAt}`, pageWidth - marginX, 72, { align: "right" });

  // Billed & Shipped To
  let cursorY = 108;
  doc.setTextColor(101, 10, 25);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Billed & Shipped To:", marginX, cursorY);

  cursorY += 15;
  doc.setTextColor(53, 21, 27);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(order.customer, marginX, cursorY);

  cursorY += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(107, 83, 87);
  const addressLines = doc.splitTextToSize(
    order.addressSummary || order.location,
    contentWidth,
  ) as string[];
  doc.text(addressLines, marginX, cursorY);
  cursorY += addressLines.length * 13;

  const contactParts = [
    order.mobile ? `Phone: ${order.mobile}` : "",
    order.email ? `Email: ${order.email}` : "",
  ].filter(Boolean);
  if (contactParts.length > 0) {
    doc.text(contactParts.join("  ·  "), marginX, cursorY);
    cursorY += 14;
  }

  // Line items table
  const warrantyByProductId = new Map<string, string>();
  for (const product of products) {
    const w = product.warranty?.trim();
    if (w) warrantyByProductId.set(product.id, w);
  }

  const itemRows: Array<Array<string | number>> = order.lineItems?.length
    ? order.lineItems.map((item) => {
        const meta = [item.sku || "", item.color || "", item.size, item.thickness, item.firmness]
          .filter(Boolean)
          .join(" · ");
        const warrantyNote = formatWarrantyNote(
          item.warranty || warrantyByProductId.get(item.productId),
        );
        const description = [item.name, meta, warrantyNote].filter(Boolean).join("\n");
        return [
          description,
          item.quantity,
          item.unitPrice === 0 ? "Complimentary" : formatPdfPrice(item.unitPrice),
          item.unitPrice === 0 ? "Free" : formatPdfPrice(item.unitPrice * item.quantity),
        ];
      })
    : [
        [
          `Sleep System Order (${order.items} item${order.items !== 1 ? "s" : ""})`,
          order.items,
          "-",
          formatPdfPrice(order.total),
        ],
      ];

  autoTable(doc, {
    startY: cursorY + 8,
    head: [["Item Description", "Qty", "Unit Price", "Amount"]],
    body: itemRows,
    styles: {
      fontSize: 9,
      cellPadding: 7,
      textColor: [53, 21, 27],
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [101, 10, 25],
      textColor: 255,
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: [255, 248, 246] },
    columnStyles: {
      1: { halign: "center", cellWidth: 46 },
      2: { halign: "right", cellWidth: 96 },
      3: { halign: "right", cellWidth: 96 },
    },
    margin: { left: marginX, right: marginX },
  });

  const itemsEndY =
    (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 80;

  // Totals breakdown table (right-aligned)
  const totalsRows: Array<[string, string]> = [["Subtotal", formatPdfPrice(subtotal)]];
  if (discount > 0) {
    totalsRows.push([
      `Coupon (${order.couponCode || "Privilege"})`,
      `-${formatPdfPrice(discount)}`,
    ]);
  }
  if (paymentDiscount > 0) {
    totalsRows.push(["Instant UPI Rebate (2%)", `-${formatPdfPrice(paymentDiscount)}`]);
  }
  totalsRows.push(["Delivery", delivery === 0 ? "Complimentary" : formatPdfPrice(delivery)]);
  totalsRows.push(["Taxable Value (Excl. 18% GST)", formatPdfPrice(taxable)]);
  totalsRows.push(["Included GST (18%)", formatPdfPrice(gst)]);
  totalsRows.push(["Total Payable", formatPdfPrice(order.total)]);

  const totalsWidth = 265;
  const totalsLeft = pageWidth - marginX - totalsWidth;

  autoTable(doc, {
    startY: itemsEndY + 14,
    body: totalsRows,
    theme: "plain",
    styles: {
      fontSize: 9,
      cellPadding: 4.5,
      textColor: [53, 21, 27],
    },
    columnStyles: {
      0: { cellWidth: 165, textColor: [107, 83, 87] },
      1: { cellWidth: 100, halign: "right", fontStyle: "bold" },
    },
    didParseCell(data) {
      if (data.row.index === totalsRows.length - 1) {
        data.cell.styles.fillColor = [255, 244, 240];
        data.cell.styles.textColor = [101, 10, 25];
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fontSize = 10.5;
      }
    },
    margin: { left: totalsLeft, right: marginX },
  });

  const totalsEndY =
    (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? itemsEndY + 130;

  // Payment & Fulfillment note
  const paymentSummary = [
    `Payment Mode: ${order.paymentMethod || "Online"}${order.paymentStatus ? ` (${order.paymentStatus})` : ""}`,
    order.razorpayPaymentId ? `Ref: ${order.razorpayPaymentId}` : "",
    `Fulfillment: ${order.fulfillmentMethod || "White-Glove Delivery"}`,
    order.deliverySlot ? `Slot: ${order.deliverySlot}` : "",
  ]
    .filter(Boolean)
    .join("  ·  ");

  let noteY = totalsEndY + 22;
  if (noteY > pageHeight - 44) {
    doc.addPage();
    noteY = 38;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(107, 83, 87);
  const noteLines = doc.splitTextToSize(paymentSummary, contentWidth) as string[];
  doc.text(noteLines, marginX, noteY);

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(128, 109, 109);
    doc.text(`${storeName} · Computer-generated Tax Invoice`, marginX, pageHeight - 18);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 18, {
      align: "right",
    });
  }

  return doc;
}

/**
 * Generates and downloads a PDF Tax Invoice (`<orderId>-invoice.pdf`) for the given order.
 */
export async function downloadOrderInvoice(
  order: AdminOrder,
  storeName: string,
  supportEmail: string,
): Promise<void> {
  const doc = await buildOrderInvoicePdf(order, storeName, supportEmail);
  doc.save(`${order.id}-invoice.pdf`);
}
