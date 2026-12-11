"use client";

import { AdminDashboard } from "@/components/admin/dashboard";
import { AdminShell } from "@/components/admin/admin-shell";
import { CustomerManager, OrderManager } from "@/components/admin/operations-manager";
import { ProductManager } from "@/components/admin/product-manager";
import { MarketingManager, ReviewManager, SettingsManager } from "@/components/admin/store-tools";

type AdminSection =
  "overview" | "products" | "orders" | "customers" | "marketing" | "reviews" | "settings";

const configuration: Record<AdminSection, { title: string; eyebrow: string }> = {
  overview: { title: "Welcome back, administrator.", eyebrow: "Sendhur Velan operations" },
  products: { title: "Products & inventory", eyebrow: "Catalog atelier" },
  orders: { title: "Orders & fulfilment", eyebrow: "White-glove logistics" },
  customers: { title: "Customer relationships", eyebrow: "Private client records" },
  marketing: { title: "Offers & coupons", eyebrow: "Private privileges" },
  reviews: { title: "Review moderation", eyebrow: "Customer feedback" },
  settings: { title: "Store settings", eyebrow: "Commerce configuration" },
};

export function AdminConsole({ section }: { section: AdminSection }) {
  const current = configuration[section];
  const content =
    section === "overview" ? (
      <AdminDashboard />
    ) : section === "products" ? (
      <ProductManager />
    ) : section === "orders" ? (
      <OrderManager />
    ) : section === "customers" ? (
      <CustomerManager />
    ) : section === "marketing" ? (
      <MarketingManager />
    ) : section === "reviews" ? (
      <ReviewManager />
    ) : (
      <SettingsManager />
    );
  return (
    <AdminShell title={current.title} eyebrow={current.eyebrow}>
      {content}
    </AdminShell>
  );
}
