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
  warranty?: string;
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

export type HomeBannerItem = {
  id: string;
  imageUrl: string;
  title?: string;
  linkUrl?: string;
  enabled: boolean;
  createdAt: string;
};

export type StoreSettings = {
  storeName: string;
  supportEmail: string;
  orderNotice: string;
  freeDeliveryThreshold: number;
  ordersEnabled: boolean;
  deliverySetupEnabled: boolean;
  homeBannerEnabled?: boolean;
  homeBanners?: HomeBannerItem[];
  hiddenCatalogs?: string[];
  customCatalogs?: string[];
  removedCatalogs?: string[];
};

export function normalizeHomeBanners(raw: unknown): HomeBannerItem[] {
  if (!Array.isArray(raw)) return [];
  const items: HomeBannerItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Partial<HomeBannerItem>;
    const imageUrl = typeof item.imageUrl === "string" ? item.imageUrl.trim() : "";
    if (!imageUrl) continue;
    items.push({
      id:
        typeof item.id === "string" && item.id.trim()
          ? item.id.trim()
          : `banner-${items.length + 1}`,
      imageUrl,
      title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : undefined,
      linkUrl:
        typeof item.linkUrl === "string" && item.linkUrl.trim() ? item.linkUrl.trim() : undefined,
      enabled: item.enabled !== false,
      createdAt:
        typeof item.createdAt === "string" && item.createdAt.trim()
          ? item.createdAt.trim()
          : "Recent",
    });
  }
  return items;
}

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
  cancelOrder: (orderId: string, fallbackOrder?: AdminOrder) => Promise<boolean>;
  requestReturn: (
    payload: Omit<ReturnRequest, "id" | "status" | "createdAt">,
  ) => Promise<ReturnRequest | null>;
  updateReturnStatus: (returnId: string, status: ReturnStatus) => void;
  toggleCoupon: (couponId: string) => void;
  addCoupon: (coupon: Omit<Coupon, "id" | "uses">) => Promise<boolean>;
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

export const useAdminStore = create<AdminState>()(
  persist(
    (set, get) => ({
      orders: [],
      customers: [],
      coupons: [],
      reviews: [],
      enquiries: [],
      returns: [],
      subscribers: [],
      settings: {
        storeName: "Sendhur Velan Traders",
        supportEmail: "senthurvelantradersofficial@gmail.com",
        orderNotice:
          "White-glove delivery scheduling is confirmed within 2 hours of order placement.",
        freeDeliveryThreshold: 10000,
        ordersEnabled: true,
        deliverySetupEnabled: true,
        homeBannerEnabled: false,
        homeBanners: [],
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
            homeBannerEnabled: Boolean(settings.homeBannerEnabled),
            homeBanners: normalizeHomeBanners(settings.homeBanners),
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
        const snapshot = get().orders;
        set((state) => ({
          orders: state.orders.map((order) =>
            order.id === orderId ? { ...order, status } : order,
          ),
        }));
        if (isFirebaseConfigured) {
          void updateFirestoreOrderStatus(orderId, status).catch((err) => {
            console.error(err);
            set({ orders: snapshot });
            useCommerceStore
              .getState()
              .setToast("Cloud sync failed; order status change rolled back.");
          });
        }
      },
      cancelOrder: async (orderId, fallbackOrder) => {
        const localOrder = get().orders.find((o) => o.id === orderId);
        const targetOrder = localOrder ?? fallbackOrder;
        const prevStatus = targetOrder?.status;
        if (!targetOrder || (prevStatus !== "New" && prevStatus !== "Confirmed")) {
          return false;
        }
        if (!isFirebaseConfigured) {
          set((state) => ({
            orders: localOrder
              ? state.orders.map((order) =>
                  order.id === orderId ? { ...order, status: "Cancelled" } : order,
                )
              : [{ ...targetOrder, status: "Cancelled" }, ...state.orders],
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
          orders: localOrder
            ? state.orders.map((order) =>
                order.id === orderId ? { ...order, status: "Cancelled" } : order,
              )
            : [{ ...targetOrder, status: "Cancelled" }, ...state.orders],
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
        const snapshot = get().returns;
        set((state) => ({
          returns: state.returns.map((item) => (item.id === returnId ? { ...item, status } : item)),
        }));
        if (isFirebaseConfigured) {
          void updateFirestoreReturnStatus(returnId, status).catch((err) => {
            console.error(err);
            set({ returns: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; return status rolled back.");
          });
        }
      },
      toggleCoupon: (couponId) => {
        const snapshot = get().coupons;
        set((state) => ({
          coupons: state.coupons.map((coupon) =>
            coupon.id === couponId ? { ...coupon, active: !coupon.active } : coupon,
          ),
        }));
        const updated = get().coupons.find((c) => c.id === couponId);
        if (isFirebaseConfigured && updated) {
          void upsertFirestoreCoupon(updated).catch((err) => {
            console.error(err);
            set({ coupons: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; coupon change rolled back.");
          });
        }
      },
      addCoupon: async (coupon) => {
        const snapshot = get().coupons;
        const created: Coupon = { ...coupon, id: `coupon-${Date.now()}`, uses: 0 };
        set((state) => ({
          coupons: [created, ...state.coupons],
        }));
        if (isFirebaseConfigured) {
          try {
            await upsertFirestoreCoupon(created);
          } catch (err) {
            console.error(err);
            set({ coupons: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; coupon creation rolled back.");
            return false;
          }
        }
        return true;
      },
      deleteCoupon: (couponId) => {
        const snapshot = get().coupons;
        set((state) => ({
          coupons: state.coupons.filter((coupon) => coupon.id !== couponId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreCoupon(couponId).catch((err) => {
            console.error(err);
            set({ coupons: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; coupon deletion rolled back.");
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
        const snapshot = get().reviews;
        set((state) => ({
          reviews: state.reviews.map((review) =>
            review.id === reviewId ? { ...review, approved: !review.approved } : review,
          ),
        }));
        const updated = get().reviews.find((r) => r.id === reviewId);
        if (isFirebaseConfigured && updated) {
          void upsertFirestoreReview(updated).catch((err) => {
            console.error(err);
            set({ reviews: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; review change rolled back.");
          });
        }
      },
      deleteReview: (reviewId) => {
        const snapshot = get().reviews;
        set((state) => ({
          reviews: state.reviews.filter((review) => review.id !== reviewId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreReview(reviewId).catch((err) => {
            console.error(err);
            set({ reviews: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; review deletion rolled back.");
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
        const snapshot = get().enquiries;
        set((state) => ({
          enquiries: state.enquiries.map((item) =>
            item.id === enquiryId ? { ...item, status } : item,
          ),
        }));
        if (isFirebaseConfigured) {
          void updateFirestoreEnquiryStatus(enquiryId, status).catch((err) => {
            console.error(err);
            set({ enquiries: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; enquiry status rolled back.");
          });
        }
      },
      addSubscriber: (email) => {
        const clean = email.trim().toLowerCase();
        const existing = get().subscribers;
        if (existing.includes(clean)) return false;
        set({ subscribers: [clean, ...existing] });
        if (isFirebaseConfigured) {
          void addFirestoreSubscriber(clean).catch((err) => {
            console.error(err);
            set({ subscribers: existing });
            useCommerceStore
              .getState()
              .setToast("Could not save subscription to cloud. Please try again.");
          });
        }
        return true;
      },
      saveSettings: (settings) => {
        const snapshot = get().settings;
        set({ settings });
        if (isFirebaseConfigured) {
          void saveFirestoreStoreSettings(settings).catch((err) => {
            console.error(err);
            set({ settings: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; settings rolled back.");
          });
        }
      },
      toggleCatalogVisibility: (catalogName) => {
        const clean = catalogName.trim();
        if (!clean) return false;
        const snapshot = get().settings;
        const current = snapshot.hiddenCatalogs ?? [];
        const currentlyHidden = current.some((c) => c.toLowerCase() === clean.toLowerCase());
        const nextHidden = currentlyHidden
          ? current.filter((c) => c.toLowerCase() !== clean.toLowerCase())
          : [...current, clean];
        const nextSettings: StoreSettings = {
          ...snapshot,
          hiddenCatalogs: nextHidden,
        };
        set({ settings: nextSettings });
        if (isFirebaseConfigured) {
          void saveFirestoreStoreSettings(nextSettings).catch((err) => {
            console.error(err);
            set({ settings: snapshot });
            useCommerceStore
              .getState()
              .setToast("Cloud sync failed; catalog visibility rolled back.");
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
                homeBannerEnabled: Boolean(persisted.settings.homeBannerEnabled),
                homeBanners: normalizeHomeBanners(persisted.settings.homeBanners),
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
