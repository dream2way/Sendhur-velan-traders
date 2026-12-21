import { type Product } from "@/data/products";
import { SITE_EMAIL, SITE_NAME, SITE_PHONE_PRIMARY, SITE_PHONE_SECONDARY } from "@/lib/site";
import type {
  AdminOrder,
  Coupon,
  Customer,
  Enquiry,
  ReturnRequest,
  Review,
} from "@/store/admin-store";

export type ReportFormat = "pdf" | "word" | "excel";

export type ReportSection = {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
};

export type ReportSummaryItem = {
  label: string;
  value: string | number;
};

export type ReportDocumentInput = {
  title: string;
  subtitle?: string;
  filenameBase: string;
  summary?: ReportSummaryItem[];
  sections: ReportSection[];
};

function todayStamp(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formattedTimestamp(): string {
  return new Date().toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

function formatPdfCell(value: string | number): string {
  return String(value ?? "").replaceAll("₹", "Rs. ");
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  const cleaned =
    name
      .replace(/[:\\/?*[\]]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 31) || "Sheet";

  let candidate = cleaned;
  let idx = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` ${idx}`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    idx += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function exportExcelReport(input: ReportDocumentInput) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  if (input.summary?.length) {
    const summaryRows: Array<Array<string | number>> = [
      [SITE_NAME, input.title],
      ["Generated", formattedTimestamp()],
      ["Support Contacts", `${SITE_PHONE_PRIMARY} / ${SITE_PHONE_SECONDARY}`],
      ["Official Email", SITE_EMAIL],
      [],
      ["Metric", "Value"],
      ...input.summary.map((item) => [item.label, item.value]),
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
    summarySheet["!cols"] = [{ wch: 32 }, { wch: 44 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, sanitizeSheetName("Summary", usedNames));
  }

  for (const section of input.sections) {
    const sheetRows: Array<Array<string | number>> = [
      section.headers,
      ...(section.rows.length ? section.rows : [["No records available for the selected filter."]]),
    ];
    const sheet = XLSX.utils.aoa_to_sheet(sheetRows);
    sheet["!cols"] = section.headers.map((header, colIdx) => {
      const longestCell = section.rows.reduce((max, row) => {
        const cellLen = String(row[colIdx] ?? "").length;
        return Math.max(max, cellLen);
      }, header.length);
      return { wch: Math.min(44, Math.max(12, longestCell + 3)) };
    });
    XLSX.utils.book_append_sheet(workbook, sheet, sanitizeSheetName(section.title, usedNames));
  }

  XLSX.writeFile(workbook, `${input.filenameBase}-${todayStamp()}.xlsx`);
}

async function exportPdfReport(input: ReportDocumentInput) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const maxColumns = Math.max(1, ...input.sections.map((section) => section.headers.length));
  const doc = new jsPDF({
    orientation: maxColumns > 6 ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 28;

  // Brand top header banner
  doc.setFillColor(101, 10, 25);
  doc.rect(0, 0, pageWidth, 68, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(formatPdfCell(`${SITE_NAME} — ${input.title}`), marginX, 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `Generated: ${formattedTimestamp()}  |  ${SITE_PHONE_PRIMARY} / ${SITE_PHONE_SECONDARY}  |  ${SITE_EMAIL}`,
    marginX,
    46,
  );
  if (input.subtitle) {
    doc.setFontSize(8);
    doc.text(formatPdfCell(input.subtitle), marginX, 59);
  }

  let cursorY = 86;

  if (input.summary?.length) {
    doc.setTextColor(101, 10, 25);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Executive Summary", marginX, cursorY);
    autoTable(doc, {
      startY: cursorY + 6,
      head: [["Key Metric", "Value"]],
      body: input.summary.map((item) => [formatPdfCell(item.label), formatPdfCell(item.value)]),
      styles: { fontSize: 8.5, cellPadding: 5, textColor: [53, 21, 27] },
      headStyles: { fillColor: [101, 10, 25], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [255, 248, 246] },
      margin: { left: marginX, right: marginX },
    });
    const lastY = (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    cursorY = (lastY ?? cursorY + 40) + 18;
  }

  for (const section of input.sections) {
    if (cursorY > pageHeight - 110) {
      doc.addPage();
      cursorY = 38;
    }

    doc.setTextColor(101, 10, 25);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(`${section.title} (${section.rows.length})`, marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 6,
      head: [section.headers.map(formatPdfCell)],
      body: section.rows.length
        ? section.rows.map((row) => row.map(formatPdfCell))
        : [[{ content: "No records found.", colSpan: section.headers.length }]],
      styles: {
        fontSize: maxColumns > 8 ? 7 : 8,
        cellPadding: 4,
        textColor: [53, 21, 27],
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [101, 10, 25],
        textColor: 255,
        fontStyle: "bold",
      },
      alternateRowStyles: { fillColor: [255, 248, 246] },
      margin: { left: marginX, right: marginX },
    });

    const lastY = (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    cursorY = (lastY ?? cursorY + 40) + 18;
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(128, 109, 109);
    doc.text(`${SITE_NAME} · Confidential Atelier Report`, marginX, pageHeight - 16);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 16, {
      align: "right",
    });
  }

  doc.save(`${input.filenameBase}-${todayStamp()}.pdf`);
}

async function exportWordReport(input: ReportDocumentInput) {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    PageOrientation,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

  const borderSpec = { style: BorderStyle.SINGLE, size: 4, color: "E4D2CF" };
  const cellBorders = {
    top: borderSpec,
    bottom: borderSpec,
    left: borderSpec,
    right: borderSpec,
  };

  function buildDocTable(headers: string[], rows: Array<Array<string | number>>) {
    const headerRow = new TableRow({
      tableHeader: true,
      children: headers.map(
        (text) =>
          new TableCell({
            shading: { fill: "650A19", type: ShadingType.CLEAR },
            borders: cellBorders,
            margins: { top: 90, bottom: 90, left: 100, right: 100 },
            children: [
              new Paragraph({
                children: [new TextRun({ text, bold: true, color: "FFFFFF", size: 18 })],
              }),
            ],
          }),
      ),
    });

    const bodyRows = (
      rows.length ? rows : [headers.map((_, idx) => (idx === 0 ? "No records found." : ""))]
    ).map(
      (row, rIdx) =>
        new TableRow({
          children: headers.map((_, colIdx) => {
            const value = String(row[colIdx] ?? "");
            return new TableCell({
              shading:
                rIdx % 2 === 1
                  ? { fill: "FFF8F6", type: ShadingType.CLEAR }
                  : { fill: "FFFFFF", type: ShadingType.CLEAR },
              borders: cellBorders,
              margins: { top: 75, bottom: 75, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: value, color: "35151B", size: 17 })],
                }),
              ],
            });
          }),
        }),
    );

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...bodyRows],
    });
  }

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: `${SITE_NAME} — ${input.title}`,
          bold: true,
          color: "650A19",
          size: 32,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: `Generated: ${formattedTimestamp()}  |  Phone: ${SITE_PHONE_PRIMARY} / ${SITE_PHONE_SECONDARY}  |  Email: ${SITE_EMAIL}`,
          color: "806D6D",
          size: 18,
        }),
      ],
    }),
  ];

  if (input.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 180 },
        children: [new TextRun({ text: input.subtitle, italics: true, color: "5B4044", size: 19 })],
      }),
    );
  }

  if (input.summary?.length) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 160, after: 100 },
        children: [
          new TextRun({ text: "Executive Summary", bold: true, color: "650A19", size: 24 }),
        ],
      }),
      buildDocTable(
        ["Key Metric", "Value"],
        input.summary.map((item) => [item.label, item.value]),
      ),
    );
  }

  for (const section of input.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({
            text: `${section.title} (${section.rows.length})`,
            bold: true,
            color: "650A19",
            size: 24,
          }),
        ],
      }),
      buildDocTable(section.headers, section.rows),
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 280 },
      children: [
        new TextRun({
          text: `${SITE_NAME} · Official Atelier Operations Export`,
          color: "806D6D",
          size: 16,
        }),
      ],
    }),
  );

  const maxColumns = Math.max(1, ...input.sections.map((section) => section.headers.length));

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: maxColumns > 6 ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${input.filenameBase}-${todayStamp()}.docx`);
}

export async function exportStructuredReport(format: ReportFormat, input: ReportDocumentInput) {
  if (format === "excel") {
    await exportExcelReport(input);
    return;
  }
  if (format === "word") {
    await exportWordReport(input);
    return;
  }
  await exportPdfReport(input);
}

// ---------- Domain Section Builders ----------

export function buildOrdersSection(orders: AdminOrder[], title = "Orders"): ReportSection {
  return {
    title,
    headers: [
      "Order ID",
      "Date",
      "Customer",
      "Mobile",
      "Email",
      "Location",
      "Items",
      "Payment",
      "Total (INR)",
      "Status",
    ],
    rows: orders.map((o) => [
      o.id,
      o.createdAt,
      o.customer,
      o.mobile ?? "",
      o.email ?? "",
      o.location,
      o.items,
      o.paymentMethod ?? "",
      o.total,
      o.status,
    ]),
  };
}

export function buildProductsSection(
  products: Product[],
  title = "Products & Catalog",
): ReportSection {
  return {
    title,
    headers: [
      "Product ID",
      "Name",
      "Catalog",
      "Visibility",
      "Price (INR)",
      "MRP (INR)",
      "Discount %",
      "Stock Status",
      "Stock Qty",
    ],
    rows: products.map((p) => [
      p.id,
      p.name,
      p.category,
      p.hidden ? "Hidden" : "Visible",
      p.price,
      p.originalPrice,
      p.discountPercentage,
      p.stock,
      p.stockCount ?? "-",
    ]),
  };
}

export function buildCustomersSection(customers: Customer[]): ReportSection {
  return {
    title: "Customers",
    headers: ["ID", "Name", "Email", "Orders", "Lifetime Value (INR)", "Segment"],
    rows: customers.map((c) => [c.id, c.name, c.email, c.orders, c.spent, c.segment]),
  };
}

export function buildReturnsSection(returns: ReturnRequest[]): ReportSection {
  return {
    title: "Returns & Exchanges",
    headers: ["ID", "Order ID", "Customer", "Email", "Type", "Reason", "Status", "Created"],
    rows: returns.map((r) => [
      r.id,
      r.orderId,
      r.customer,
      r.email,
      r.type,
      r.reason,
      r.status,
      r.createdAt,
    ]),
  };
}

export function buildEnquiriesSection(enquiries: Enquiry[]): ReportSection {
  return {
    title: "Concierge Enquiries",
    headers: ["ID", "Name", "Phone", "Email", "Topic", "Dimensions", "Notes", "Status", "Created"],
    rows: enquiries.map((e) => [
      e.id,
      e.name,
      e.phone,
      e.email,
      e.topic,
      e.dimensions,
      e.notes,
      e.status,
      e.createdAt,
    ]),
  };
}

export function buildReviewsSection(reviews: Review[]): ReportSection {
  return {
    title: "Customer Reviews",
    headers: ["Product", "Customer", "Rating", "Headline", "Comment", "Status", "Date"],
    rows: reviews.map((r) => [
      r.product,
      r.customer,
      `${r.rating}/5`,
      r.title,
      r.comment,
      r.approved ? "Approved" : "Pending",
      r.createdAt,
    ]),
  };
}

export function buildCouponsSection(coupons: Coupon[]): ReportSection {
  return {
    title: "Coupons",
    headers: ["Code", "Discount %", "Uses", "Usage Limit", "Status"],
    rows: coupons.map((c) => [c.code, c.discount, c.uses, c.limit, c.active ? "Active" : "Paused"]),
  };
}

export function buildSubscribersSection(subscribers: string[]): ReportSection {
  return {
    title: "Newsletter Subscribers",
    headers: ["#", "Email Address"],
    rows: subscribers.map((email, index) => [index + 1, email]),
  };
}

export function buildCompleteStoreReport(data: {
  orders: AdminOrder[];
  products: Product[];
  customers: Customer[];
  returns: ReturnRequest[];
  enquiries: Enquiry[];
  reviews: Review[];
  coupons: Coupon[];
  subscribers: string[];
}): ReportDocumentInput {
  const activeRevenue = data.orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + o.total, 0);
  const openOrders = data.orders.filter(
    (o) => !["Delivered", "Cancelled"].includes(o.status),
  ).length;
  const lowStock = data.products.filter(
    (p) => p.stock === "Out of stock" || (p.stock === "In stock" && (p.stockCount ?? 10) <= 5),
  ).length;

  return {
    title: "Complete Atelier Store Report",
    subtitle:
      "Consolidated snapshot of Orders, Catalog Inventory, Customers, Returns, Enquiries, Reviews, Coupons & Subscribers.",
    filenameBase: "svt-complete-store-report",
    summary: [
      { label: "Active Order Revenue", value: `₹${activeRevenue.toLocaleString("en-IN")}` },
      { label: "Total Orders (Open)", value: `${data.orders.length} (${openOrders} open)` },
      {
        label: "Products in Catalog (Low/Out)",
        value: `${data.products.length} (${lowStock} low stock)`,
      },
      { label: "Registered / Buying Customers", value: data.customers.length },
      { label: "Return & Exchange Requests", value: data.returns.length },
      { label: "Sleep Concierge Enquiries", value: data.enquiries.length },
      {
        label: "Reviews (Approved)",
        value: `${data.reviews.length} (${data.reviews.filter((r) => r.approved).length} live)`,
      },
      {
        label: "Active Coupons / Subscribers",
        value: `${data.coupons.filter((c) => c.active).length} active / ${data.subscribers.length} subscribers`,
      },
    ],
    sections: [
      buildOrdersSection(data.orders),
      buildProductsSection(data.products),
      buildCustomersSection(data.customers),
      buildReturnsSection(data.returns),
      buildEnquiriesSection(data.enquiries),
      buildReviewsSection(data.reviews),
      buildCouponsSection(data.coupons),
      buildSubscribersSection(data.subscribers),
    ],
  };
}
