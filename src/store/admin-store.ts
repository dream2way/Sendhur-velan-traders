"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import {
  addFirestoreSubscriber,
  deleteFirestoreCoupon,
  deleteFirestoreReview,
  saveFirestoreStoreSettings,
  updateFirestoreEnquiryStatus,
  updateFirestoreOrderStatus,
  updateFirestoreReturnStatus,
  upsertFirestoreCoupon,
  upsertFirestoreEnquiry,
  upsertFirestoreReturn,
  upsertFirestoreReview,
} from "@/lib/firebase/firestore";
import { useCommerceStore } from "@/store/commerce-store";

export type OrderStatus =
  "New" | "Confirmed" | "In production" | "Out for delivery" | "Delivered" | "Cancelled";

export type OrderLineSnapshot = {
  productId: string;
  sku?: string;
  name: string;
  size: string;
  thickness: string;
  firmness: string;
  color?: string;
  quantity: number;
  unitPrice: number;
};

export type ReturnStatus = "Requested" | "Approved" | "Pickup Scheduled" | "Refunded" | "Rejected";

export type ReturnRequest = {
  id: string;
  orderId: string;
  customer: string;
  email: string;
  type: "Return Request" | "Size Exchange";
  reason: string;
  status: ReturnStatus;
  createdAt: string;
};

export type AdminOrder = {
  id: string;
  customer: string;
  email?: string;
  mobile?: string;
  location: string;
  addressSummary?: string;
  fulfillmentMethod?: string;
  deliverySlot?: string;
  paymentMethod?: string;
  paymentStatus?: "Paid" | "Handover" | "Pending";
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  couponCode?: string;
  subtotal?: number;
  discountAmount?: number;
  paymentDiscount?: number;
  deliveryFee?: number;
  items: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  lineItems?: OrderLineSnapshot[];
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  orders: number;
  spent: number;
  segment: "Royal" | "Returning" | "New";
};

export type Coupon = {
  id: string;
  code: string;
  discount: number;
  active: boolean;
  uses: number;
  limit: number;
};

export type Review = {
  id: string;
  productId: string;
  product: string;
  customer: string;
  rating: number;
  title: string;
  comment: string;
  approved: boolean;
  createdAt: string;
};

export type EnquiryStatus = "Pending" | "Contacted" | "Quoted";

export type Enquiry = {
  id: string;
  name: string;
  phone: string;
  email: string;
  topic: string;
  dimensions: string;
  notes: string;
  status: EnquiryStatus;
  createdAt: string;
};

export type StoreSettings = {
  storeName: string;
  supportEmail: string;
  orderNotice: string;
  freeDeliveryThreshold: number;
  ordersEnabled: boolean;
  deliverySetupEnabled: boolean;
  hiddenCatalogs?: string[];
  customCatalogs?: string[];
  removedCatalogs?: string[];
};

type PlaceOrderPayload = {
  customer: string;
  email: string;
  mobile: string;
  location: string;
  addressSummary: string;
  fulfillmentMethod: string;
  deliverySlot: string;
  paymentMethod: string;
  couponCode?: string;
  subtotal: number;
  discountAmount: number;
  paymentDiscount: number;
  deliveryFee: number;
  total: number;
  lineItems: OrderLineSnapshot[];
};

type AdminState = {
  orders: AdminOrder[];
  customers: Customer[];
  coupons: Coupon[];
  reviews: Review[];
  enquiries: Enquiry[];
  returns: ReturnRequest[];
  subscribers: string[];
  settings: StoreSettings;
  adminSessionActive: boolean;
  setAdminSessionActive: (active: boolean) => void;
  setOrders: (orders: AdminOrder[]) => void;
  setCustomers: (customers: Customer[]) => void;
  setCoupons: (coupons: Coupon[]) => void;
  setReviews: (reviews: Review[]) => void;
  setEnquiries: (enquiries: Enquiry[]) => void;
  setReturns: (returns: ReturnRequest[]) => void;
  setSubscribers: (subscribers: string[]) => void;
  setSettings: (settings: StoreSettings) => void;
  placeOrder: (payload: PlaceOrderPayload) => AdminOrder;
  recordConfirmedOrder: (order: AdminOrder) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  cancelOrder: (orderId: string) => Promise<boolean>;
  requestReturn: (
    payload: Omit<ReturnRequest, "id" | "status" | "createdAt">,
  ) => Promise<ReturnRequest | null>;
  updateReturnStatus: (returnId: string, status: ReturnStatus) => void;
  toggleCoupon: (couponId: string) => void;
  addCoupon: (coupon: Omit<Coupon, "id" | "uses">) => void;
  deleteCoupon: (couponId: string) => void;
  addReview: (review: Omit<Review, "id" | "approved" | "createdAt">) => Promise<boolean>;
  toggleReview: (reviewId: string) => void;
  deleteReview: (reviewId: string) => void;
  addEnquiry: (enquiry: Omit<Enquiry, "id" | "status" | "createdAt">) => Promise<boolean>;
  updateEnquiryStatus: (enquiryId: string, status: EnquiryStatus) => void;
  addSubscriber: (email: string) => boolean;
  saveSettings: (settings: StoreSettings) => void;
  toggleCatalogVisibility: (catalogName: string) => boolean;
};

const initialOrders: AdminOrder[] = [
  {
    id: "SVT-2026-8492",
    customer: "Dr. Arvind Narayanan",
    email: "arvind.narayanan@example.com",
    mobile: "+91 98401 54321",
    location: "Chennai, Tamil Nadu",
    addressSummary: "Villa 4B, Royal Palms Enclave, R.A. Puram, Chennai - 600028",
    fulfillmentMethod: "White-Glove Scheduled Delivery",
    paymentMethod: "Instant UPI & Dynamic QR",
    couponCode: "ROYALREST",
    subtotal: 29998,
    discountAmount: 1500,
    deliveryFee: 0,
    items: 2,
    total: 28498,
    status: "Confirmed",
    createdAt: "Today, 10:20",
    lineItems: [
      {
        productId: "natural-latex",
        name: "Natural Latex Mattress",
        size: "Queen",
        thickness: '6" Standard',
        firmness: "Medium Firm 7/10",
        quantity: 1,
        unitPrice: 26499,
      },
      {
        productId: "contour-pillow",
        name: "Contour Latex Cervical Pillow",
        size: "Standard",
        thickness: "Standard",
        firmness: "Medium Soft 5/10",
        quantity: 1,
        unitPrice: 3499,
      },
    ],
  },
  {
    id: "SVT-2026-8491",
    customer: "Meenakshi Sundaram",
    email: "meenakshi.s@example.com",
    mobile: "+91 98940 22110",
    location: "Coimbatore, Tamil Nadu",
    addressSummary: "18 Race Course Road, Coimbatore - 641018",
    fulfillmentMethod: "White-Glove Scheduled Delivery",
    paymentMethod: "Credit / Debit Card",
    subtotal: 28499,
    discountAmount: 0,
    deliveryFee: 0,
    items: 1,
    total: 28499,
    status: "In production",
    createdAt: "Today, 09:05",
    lineItems: [
      {
        productId: "sovereign-pocket",
        name: "Sovereign Pocket Spring",
        size: "Queen",
        thickness: '8" Royal',
        firmness: "Medium Firm 7/10",
        quantity: 1,
        unitPrice: 28499,
      },
    ],
  },
  {
    id: "SVT-2026-8488",
    customer: "Karthik Subramanian",
    email: "karthik.sub@example.com",
    mobile: "+91 99001 44556",
    location: "Bengaluru, Karnataka",
    addressSummary: "402 Indiranagar 12th Main, Bengaluru - 560038",
    fulfillmentMethod: "White-Glove Scheduled Delivery",
    paymentMethod: "Indian Net Banking",
    subtotal: 14999,
    discountAmount: 0,
    deliveryFee: 0,
    items: 1,
    total: 14999,
    status: "Out for delivery",
    createdAt: "Yesterday",
  },
  {
    id: "SVT-2026-8481",
    customer: "Lakshmi Menon",
    email: "lakshmi.menon@example.com",
    mobile: "+91 94470 77889",
    location: "Kochi, Kerala",
    addressSummary: "Panampilly Nagar, Kochi - 682036",
    fulfillmentMethod: "White-Glove Scheduled Delivery",
    paymentMethod: "Instant UPI & Dynamic QR",
    subtotal: 26997,
    discountAmount: 0,
    deliveryFee: 0,
    items: 3,
    total: 26997,
    status: "Delivered",
    createdAt: "2 days ago",
  },
];

export const initialCoupons: Coupon[] = [
  {
    id: "coupon-royalrest",
    code: "ROYALREST",
    discount: 5,
    active: true,
    uses: 18,
    limit: 100,
  },
  {
    id: "coupon-firstsleep",
    code: "FIRSTSLEEP",
    discount: 10,
    active: true,
    uses: 9,
    limit: 50,
  },
  { id: "coupon-suite", code: "SUITE15", discount: 15, active: false, uses: 50, limit: 50 },
];

export const initialReviews: Review[] = [
  {
    id: "review-1",
    productId: "natural-latex",
    product: "Natural Latex Mattress",
    customer: "Dr. Arvind Narayanan",
    rating: 5,
    title: "Supportive, cool, and genuinely buoyant",
    comment:
      "Switched from synthetic foam after years of lower-back stiffness. The pin-core latex stays breathable even through humid Chennai nights.",
    approved: true,
    createdAt: "Nov 24, 2026",
  },
  {
    id: "review-2",
    productId: "natural-latex",
    product: "Natural Latex Mattress",
    customer: "Priya Raghavan",
    rating: 5,
    title: "Zero partner disturbance and hotel-grade finish",
    comment:
      "The bamboo quilt feels cool on contact and edge stability is remarkably firm. White-glove placement took under ten minutes.",
    approved: true,
    createdAt: "Nov 18, 2026",
  },
  {
    id: "review-3",
    productId: "orthopedic-spine",
    product: "Orthopedic Spine Support",
    customer: "Senthil Kumar",
    rating: 5,
    title: "Doctor-recommended posture support that works",
    comment:
      "Firm without feeling harsh on shoulders. Within a week of sleeping on the 8-inch Royal profile my morning back soreness eased noticeably.",
    approved: true,
    createdAt: "Nov 15, 2026",
  },
  {
    id: "review-4",
    productId: "contour-pillow",
    product: "Contour Latex Cervical Pillow",
    customer: "Ananya Krishnan",
    rating: 4,
    title: "Great neck alignment for side sleepers",
    comment:
      "Maintains loft throughout the night without flattening like fiber pillows. Would love an extra spare bamboo slip cover option.",
    approved: true,
    createdAt: "Nov 10, 2026",
  },
  {
    id: "review-5",
    productId: "sovereign-pocket",
    product: "Sovereign Pocket Spring",
    customer: "Vikramaditya Rao",
    rating: 5,
    title: "Pending moderation sample review",
    comment: "Plush Euro-top surface with deeply supportive pocketed coils beneath.",
    approved: false,
    createdAt: "Today",
  },
];

function formatCreatedAtIst(): string {
  return new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function generateRecordToken(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  }
  return `${Date.now().toString(36).toUpperCase()}${Math.floor(1000 + Math.random() * 9000)}`;
}

const initialEnquiries: Enquiry[] = [
  {
    id: "ENQ-2026-101",
    name: "Rajeshwari Chettiar",
    phone: "+91 98422 71002",
    email: "rajeshwari@example.com",
    topic: "Custom Bespoke Bed Dimensions",
    dimensions: '80 × 74 in · 8" Royal',
    notes: "Requesting custom heirloom rosewood four-poster bed fit in Natural Latex.",
    status: "Pending",
    createdAt: "Today, 11:15",
  },
];

export const useAdminStore = create<AdminState>()(
  persist(
    (set, get) => ({
      orders: isFirebaseConfigured ? [] : initialOrders,
      customers: isFirebaseConfigured
        ? []
        : [
            {
              id: "customer-1",
              name: "Dr. Arvind Narayanan",
              email: "arvind.narayanan@example.com",
              orders: 3,
              spent: 61497,
              segment: "Royal",
            },
            {
              id: "customer-2",
              name: "Meenakshi Sundaram",
              email: "meenakshi.s@example.com",
              orders: 2,
              spent: 43498,
              segment: "Returning",
            },
            {
              id: "customer-3",
              name: "Karthik Subramanian",
              email: "karthik.sub@example.com",
              orders: 1,
              spent: 14999,
              segment: "New",
            },
            {
              id: "customer-4",
              name: "Lakshmi Menon",
              email: "lakshmi.menon@example.com",
              orders: 4,
              spent: 81246,
              segment: "Royal",
            },
          ],
      coupons: isFirebaseConfigured ? [] : initialCoupons,
      reviews: isFirebaseConfigured ? [] : initialReviews,
      enquiries: isFirebaseConfigured ? [] : initialEnquiries,
      returns: isFirebaseConfigured
        ? []
        : [
            {
              id: "RET-2026-301",
              orderId: "SVT-2026-8481",
              customer: "Lakshmi Menon",
              email: "lakshmi.menon@example.com",
              type: "Size Exchange",
              reason: "Upgrading guest room Single mattress to Queen size.",
              status: "Approved",
              createdAt: "Yesterday",
            },
          ],
      subscribers: isFirebaseConfigured
        ? []
        : ["arvind.narayanan@example.com", "meenakshi.s@example.com"],
      settings: {
        storeName: "Sendhur Velan Traders",
        supportEmail: "senthurvelantradersofficial@gmail.com",
        orderNotice:
          "White-glove delivery scheduling is confirmed within 2 hours of order placement.",
        freeDeliveryThreshold: 10000,
        ordersEnabled: true,
        deliverySetupEnabled: true,
        hiddenCatalogs: [],
        customCatalogs: [],
        removedCatalogs: [],
      },
      adminSessionActive: false,
      setAdminSessionActive: (active) => set({ adminSessionActive: active }),
      setOrders: (orders) => set({ orders }),
      setCustomers: (customers) => set({ customers }),
      setCoupons: (coupons) => set({ coupons }),
      setReviews: (reviews) => set({ reviews }),
      setEnquiries: (enquiries) => set({ enquiries }),
      setReturns: (returns) => set({ returns }),
      setSubscribers: (subscribers) => set({ subscribers }),
      setSettings: (settings) =>
        set({
          settings: {
            ...settings,
            deliverySetupEnabled: settings.deliverySetupEnabled !== false,
            hiddenCatalogs: Array.isArray(settings.hiddenCatalogs) ? settings.hiddenCatalogs : [],
            customCatalogs: Array.isArray(settings.customCatalogs) ? settings.customCatalogs : [],
            removedCatalogs: Array.isArray(settings.removedCatalogs)
              ? settings.removedCatalogs
              : [],
          },
        }),
      placeOrder: (payload) => {
        const stateBefore = get();
        const year = new Date().getFullYear();
        let orderId = `SVT-${year}-${Math.floor(100000 + Math.random() * 900000)}`;
        while (stateBefore.orders.some((o) => o.id === orderId)) {
          orderId = `SVT-${year}-${Math.floor(100000 + Math.random() * 900000)}`;
        }
        const itemCount = payload.lineItems
          .filter((item) => item.unitPrice > 0)
          .reduce((sum, item) => sum + item.quantity, 0);
        const newOrder: AdminOrder = {
          id: orderId,
          customer: payload.customer,
          email: payload.email.trim().toLowerCase(),
          mobile: payload.mobile,
          location: payload.location,
          addressSummary: payload.addressSummary,
          fulfillmentMethod: payload.fulfillmentMethod,
          deliverySlot: payload.deliverySlot,
          paymentMethod: payload.paymentMethod,
          paymentStatus: "Handover",
          couponCode: payload.couponCode,
          subtotal: payload.subtotal,
          discountAmount: payload.discountAmount,
          paymentDiscount: payload.paymentDiscount,
          deliveryFee: payload.deliveryFee,
          items: itemCount,
          total: payload.total,
          status: "Confirmed",
          createdAt: formatCreatedAtIst(),
          lineItems: payload.lineItems,
        };

        const existingCustomer = stateBefore.customers.find(
          (c) => c.email.toLowerCase() === payload.email.trim().toLowerCase(),
        );
        const customerRecord: Customer = existingCustomer
          ? (() => {
              const nextOrders = existingCustomer.orders + 1;
              const nextSpent = existingCustomer.spent + payload.total;
              const nextSegment: Customer["segment"] =
                nextSpent >= 50000 ? "Royal" : nextOrders >= 2 ? "Returning" : "New";
              return {
                ...existingCustomer,
                name: payload.customer,
                orders: nextOrders,
                spent: nextSpent,
                segment: nextSegment,
              };
            })()
          : {
              id: `customer-${payload.email
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "_")}`,
              name: payload.customer,
              email: payload.email.trim().toLowerCase(),
              orders: 1,
              spent: payload.total,
              segment: payload.total >= 50000 ? "Royal" : "New",
            };

        const targetCoupon = payload.couponCode
          ? stateBefore.coupons.find(
              (c) => c.code.toUpperCase() === payload.couponCode?.toUpperCase(),
            )
          : undefined;
        const updatedCoupon = targetCoupon
          ? { ...targetCoupon, uses: Math.min(targetCoupon.limit, targetCoupon.uses + 1) }
          : undefined;

        set((state) => ({
          orders: [newOrder, ...state.orders],
          customers: existingCustomer
            ? state.customers.map((c) => (c.id === customerRecord.id ? customerRecord : c))
            : [customerRecord, ...state.customers],
          coupons: updatedCoupon
            ? state.coupons.map((c) => (c.id === updatedCoupon.id ? updatedCoupon : c))
            : state.coupons,
        }));

        return newOrder;
      },
      recordConfirmedOrder: (order) => {
        set((state) => {
          const exists = state.orders.some((item) => item.id === order.id);
          return {
            orders: exists
              ? state.orders.map((item) => (item.id === order.id ? order : item))
              : [order, ...state.orders],
          };
        });
      },
      updateOrderStatus: (orderId, status) => {
        set((state) => ({
          orders: state.orders.map((order) =>
            order.id === orderId ? { ...order, status } : order,
          ),
        }));
        if (isFirebaseConfigured) {
          void updateFirestoreOrderStatus(orderId, status).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Order status updated locally, but cloud sync failed.");
          });
        }
      },
      cancelOrder: async (orderId) => {
        const prevOrder = get().orders.find((o) => o.id === orderId);
        const prevStatus = prevOrder?.status;
        if (!isFirebaseConfigured) {
          if (!prevOrder || (prevStatus !== "New" && prevStatus !== "Confirmed")) {
            return false;
          }
          set((state) => ({
            orders: state.orders.map((order) =>
              order.id === orderId ? { ...order, status: "Cancelled" } : order,
            ),
          }));
          return true;
        }
        try {
          await updateFirestoreOrderStatus(orderId, "Cancelled");
        } catch (error) {
          console.error(error);
          return false;
        }
        set((state) => ({
          orders: state.orders.map((order) =>
            order.id === orderId ? { ...order, status: "Cancelled" } : order,
          ),
        }));
        return true;
      },
      requestReturn: async (payload) => {
        const created: ReturnRequest = {
          ...payload,
          id: `RET-${new Date().getFullYear()}-${generateRecordToken()}`,
          status: "Requested",
          createdAt: formatCreatedAtIst(),
        };
        if (isFirebaseConfigured) {
          try {
            await upsertFirestoreReturn(created);
          } catch (error) {
            console.error(error);
            return null;
          }
        }
        set((state) => ({ returns: [created, ...state.returns] }));
        return created;
      },
      updateReturnStatus: (returnId, status) => {
        set((state) => ({
          returns: state.returns.map((item) => (item.id === returnId ? { ...item, status } : item)),
        }));
        if (isFirebaseConfigured) {
          void updateFirestoreReturnStatus(returnId, status).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Return status updated locally, but cloud sync failed.");
          });
        }
      },
      toggleCoupon: (couponId) => {
        set((state) => ({
          coupons: state.coupons.map((coupon) =>
            coupon.id === couponId ? { ...coupon, active: !coupon.active } : coupon,
          ),
        }));
        const updated = get().coupons.find((c) => c.id === couponId);
        if (isFirebaseConfigured && updated) {
          void upsertFirestoreCoupon(updated).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Coupon updated locally, but cloud sync failed.");
          });
        }
      },
      addCoupon: (coupon) => {
        const created: Coupon = { ...coupon, id: `coupon-${Date.now()}`, uses: 0 };
        set((state) => ({
          coupons: [created, ...state.coupons],
        }));
        if (isFirebaseConfigured) {
          void upsertFirestoreCoupon(created).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Coupon added locally, but cloud sync failed.");
          });
        }
      },
      deleteCoupon: (couponId) => {
        set((state) => ({
          coupons: state.coupons.filter((coupon) => coupon.id !== couponId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreCoupon(couponId).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Coupon deleted locally, but cloud sync failed.");
          });
        }
      },
      addReview: async (review) => {
        const created: Review = {
          ...review,
          id: `review-${Date.now()}-${generateRecordToken()}`,
          approved: false,
          createdAt: formatCreatedAtIst(),
        };
        if (isFirebaseConfigured) {
          try {
            await upsertFirestoreReview(created);
          } catch (error) {
            console.error(error);
            useCommerceStore
              .getState()
              .setToast("Could not submit review right now. Please try again.");
            return false;
          }
        }
        set((state) => ({ reviews: [created, ...state.reviews] }));
        return true;
      },
      toggleReview: (reviewId) => {
        set((state) => ({
          reviews: state.reviews.map((review) =>
            review.id === reviewId ? { ...review, approved: !review.approved } : review,
          ),
        }));
        const updated = get().reviews.find((r) => r.id === reviewId);
        if (isFirebaseConfigured && updated) {
          void upsertFirestoreReview(updated).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Review updated locally, but cloud sync failed.");
          });
        }
      },
      deleteReview: (reviewId) => {
        set((state) => ({
          reviews: state.reviews.filter((review) => review.id !== reviewId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreReview(reviewId).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Review deleted locally, but cloud sync failed.");
          });
        }
      },
      addEnquiry: async (enquiry) => {
        const created: Enquiry = {
          ...enquiry,
          id: `ENQ-${new Date().getFullYear()}-${generateRecordToken()}`,
          status: "Pending",
          createdAt: formatCreatedAtIst(),
        };
        if (isFirebaseConfigured) {
          try {
            await upsertFirestoreEnquiry(created);
          } catch (error) {
            console.error(error);
            useCommerceStore
              .getState()
              .setToast("Could not submit enquiry right now. Please try again.");
            return false;
          }
        }
        set((state) => ({ enquiries: [created, ...state.enquiries] }));
        return true;
      },
      updateEnquiryStatus: (enquiryId, status) => {
        set((state) => ({
          enquiries: state.enquiries.map((item) =>
            item.id === enquiryId ? { ...item, status } : item,
          ),
        }));
        if (isFirebaseConfigured) {
          void updateFirestoreEnquiryStatus(enquiryId, status).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Enquiry status updated locally, but cloud sync failed.");
          });
        }
      },
      addSubscriber: (email) => {
        const clean = email.trim().toLowerCase();
        const existing = get().subscribers;
        if (existing.includes(clean)) return false;
        set({ subscribers: [clean, ...existing] });
        if (isFirebaseConfigured) {
          void addFirestoreSubscriber(clean).catch(console.error);
        }
        return true;
      },
      saveSettings: (settings) => {
        set({ settings });
        if (isFirebaseConfigured) {
          void saveFirestoreStoreSettings(settings).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Settings saved locally, but cloud sync failed.");
          });
        }
      },
      toggleCatalogVisibility: (catalogName) => {
        const clean = catalogName.trim();
        if (!clean) return false;
        const current = get().settings.hiddenCatalogs ?? [];
        const currentlyHidden = current.some((c) => c.toLowerCase() === clean.toLowerCase());
        const nextHidden = currentlyHidden
          ? current.filter((c) => c.toLowerCase() !== clean.toLowerCase())
          : [...current, clean];
        const nextSettings: StoreSettings = {
          ...get().settings,
          hiddenCatalogs: nextHidden,
        };
        set({ settings: nextSettings });
        if (isFirebaseConfigured) {
          void saveFirestoreStoreSettings(nextSettings).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Catalog visibility updated locally, but cloud sync failed.");
          });
        }
        return !currentlyHidden;
      },
    }),
    {
      name: "svt-admin",
      partialize: (state) => {
        if (!isFirebaseConfigured) {
          return {
            orders: state.orders,
            customers: state.customers,
            coupons: state.coupons,
            reviews: state.reviews,
            enquiries: state.enquiries,
            returns: state.returns,
            subscribers: state.subscribers,
            settings: state.settings,
          };
        }
        // In Firebase mode, avoid persisting admin PII or cross-user records to localStorage.
        return state.adminSessionActive
          ? { settings: state.settings }
          : {
              orders: state.orders,
              returns: state.returns,
              settings: state.settings,
            };
      },
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<AdminState> | undefined) ?? {};
        return {
          ...currentState,
          ...persisted,
          orders: Array.isArray(persisted.orders) ? persisted.orders : currentState.orders,
          customers: Array.isArray(persisted.customers)
            ? persisted.customers
            : currentState.customers,
          coupons: Array.isArray(persisted.coupons) ? persisted.coupons : currentState.coupons,
          reviews: Array.isArray(persisted.reviews)
            ? persisted.reviews.map((r) => ({
                ...r,
                productId: r.productId ?? "",
                comment: r.comment ?? "",
                createdAt: r.createdAt ?? "Recent",
              }))
            : currentState.reviews,
          enquiries: Array.isArray(persisted.enquiries)
            ? persisted.enquiries
            : currentState.enquiries,
          returns: Array.isArray(persisted.returns) ? persisted.returns : currentState.returns,
          subscribers: Array.isArray(persisted.subscribers)
            ? persisted.subscribers
            : currentState.subscribers,
          settings: persisted.settings
            ? {
                ...currentState.settings,
                ...persisted.settings,
                supportEmail:
                  persisted.settings.supportEmail &&
                  persisted.settings.supportEmail !== "concierge@sendhurvelantraders.com"
                    ? persisted.settings.supportEmail
                    : "senthurvelantradersofficial@gmail.com",
                deliverySetupEnabled: persisted.settings.deliverySetupEnabled !== false,
                hiddenCatalogs: Array.isArray(persisted.settings.hiddenCatalogs)
                  ? persisted.settings.hiddenCatalogs
                  : [],
                customCatalogs: Array.isArray(persisted.settings.customCatalogs)
                  ? persisted.settings.customCatalogs
                  : [],
                removedCatalogs: Array.isArray(persisted.settings.removedCatalogs)
                  ? persisted.settings.removedCatalogs
                  : [],
              }
            : currentState.settings,
        };
      },
    },
  ),
);
