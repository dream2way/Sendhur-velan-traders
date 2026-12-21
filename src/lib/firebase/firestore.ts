import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type { Product } from "@/data/products";
import { getFirebaseServices } from "@/lib/firebase/config";
import type {
  AdminOrder,
  Coupon,
  Customer,
  Enquiry,
  EnquiryStatus,
  OrderStatus,
  ReturnRequest,
  ReturnStatus,
  Review,
  StoreSettings,
} from "@/store/admin-store";
import type { SavedAddress, UserRole } from "@/store/auth-store";
import type { CartLine } from "@/store/commerce-store";

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(stripUndefined) as T;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, stripUndefined(v)]);
    return Object.fromEntries(entries) as T;
  }
  return value;
}

function docKeyFromEmail(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");
}

// ---------- Subscriptions ----------

export function subscribeProducts(
  onData: (products: Product[]) => void,
  onLoaded?: () => void,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) {
    onLoaded?.();
    return () => {};
  }
  let hasSeenNonEmpty = false;
  return onSnapshot(
    collection(services.db, "products"),
    (snap) => {
      onLoaded?.();
      if (snap.empty) {
        if (hasSeenNonEmpty) onData([]);
        return;
      }
      hasSeenNonEmpty = true;
      const list = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
      onData(list);
    },
    () => {
      onLoaded?.();
    },
  );
}

export function subscribeCoupons(onData: (coupons: Coupon[]) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  let hasSeenNonEmpty = false;
  return onSnapshot(
    collection(services.db, "coupons"),
    (snap) => {
      if (snap.empty) {
        if (hasSeenNonEmpty || !snap.metadata.fromCache) onData([]);
        return;
      }
      hasSeenNonEmpty = true;
      onData(snap.docs.map((d) => ({ ...(d.data() as Coupon), id: d.id })));
    },
    (error) => {
      console.error("Failed to subscribe to coupons:", error);
    },
  );
}

export function subscribeReviews(
  onData: (reviews: Review[]) => void,
  includePending = false,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  let hasSeenNonEmpty = false;
  const source = includePending
    ? collection(services.db, "reviews")
    : query(collection(services.db, "reviews"), where("approved", "==", true));
  return onSnapshot(
    source,
    (snap) => {
      if (snap.empty) {
        if (hasSeenNonEmpty || !snap.metadata.fromCache) onData([]);
        return;
      }
      hasSeenNonEmpty = true;
      onData(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
    },
    (error) => {
      console.error("Failed to subscribe to reviews:", error);
    },
  );
}

export function subscribeStoreSettings(onData: (settings: StoreSettings) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onSnapshot(
    doc(services.db, "settings", "store"),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<StoreSettings>;
      onData({
        storeName: data.storeName ?? "Sendhur Velan Traders",
        supportEmail:
          data.supportEmail && data.supportEmail !== "concierge@sendhurvelantraders.com"
            ? data.supportEmail
            : "senthurvelantradersofficial@gmail.com",
        orderNotice:
          data.orderNotice ??
          "White-glove delivery scheduling is confirmed within 2 hours of order placement.",
        freeDeliveryThreshold:
          typeof data.freeDeliveryThreshold === "number" ? data.freeDeliveryThreshold : 10000,
        ordersEnabled: data.ordersEnabled !== false,
        deliverySetupEnabled: data.deliverySetupEnabled !== false,
        hiddenCatalogs: Array.isArray(data.hiddenCatalogs) ? data.hiddenCatalogs : [],
        customCatalogs: Array.isArray(data.customCatalogs) ? data.customCatalogs : [],
        removedCatalogs: Array.isArray(data.removedCatalogs) ? data.removedCatalogs : [],
      });
    },
    (error) => {
      console.error("Failed to subscribe to store settings:", error);
    },
  );
}

export function subscribeAllOrders(onData: (orders: AdminOrder[]) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onSnapshot(
    collection(services.db, "orders"),
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as AdminOrder), id: d.id }));
      list.sort((a, b) => (b.id > a.id ? 1 : -1));
      onData(list);
    },
    (error) => {
      console.error("Failed to subscribe to all orders:", error);
    },
  );
}

export function subscribeUserOrders(
  email: string,
  onData: (orders: AdminOrder[]) => void,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services || !email) return () => {};
  const q = query(
    collection(services.db, "orders"),
    where("email", "==", email.trim().toLowerCase()),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as AdminOrder), id: d.id }));
      list.sort((a, b) => (b.id > a.id ? 1 : -1));
      onData(list);
    },
    (error) => {
      console.error("Failed to subscribe to user orders:", error);
    },
  );
}

export function subscribeCustomers(onData: (customers: Customer[]) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onSnapshot(
    collection(services.db, "customers"),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as Customer), id: d.id })));
    },
    (error) => {
      console.error("Failed to subscribe to customers:", error);
    },
  );
}

export function subscribeEnquiries(onData: (enquiries: Enquiry[]) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onSnapshot(
    collection(services.db, "enquiries"),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as Enquiry), id: d.id })));
    },
    (error) => {
      console.error("Failed to subscribe to enquiries:", error);
    },
  );
}

export function subscribeAllReturns(onData: (returns: ReturnRequest[]) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onSnapshot(
    collection(services.db, "returns"),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ReturnRequest), id: d.id })));
    },
    (error) => {
      console.error("Failed to subscribe to all returns:", error);
    },
  );
}

export function subscribeUserReturns(
  email: string,
  onData: (returns: ReturnRequest[]) => void,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services || !email) return () => {};
  const q = query(
    collection(services.db, "returns"),
    where("email", "==", email.trim().toLowerCase()),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ReturnRequest), id: d.id })));
    },
    (error) => {
      console.error("Failed to subscribe to user returns:", error);
    },
  );
}

export function subscribeSubscribers(onData: (emails: string[]) => void): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onSnapshot(
    collection(services.db, "subscribers"),
    (snap) => {
      onData(
        snap.docs.map((d) => String((d.data() as { email?: string }).email ?? "")).filter(Boolean),
      );
    },
    (error) => {
      console.error("Failed to subscribe to subscribers:", error);
    },
  );
}

// ---------- Mutations ----------

export async function upsertFirestoreProduct(product: Product) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(doc(services.db, "products", product.id), stripUndefined(product));
}

export async function deleteFirestoreProduct(productId: string) {
  const services = getFirebaseServices();
  if (!services) return;
  await deleteDoc(doc(services.db, "products", productId));
}

type BatchOp =
  | { type: "set"; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
  | { type: "delete"; ref: ReturnType<typeof doc> };

async function commitInChunks(
  db: NonNullable<ReturnType<typeof getFirebaseServices>>["db"],
  ops: BatchOp[],
) {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + CHUNK_SIZE)) {
      if (op.type === "delete") {
        batch.delete(op.ref);
      } else {
        batch.set(op.ref, op.data);
      }
    }
    await batch.commit();
  }
}

export async function resetFirestoreProducts(products: Product[]) {
  const services = getFirebaseServices();
  if (!services) return;
  const existing = await getDocs(collection(services.db, "products"));
  const seedIds = new Set(products.map((p) => p.id));
  const ops: BatchOp[] = [];
  for (const existingDoc of existing.docs) {
    if (!seedIds.has(existingDoc.id)) {
      ops.push({ type: "delete", ref: existingDoc.ref });
    }
  }
  for (const product of products) {
    ops.push({
      type: "set",
      ref: doc(services.db, "products", product.id),
      data: stripUndefined(product) as unknown as Record<string, unknown>,
    });
  }
  await commitInChunks(services.db, ops);
}

export async function adjustFirestoreStock(
  products: Product[],
  items: Array<{ productId: string; quantity: number }>,
  direction: -1 | 1,
) {
  const services = getFirebaseServices();
  if (!services) return;
  const batch = writeBatch(services.db);
  let hasWrites = false;

  for (const product of products) {
    const qty = items
      .filter((i) => i.productId === product.id)
      .reduce((sum, i) => sum + i.quantity, 0);
    if (!qty || product.stock === "Made to order") continue;

    const current = product.stockCount ?? 10;
    const nextCount = Math.max(0, current + direction * qty);
    const nextStock: Product["stock"] = nextCount === 0 ? "Out of stock" : "In stock";
    batch.update(doc(services.db, "products", product.id), {
      stockCount: nextCount,
      stock: nextStock,
      "specifications.availability": nextStock,
    });
    hasWrites = true;
  }

  if (hasWrites) {
    await batch.commit();
  }
}

export async function fetchFirestoreOrderById(orderId: string): Promise<AdminOrder | null> {
  const services = getFirebaseServices();
  const cleanId = orderId.trim().toUpperCase();
  if (!services || !cleanId || cleanId.includes("/")) return null;
  try {
    const snap = await getDoc(doc(services.db, "orders", cleanId));
    if (snap.exists()) {
      return { ...(snap.data() as AdminOrder), id: snap.id };
    }
  } catch {
    // Unauthenticated guests fall back to the sanitized Cloud Function tracking endpoint.
  }
  try {
    const res = await fetch(`/api/orders/track?orderId=${encodeURIComponent(cleanId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { order?: AdminOrder };
    return data.order ?? null;
  } catch {
    return null;
  }
}

export async function persistOrderToFirestore(
  order: AdminOrder,
  customerRecord?: Customer,
  updatedCoupon?: Coupon,
) {
  const services = getFirebaseServices();
  if (!services) return;
  const batch = writeBatch(services.db);
  const normalizedOrder: AdminOrder = {
    ...order,
    email: order.email?.trim().toLowerCase(),
  };
  batch.set(doc(services.db, "orders", order.id), stripUndefined(normalizedOrder));

  if (customerRecord) {
    batch.set(
      doc(services.db, "customers", customerRecord.id),
      stripUndefined({
        ...customerRecord,
        email: customerRecord.email.trim().toLowerCase(),
      }),
      { merge: true },
    );
  }
  await batch.commit();

  if (updatedCoupon) {
    try {
      const couponRef = doc(services.db, "coupons", updatedCoupon.id);
      const couponSnap = await getDoc(couponRef);
      if (couponSnap.exists()) {
        const data = couponSnap.data() as Partial<Coupon>;
        const currentUses = Number(data.uses ?? 0);
        const cap = Number(data.limit ?? updatedCoupon.limit ?? 0);
        if (currentUses < cap) {
          await updateDoc(couponRef, { uses: currentUses + 1 });
        }
      }
    } catch (error) {
      console.error("Could not update coupon usage counter:", error);
    }
  }
}

export async function updateFirestoreOrderStatus(orderId: string, status: OrderStatus) {
  const services = getFirebaseServices();
  if (!services) return;
  await updateDoc(doc(services.db, "orders", orderId), { status });
}

export async function upsertFirestoreCoupon(coupon: Coupon) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(doc(services.db, "coupons", coupon.id), stripUndefined(coupon));
}

export async function deleteFirestoreCoupon(couponId: string) {
  const services = getFirebaseServices();
  if (!services) return;
  await deleteDoc(doc(services.db, "coupons", couponId));
}

export async function upsertFirestoreReview(review: Review) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(doc(services.db, "reviews", review.id), stripUndefined(review));
}

export async function deleteFirestoreReview(reviewId: string) {
  const services = getFirebaseServices();
  if (!services) return;
  await deleteDoc(doc(services.db, "reviews", reviewId));
}

export async function upsertFirestoreEnquiry(enquiry: Enquiry) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(doc(services.db, "enquiries", enquiry.id), stripUndefined(enquiry));
}

export async function updateFirestoreEnquiryStatus(enquiryId: string, status: EnquiryStatus) {
  const services = getFirebaseServices();
  if (!services) return;
  await updateDoc(doc(services.db, "enquiries", enquiryId), { status });
}

export async function upsertFirestoreReturn(ret: ReturnRequest) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(
    doc(services.db, "returns", ret.id),
    stripUndefined({ ...ret, email: ret.email.trim().toLowerCase() }),
  );
}

export async function updateFirestoreReturnStatus(returnId: string, status: ReturnStatus) {
  const services = getFirebaseServices();
  if (!services) return;
  await updateDoc(doc(services.db, "returns", returnId), { status });
}

export async function addFirestoreSubscriber(email: string) {
  const services = getFirebaseServices();
  if (!services) return;
  const clean = email.trim().toLowerCase();
  try {
    await setDoc(doc(services.db, "subscribers", docKeyFromEmail(clean)), {
      email: clean,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    const code = (err as { code?: string })?.code ?? "";
    // Existing subscriber doc cannot be overwritten by public clients; treat as already subscribed.
    if (!code.includes("permission-denied")) {
      throw err;
    }
  }
}

export async function saveFirestoreStoreSettings(settings: StoreSettings) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(doc(services.db, "settings", "store"), stripUndefined(settings));
}

// ---------- User Profiles & Cart Sync ----------

export type FirestoreUserDoc = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  addresses: SavedAddress[];
  cart?: CartLine[];
  wishlist?: string[];
};

export async function getOrCreateUserDoc(
  uid: string,
  defaults: Omit<FirestoreUserDoc, "id">,
): Promise<FirestoreUserDoc> {
  const services = getFirebaseServices();
  if (!services) {
    return { id: uid, ...defaults };
  }
  const ref = doc(services.db, "users", uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data() as Partial<FirestoreUserDoc>;
    const merged: FirestoreUserDoc = {
      id: uid,
      name: data.name || defaults.name,
      email: data.email || defaults.email,
      phone: data.phone || defaults.phone,
      role: data.role === "admin" || defaults.role === "admin" ? "admin" : "customer",
      addresses: Array.isArray(data.addresses) ? data.addresses : [],
      cart: Array.isArray(data.cart) ? data.cart : undefined,
      wishlist: Array.isArray(data.wishlist) ? data.wishlist : undefined,
    };
    if (defaults.role === "admin" && data.role !== "admin") {
      try {
        await updateDoc(ref, { role: "admin" });
      } catch {
        // Ignore if Firestore security rules require email verification first.
      }
    }
    return merged;
  }
  const created: FirestoreUserDoc = { id: uid, ...defaults };
  await setDoc(ref, stripUndefined(created));
  return created;
}

export async function getUserCommerceFromFirestore(
  uid: string,
): Promise<{ cart: CartLine[]; wishlist: string[] }> {
  const services = getFirebaseServices();
  if (!services) return { cart: [], wishlist: [] };
  const snap = await getDoc(doc(services.db, "users", uid));
  if (!snap.exists()) return { cart: [], wishlist: [] };
  const data = snap.data() as Partial<FirestoreUserDoc>;
  return {
    cart: Array.isArray(data.cart) ? data.cart : [],
    wishlist: Array.isArray(data.wishlist) ? data.wishlist : [],
  };
}

export async function updateUserAddressesInFirestore(uid: string, addresses: SavedAddress[]) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(
    doc(services.db, "users", uid),
    { addresses: stripUndefined(addresses) },
    { merge: true },
  );
}

export async function updateUserCommerceInFirestore(
  uid: string,
  cart: CartLine[],
  wishlist: string[],
) {
  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(
    doc(services.db, "users", uid),
    { cart: stripUndefined(cart), wishlist },
    { merge: true },
  );
}

// ---------- Database Seeding ----------

export async function seedFirestoreIfNeeded(payload: {
  products: Product[];
  coupons: Coupon[];
  reviews: Review[];
  orders: AdminOrder[];
  customers: Customer[];
  enquiries: Enquiry[];
  returns: ReturnRequest[];
  subscribers: string[];
  settings: StoreSettings;
  force?: boolean;
}): Promise<{ seeded: boolean; count: number }> {
  const services = getFirebaseServices();
  if (!services) return { seeded: false, count: 0 };

  if (!payload.force) {
    const existingProducts = await getDocs(collection(services.db, "products"));
    if (!existingProducts.empty) {
      return { seeded: false, count: existingProducts.size };
    }
  }

  const ops: BatchOp[] = [];
  for (const product of payload.products) {
    ops.push({
      type: "set",
      ref: doc(services.db, "products", product.id),
      data: stripUndefined(product) as unknown as Record<string, unknown>,
    });
  }
  for (const coupon of payload.coupons) {
    ops.push({
      type: "set",
      ref: doc(services.db, "coupons", coupon.id),
      data: stripUndefined(coupon) as unknown as Record<string, unknown>,
    });
  }
  for (const review of payload.reviews) {
    ops.push({
      type: "set",
      ref: doc(services.db, "reviews", review.id),
      data: stripUndefined(review) as unknown as Record<string, unknown>,
    });
  }
  for (const order of payload.orders) {
    ops.push({
      type: "set",
      ref: doc(services.db, "orders", order.id),
      data: stripUndefined({
        ...order,
        email: order.email?.toLowerCase(),
      }) as unknown as Record<string, unknown>,
    });
  }
  for (const customer of payload.customers) {
    ops.push({
      type: "set",
      ref: doc(services.db, "customers", customer.id),
      data: stripUndefined(customer) as unknown as Record<string, unknown>,
    });
  }
  for (const enquiry of payload.enquiries) {
    ops.push({
      type: "set",
      ref: doc(services.db, "enquiries", enquiry.id),
      data: stripUndefined(enquiry) as unknown as Record<string, unknown>,
    });
  }
  for (const ret of payload.returns) {
    ops.push({
      type: "set",
      ref: doc(services.db, "returns", ret.id),
      data: stripUndefined(ret) as unknown as Record<string, unknown>,
    });
  }
  for (const email of payload.subscribers) {
    const clean = email.trim().toLowerCase();
    ops.push({
      type: "set",
      ref: doc(services.db, "subscribers", docKeyFromEmail(clean)),
      data: {
        email: clean,
        createdAt: new Date().toISOString(),
      },
    });
  }
  ops.push({
    type: "set",
    ref: doc(services.db, "settings", "store"),
    data: stripUndefined(payload.settings) as unknown as Record<string, unknown>,
  });

  await commitInChunks(services.db, ops);
  return { seeded: true, count: payload.products.length };
}
