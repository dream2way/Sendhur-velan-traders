import type { AdminOrder } from "@/store/admin-store";

function escapeCsvCell(value: string | number | undefined): string {
  const raw = String(value ?? "");
  const str = typeof value === "string" && /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | undefined>>,
) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportOrdersCsv(orders: AdminOrder[]) {
  downloadCsv(
    `svt-orders-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      "Order ID",
      "Date",
      "Customer",
      "Email",
      "Mobile",
      "Location",
      "Items",
      "Fulfillment",
      "Delivery Slot",
      "Payment",
      "Coupon",
      "Total (INR)",
      "Status",
    ],
    orders.map((o) => [
      o.id,
      o.createdAt,
      o.customer,
      o.email ?? "",
      o.mobile ?? "",
      o.location,
      o.items,
      o.fulfillmentMethod ?? "",
      o.deliverySlot ?? "",
      o.paymentMethod ?? "",
      o.couponCode ?? "",
      o.total,
      o.status,
    ]),
  );
}
