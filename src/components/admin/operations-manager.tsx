"use client";

import {
  Download,
  Eye,
  Mail,
  MapPin,
  MessageSquare,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdminEmpty } from "@/components/admin/admin-shell";
import { ReportExportBar } from "@/components/admin/report-export-bar";
import { Button } from "@/components/ui";
import { formatPrice } from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { downloadCsv, exportOrdersCsv } from "@/lib/csv";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { downloadOrderInvoice } from "@/lib/invoice";
import {
  buildCustomersSection,
  buildEnquiriesSection,
  buildOrdersSection,
  buildReturnsSection,
  buildSubscribersSection,
} from "@/lib/report-export";
import {
  type AdminOrder,
  type EnquiryStatus,
  type OrderStatus,
  type ReturnStatus,
  useAdminStore,
} from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

const statuses: OrderStatus[] = [
  "New",
  "Confirmed",
  "In production",
  "Out for delivery",
  "Delivered",
  "Cancelled",
];

const returnStatuses: ReturnStatus[] = [
  "Requested",
  "Approved",
  "Pickup Scheduled",
  "Refunded",
  "Rejected",
];

const enquiryStatuses: EnquiryStatus[] = ["Pending", "Contacted", "Quoted"];

export function OrderManager() {
  const hydrated = useHydrated();
  const storeOrders = useAdminStore((state) => state.orders);
  const storeReturns = useAdminStore((state) => state.returns);
  const settings = useAdminStore((state) => state.settings);
  const updateOrderStatus = useAdminStore((state) => state.updateOrderStatus);
  const updateReturnStatus = useAdminStore((state) => state.updateReturnStatus);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const setToast = useCommerceStore((state) => state.setToast);

  const orders = useMemo(() => (hydrated ? storeOrders : []), [hydrated, storeOrders]);
  const returns = useMemo(() => (hydrated ? storeReturns : []), [hydrated, storeReturns]);

  const [tab, setTab] = useState<"orders" | "returns">("orders");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | OrderStatus>("All");
  const [inspectOrderId, setInspectOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!inspectOrderId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setInspectOrderId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspectOrderId]);

  const matching = useMemo(
    () =>
      orders.filter((order) => {
        const matchesQuery =
          `${order.id} ${order.customer} ${order.location} ${order.email ?? ""} ${order.mobile ?? ""}`
            .toLowerCase()
            .includes(query.toLowerCase());
        const matchesStatus = statusFilter === "All" || order.status === statusFilter;
        return matchesQuery && matchesStatus;
      }),
    [orders, query, statusFilter],
  );

  const matchingReturns = useMemo(
    () =>
      returns.filter((ret) =>
        `${ret.id} ${ret.orderId} ${ret.customer} ${ret.email} ${ret.type} ${ret.reason}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [returns, query],
  );

  const inspectedOrder: AdminOrder | null = useMemo(
    () => orders.find((o) => o.id === inspectOrderId) ?? null,
    [orders, inspectOrderId],
  );

  async function handleDownloadInvoice(order: AdminOrder) {
    try {
      await downloadOrderInvoice(order, settings.storeName, settings.supportEmail);
    } catch (error) {
      console.error(error);
      setToast("Unable to generate invoice PDF. Please try again.");
    }
  }

  function handleStatusChange(order: AdminOrder, nextStatus: OrderStatus) {
    if (!isFirebaseConfigured && order.lineItems?.length) {
      const items = order.lineItems
        .filter((l) => l.unitPrice > 0)
        .map((l) => ({ productId: l.productId, quantity: l.quantity }));
      if (order.status !== "Cancelled" && nextStatus === "Cancelled") {
        adjustStock(items, 1, { syncRemote: false });
      } else if (order.status === "Cancelled" && nextStatus !== "Cancelled") {
        adjustStock(items, -1, { syncRemote: false });
      }
    }
    updateOrderStatus(order.id, nextStatus);
  }

  return (
    <div className="admin-content">
      <section className="admin-toolbar">
        <div>
          <span className="admin-kicker">Fulfilment &amp; Returns Desk</span>
          <p>
            Manage live orders, export CSV ledgers, and review return and size exchange requests.
          </p>
        </div>
        <div className="admin-toolbar-right">
          <div className="admin-search">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search order or customer"
              aria-label="Search orders"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              if (tab === "returns") {
                downloadCsv(
                  `svt-returns-${new Date().toISOString().slice(0, 10)}.csv`,
                  [
                    "Return ID",
                    "Order ID",
                    "Customer",
                    "Email",
                    "Type",
                    "Reason",
                    "Status",
                    "Created",
                  ],
                  matchingReturns.map((r) => [
                    r.id,
                    r.orderId,
                    r.customer,
                    r.email,
                    r.type,
                    r.reason,
                    r.status,
                    r.createdAt,
                  ]),
                );
                setToast(`Exported ${matchingReturns.length} return requests to CSV.`);
              } else {
                exportOrdersCsv(matching);
                setToast(`Exported ${matching.length} orders to CSV.`);
              }
            }}
          >
            <Download size={15} /> Export CSV
          </Button>
          <ReportExportBar
            compact
            buildReport={() => ({
              title: "Orders & Returns Report",
              subtitle: `Filter: ${statusFilter}${query ? ` · Query "${query}"` : ""}`,
              filenameBase: "svt-orders-returns-report",
              sections: [
                buildOrdersSection(matching, "Filtered Orders"),
                buildReturnsSection(matchingReturns),
              ],
            })}
          />
        </div>
      </section>

      <div className="admin-filter-pills">
        <button
          type="button"
          className={tab === "orders" ? "active" : ""}
          onClick={() => setTab("orders")}
        >
          Orders ({orders.length})
        </button>
        <button
          type="button"
          className={tab === "returns" ? "active" : ""}
          onClick={() => setTab("returns")}
        >
          Returns &amp; Exchanges ({returns.length})
        </button>
      </div>

      {tab === "orders" ? (
        <>
          <div className="admin-filter-pills">
            {(["All", ...statuses] as const).map((status) => (
              <button
                type="button"
                key={status}
                className={statusFilter === status ? "active" : ""}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>

          {matching.length ? (
            <section className="admin-panel">
              <div className="admin-panel-title">
                <div>
                  <span>Orders</span>
                  <h2>{matching.length} matching requests</h2>
                </div>
                <ShoppingBag size={20} />
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table orders-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Value</th>
                      <th>Order status</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matching.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <b>{order.id}</b>
                          <small>
                            {order.createdAt} · {order.items} item{order.items !== 1 ? "s" : ""}
                          </small>
                        </td>
                        <td>
                          {order.customer}
                          <small>
                            <MapPin size={11} /> {order.location}
                          </small>
                        </td>
                        <td>
                          <b>{formatPrice(order.total)}</b>
                        </td>
                        <td>
                          <select
                            className={`status-select status-${order.status
                              .toLowerCase()
                              .replaceAll(" ", "-")}`}
                            value={order.status}
                            onChange={(event) =>
                              handleStatusChange(order, event.target.value as OrderStatus)
                            }
                            aria-label={`Status for ${order.id}`}
                          >
                            {statuses.map((status) => (
                              <option value={status} key={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="admin-inline-button"
                            onClick={() => setInspectOrderId(order.id)}
                          >
                            <Eye size={14} /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <AdminEmpty
              title="No matching orders"
              copy="Adjust your search query or status filter to see orders."
            />
          )}
        </>
      ) : matchingReturns.length ? (
        <section className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Returns &amp; Exchanges</span>
              <h2>{matchingReturns.length} return &amp; exchange requests</h2>
            </div>
            <RotateCcw size={20} />
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Return ID</th>
                  <th>Customer</th>
                  <th>Type &amp; Reason</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {matchingReturns.map((ret) => (
                  <tr key={ret.id}>
                    <td>
                      <b>{ret.id}</b>
                      <small>Order #{ret.orderId}</small>
                    </td>
                    <td>
                      {ret.customer}
                      <small>{ret.email}</small>
                    </td>
                    <td>
                      <b>{ret.type}</b>
                      <small>{ret.reason}</small>
                    </td>
                    <td>
                      <select
                        className={`status-select status-${ret.status.toLowerCase().replaceAll(" ", "-")}`}
                        value={ret.status}
                        onChange={(event) =>
                          updateReturnStatus(ret.id, event.target.value as ReturnStatus)
                        }
                        aria-label={`Return status for ${ret.id}`}
                      >
                        {returnStatuses.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <AdminEmpty
          title="No return requests"
          copy="Customer return and size exchange requests appear here."
        />
      )}

      {inspectedOrder && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${inspectedOrder.id} details`}
          onClick={() => setInspectOrderId(null)}
        >
          <div className="admin-modal" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <span>Order dossier · {inspectedOrder.createdAt}</span>
                <h2>#{inspectedOrder.id}</h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectOrderId(null)}
                aria-label="Close order details"
              >
                <X />
              </button>
            </header>
            <div className="admin-order-detail">
              <div className="admin-order-meta">
                <div>
                  <small>Customer</small>
                  <b>{inspectedOrder.customer}</b>
                  <p>{inspectedOrder.email || "No email on record"}</p>
                  <p>{inspectedOrder.mobile || "No mobile on record"}</p>
                </div>
                <div>
                  <small>Delivery &amp; Payment</small>
                  <b>{inspectedOrder.fulfillmentMethod || "White-Glove Scheduled Delivery"}</b>
                  <p>{inspectedOrder.addressSummary || inspectedOrder.location}</p>
                  {inspectedOrder.deliverySlot && <p>Slot: {inspectedOrder.deliverySlot}</p>}
                  <p>
                    {inspectedOrder.paymentMethod || "Online"}
                    {inspectedOrder.couponCode ? ` · Coupon: ${inspectedOrder.couponCode}` : ""}
                  </p>
                </div>
              </div>

              {inspectedOrder.lineItems?.length ? (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Config</th>
                        <th>Qty</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspectedOrder.lineItems.map((line, index) => (
                        <tr key={`${line.productId}-${index}`}>
                          <td>
                            <b>{line.name}</b>
                            {line.sku && <small>{line.sku}</small>}
                          </td>
                          <td>
                            {[line.color, line.size, line.thickness, line.firmness]
                              .filter(Boolean)
                              .join(" · ")}
                          </td>
                          <td>{line.quantity}</td>
                          <td>
                            <b>
                              {line.unitPrice === 0
                                ? "Free gift"
                                : formatPrice(line.unitPrice * line.quantity)}
                            </b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="admin-note">
                  Summary record ({inspectedOrder.items} items · {formatPrice(inspectedOrder.total)}
                  )
                </p>
              )}

              <div className="admin-order-totals">
                <span>
                  Subtotal: <b>{formatPrice(inspectedOrder.subtotal ?? inspectedOrder.total)}</b>
                </span>
                {inspectedOrder.discountAmount ? (
                  <span>
                    Coupon: <b>-{formatPrice(inspectedOrder.discountAmount)}</b>
                  </span>
                ) : null}
                {inspectedOrder.paymentDiscount ? (
                  <span>
                    UPI Rebate: <b>-{formatPrice(inspectedOrder.paymentDiscount)}</b>
                  </span>
                ) : null}
                {inspectedOrder.deliveryFee ? (
                  <span>
                    Delivery: <b>{formatPrice(inspectedOrder.deliveryFee)}</b>
                  </span>
                ) : null}
                <span>
                  Grand Total: <b>{formatPrice(inspectedOrder.total)}</b>
                </span>
              </div>
            </div>
            <footer>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void handleDownloadInvoice(inspectedOrder)}
              >
                <Download size={15} /> Download Invoice
              </Button>
              <Button type="button" onClick={() => setInspectOrderId(null)}>
                Close
              </Button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerManager() {
  const hydrated = useHydrated();
  const storeCustomers = useAdminStore((state) => state.customers);
  const storeEnquiries = useAdminStore((state) => state.enquiries);
  const storeSubscribers = useAdminStore((state) => state.subscribers);
  const updateEnquiryStatus = useAdminStore((state) => state.updateEnquiryStatus);
  const setToast = useCommerceStore((state) => state.setToast);

  const customers = useMemo(() => (hydrated ? storeCustomers : []), [hydrated, storeCustomers]);
  const enquiries = useMemo(() => (hydrated ? storeEnquiries : []), [hydrated, storeEnquiries]);
  const subscribers = useMemo(
    () => (hydrated ? storeSubscribers : []),
    [hydrated, storeSubscribers],
  );

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"customers" | "enquiries" | "subscribers">("customers");

  const matchingCustomers = useMemo(
    () =>
      customers.filter((customer) =>
        `${customer.name} ${customer.email} ${customer.segment}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [customers, query],
  );

  const matchingEnquiries = useMemo(
    () =>
      enquiries.filter((item) =>
        `${item.id} ${item.name} ${item.email} ${item.phone} ${item.topic} ${item.dimensions} ${item.notes} ${item.status}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [enquiries, query],
  );

  const matchingSubscribers = useMemo(
    () => subscribers.filter((email) => email.toLowerCase().includes(query.toLowerCase())),
    [subscribers, query],
  );

  function exportCurrentTabCsv() {
    if (tab === "customers") {
      downloadCsv(
        "svt-customers.csv",
        ["ID", "Name", "Email", "Orders", "Lifetime Value (INR)", "Segment"],
        matchingCustomers.map((c) => [c.id, c.name, c.email, c.orders, c.spent, c.segment]),
      );
      setToast(`Exported ${matchingCustomers.length} customers.`);
    } else if (tab === "enquiries") {
      downloadCsv(
        "svt-enquiries.csv",
        ["ID", "Name", "Phone", "Email", "Topic", "Dimensions", "Notes", "Status", "Created"],
        matchingEnquiries.map((e) => [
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
      );
      setToast(`Exported ${matchingEnquiries.length} enquiries.`);
    } else {
      downloadCsv(
        "svt-subscribers.csv",
        ["Email"],
        matchingSubscribers.map((email) => [email]),
      );
      setToast(`Exported ${matchingSubscribers.length} subscribers.`);
    }
  }

  return (
    <div className="admin-content">
      <section className="admin-toolbar">
        <div>
          <span className="admin-kicker">Customer relationship desk</span>
          <p>Review client lifetime value, custom bed enquiries, and newsletter subscribers.</p>
        </div>
        <div className="admin-toolbar-right">
          <div className="admin-search">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search customers or enquiries"
              aria-label="Search customers"
            />
          </div>
          <Button type="button" variant="ghost" onClick={exportCurrentTabCsv}>
            <Download size={15} /> Export CSV
          </Button>
          <ReportExportBar
            compact
            buildReport={() => ({
              title: "Customers, Enquiries & Subscribers Report",
              filenameBase: "svt-crm-report",
              sections: [
                buildCustomersSection(matchingCustomers),
                buildEnquiriesSection(matchingEnquiries),
                buildSubscribersSection(matchingSubscribers),
              ],
            })}
          />
        </div>
      </section>

      <div className="admin-filter-pills">
        <button
          type="button"
          className={tab === "customers" ? "active" : ""}
          onClick={() => setTab("customers")}
        >
          Customers ({customers.length})
        </button>
        <button
          type="button"
          className={tab === "enquiries" ? "active" : ""}
          onClick={() => setTab("enquiries")}
        >
          Sleep Concierge Enquiries ({enquiries.length})
        </button>
        <button
          type="button"
          className={tab === "subscribers" ? "active" : ""}
          onClick={() => setTab("subscribers")}
        >
          Newsletter Subscribers ({subscribers.length})
        </button>
      </div>

      {tab === "customers" &&
        (matchingCustomers.length ? (
          <section className="admin-customer-grid">
            {matchingCustomers.map((customer) => (
              <article className="admin-customer-card" key={customer.id}>
                <div>
                  <span>
                    {customer.name
                      .split(/\s+/)
                      .filter(Boolean)
                      .map((word) => word[0])
                      .join("")
                      .slice(0, 2) || "U"}
                  </span>
                  <section>
                    <h2>{customer.name}</h2>
                    <a href={`mailto:${customer.email}`}>
                      <Mail size={13} />
                      {customer.email}
                    </a>
                  </section>
                </div>
                <dl>
                  <div>
                    <dt>Orders</dt>
                    <dd>{customer.orders}</dd>
                  </div>
                  <div>
                    <dt>Lifetime value</dt>
                    <dd>{formatPrice(customer.spent)}</dd>
                  </div>
                </dl>
                <footer>
                  <small className={`segment-${customer.segment.toLowerCase()}`}>
                    {customer.segment} client
                  </small>
                  <a className="admin-contact-link" href={`mailto:${customer.email}`}>
                    Contact
                  </a>
                </footer>
              </article>
            ))}
          </section>
        ) : (
          <AdminEmpty
            title="No matching customers"
            copy="Try a different customer name or email."
          />
        ))}

      {tab === "enquiries" &&
        (matchingEnquiries.length ? (
          <section className="admin-panel">
            <div className="admin-panel-title">
              <div>
                <span>Sleep Concierge</span>
                <h2>{matchingEnquiries.length} custom sizing &amp; consultation requests</h2>
              </div>
              <MessageSquare size={20} />
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Enquiry</th>
                    <th>Client</th>
                    <th>Topic &amp; Dimensions</th>
                    <th>Notes</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {matchingEnquiries.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <b>{item.id}</b>
                        <small>{item.createdAt}</small>
                      </td>
                      <td>
                        {item.name}
                        <small>{item.phone}</small>
                        <small>{item.email}</small>
                      </td>
                      <td>
                        <b>{item.topic}</b>
                        <small>{item.dimensions}</small>
                      </td>
                      <td>{item.notes}</td>
                      <td>
                        <select
                          className={`status-select status-${item.status.toLowerCase().replaceAll(" ", "-")}`}
                          value={item.status}
                          onChange={(event) =>
                            updateEnquiryStatus(item.id, event.target.value as EnquiryStatus)
                          }
                          aria-label={`Status for ${item.id}`}
                        >
                          {enquiryStatuses.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <AdminEmpty
            title="No enquiries recorded"
            copy="Concierge and bespoke sizing requests submitted from the storefront appear here."
          />
        ))}

      {tab === "subscribers" && (
        <section className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Private correspondence</span>
              <h2>{matchingSubscribers.length} matching email subscribers</h2>
            </div>
            <Mail size={20} />
          </div>
          {matchingSubscribers.length ? (
            <ul className="admin-checklist">
              {matchingSubscribers.map((email) => (
                <li key={email}>
                  <span>{email}</span>
                  <b>Subscribed</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-note">
              {subscribers.length
                ? "No subscribers match your search."
                : "No newsletter subscribers yet."}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
