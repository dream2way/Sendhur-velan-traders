"use client";

import {
  ArrowUpRight,
  BadgeIndianRupee,
  Box,
  PackageCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import Link from "next/link";
import { ReportExportBar } from "@/components/admin/report-export-bar";
import { formatPrice, isProductVisible } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { buildCompleteStoreReport } from "@/lib/report-export";
import { useAdminStore } from "@/store/admin-store";
import { useProductStore } from "@/store/product-store";

export function AdminDashboard() {
  const hydrated = useHydrated();
  const storeOrders = useAdminStore((state) => state.orders);
  const storeCustomers = useAdminStore((state) => state.customers);
  const storeCoupons = useAdminStore((state) => state.coupons);
  const storeReviews = useAdminStore((state) => state.reviews);
  const storeEnquiries = useAdminStore((state) => state.enquiries);
  const storeReturns = useAdminStore((state) => state.returns);
  const storeSubscribers = useAdminStore((state) => state.subscribers);
  const storeSettings = useAdminStore((state) => state.settings);
  const hiddenCatalogs = storeSettings.hiddenCatalogs ?? [];
  const storeProducts = useProductStore((state) => state.products);

  const orders = hydrated ? storeOrders : [];
  const customers = hydrated ? storeCustomers : [];
  const coupons = hydrated ? storeCoupons : [];
  const reviews = hydrated ? storeReviews : [];
  const enquiries = hydrated ? storeEnquiries : [];
  const returns = hydrated ? storeReturns : [];
  const subscribers = hydrated ? storeSubscribers : [];
  const activeBannerCount = hydrated
    ? (storeSettings.homeBanners ?? []).filter((b) => b.enabled && b.imageUrl.trim()).length
    : 0;
  const homeBannerLive =
    hydrated && Boolean(storeSettings.homeBannerEnabled) && activeBannerCount > 0;
  const allProducts = hydrated ? storeProducts : [];
  const products = allProducts.filter((p) => isProductVisible(p, hydrated ? hiddenCatalogs : []));

  const revenue = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((total, order) => total + order.total, 0);
  const pending = orders.filter((order) => !["Delivered", "Cancelled"].includes(order.status));
  const lowStockCount = products.filter(
    (p) => p.stock === "Out of stock" || (p.stock === "In stock" && (p.stockCount ?? 10) <= 5),
  ).length;
  const orderedStatuses = ["New", "Confirmed", "In production", "Out for delivery", "Delivered"];

  return (
    <div className="admin-content">
      <section className="admin-banner">
        <div>
          <span>Today’s atelier pulse</span>
          <h2>Everything at a glance.</h2>
          <p>
            Keep products, variant SKUs, orders, return requests, enquiries, and storefront settings
            in alignment.
          </p>
        </div>
        <Link href="/admin/products">
          Manage collection <ArrowUpRight size={16} />
        </Link>
      </section>

      <section className="admin-panel admin-export-panel">
        <div className="admin-panel-title" style={{ marginBottom: 0 }}>
          <div>
            <span>Complete Atelier Export</span>
            <h2>Download Full Store Report (All Modules)</h2>
          </div>
          <ReportExportBar
            buildReport={() =>
              buildCompleteStoreReport({
                orders,
                products: allProducts,
                customers,
                returns,
                enquiries,
                reviews,
                coupons,
                subscribers,
              })
            }
          />
        </div>
      </section>

      <section className="admin-stats">
        <article>
          <span>
            <BadgeIndianRupee />
          </span>
          <p>Active order value</p>
          <strong>{formatPrice(revenue)}</strong>
          <small>Across {orders.length} total orders</small>
        </article>
        <article>
          <span>
            <ShoppingBag />
          </span>
          <p>Open fulfilment</p>
          <strong>{pending.length}</strong>
          <small>{returns.filter((r) => r.status === "Requested").length} return requests</small>
        </article>
        <article>
          <span>
            <Box />
          </span>
          <p>Live products</p>
          <strong>{products.length}</strong>
          <small>{lowStockCount} low or out-of-stock SKUs</small>
        </article>
        <article>
          <span>
            <Users />
          </span>
          <p>Customers &amp; enquiries</p>
          <strong>{customers.length}</strong>
          <small>{enquiries.filter((e) => e.status === "Pending").length} pending enquiries</small>
        </article>
      </section>

      <section className="admin-grid-two">
        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Fulfilment</span>
              <h2>Order pipeline</h2>
            </div>
            <Link href="/admin/orders">All orders</Link>
          </div>
          <div className="order-pipeline">
            {orderedStatuses.map((status) => {
              const count = orders.filter((order) => order.status === status).length;
              return (
                <div key={status}>
                  <i style={{ width: `${Math.min(100, Math.max(count * 32, 10))}%` }} />
                  <b>{count}</b>
                  <span>{status}</span>
                </div>
              );
            })}
          </div>
        </article>
        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Catalog &amp; CRM health</span>
              <h2>Storefront readiness</h2>
            </div>
            <PackageCheck size={20} />
          </div>
          <ul className="admin-checklist">
            <li>
              <span>Product collection</span>
              <b>{products.length} items live</b>
            </li>
            <li>
              <span>Active offers</span>
              <b>{coupons.filter((coupon) => coupon.active).length} running</b>
            </li>
            <li>
              <span>Unmoderated reviews</span>
              <b>{reviews.filter((review) => !review.approved).length} awaiting approval</b>
            </li>
            <li>
              <span>Open return / exchange requests</span>
              <b>
                {returns.filter((r) => r.status !== "Refunded" && r.status !== "Rejected").length}{" "}
                active
              </b>
            </li>
            <li>
              <span>Newsletter subscribers</span>
              <b>{subscribers.length} subscribed</b>
            </li>
            <li>
              <span>Homepage banner (below logo)</span>
              <Link href="/admin/banner" style={{ color: "var(--wine)", fontWeight: 700 }}>
                {homeBannerLive ? `Live (${activeBannerCount} active)` : "Hidden · Manage →"}
              </Link>
            </li>
          </ul>
        </article>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-title">
          <div>
            <span>Most recent</span>
            <h2>Incoming orders</h2>
          </div>
          <Link href="/admin/orders">Open fulfilment desk</Link>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.slice(0, 5).map((order) => (
                <tr key={order.id}>
                  <td>
                    <b>{order.id}</b>
                    <small>{order.createdAt}</small>
                  </td>
                  <td>
                    {order.customer}
                    <small>{order.location}</small>
                  </td>
                  <td>{order.items}</td>
                  <td>
                    <span
                      className={`status status-${order.status.toLowerCase().replaceAll(" ", "-")}`}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td>
                    <b>{formatPrice(order.total)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
