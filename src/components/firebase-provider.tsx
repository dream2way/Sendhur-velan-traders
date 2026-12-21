"use client";

import { useEffect, useRef } from "react";
import { subscribeFirebaseAuth } from "@/lib/firebase/auth";
import { initFirebaseAnalytics, isFirebaseConfigured } from "@/lib/firebase/config";
import {
  getUserCommerceFromFirestore,
  subscribeAllOrders,
  subscribeAllReturns,
  subscribeCoupons,
  subscribeCustomers,
  subscribeEnquiries,
  subscribeProducts,
  subscribeReviews,
  subscribeStoreSettings,
  subscribeSubscribers,
  subscribeUserOrders,
  subscribeUserReturns,
  updateUserCommerceInFirestore,
} from "@/lib/firebase/firestore";
import { useAdminStore } from "@/store/admin-store";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

export function FirebaseProvider() {
  const user = useAuthStore((state) => state.user);
  const setSessionUser = useAuthStore((state) => state.setSessionUser);
  const setProducts = useProductStore((state) => state.setProducts);
  const setCustomCatalogsFromCloud = useProductStore((state) => state.setCustomCatalogsFromCloud);
  const setRemovedCatalogsFromCloud = useProductStore((state) => state.setRemovedCatalogsFromCloud);
  const markCloudLoaded = useProductStore((state) => state.markCloudLoaded);

  const setOrders = useAdminStore((state) => state.setOrders);
  const setCustomers = useAdminStore((state) => state.setCustomers);
  const setCoupons = useAdminStore((state) => state.setCoupons);
  const setReviews = useAdminStore((state) => state.setReviews);
  const setEnquiries = useAdminStore((state) => state.setEnquiries);
  const setReturns = useAdminStore((state) => state.setReturns);
  const setSubscribers = useAdminStore((state) => state.setSubscribers);
  const setSettings = useAdminStore((state) => state.setSettings);
  const setAdminSessionActive = useAdminStore((state) => state.setAdminSessionActive);
  const cloudCustomCatalogs = useAdminStore((state) => state.settings.customCatalogs);
  const cloudRemovedCatalogs = useAdminStore((state) => state.settings.removedCatalogs);

  const cart = useCommerceStore((state) => state.cart);
  const wishlist = useCommerceStore((state) => state.wishlist);
  const hydrateCloudCommerce = useCommerceStore((state) => state.hydrateCloudCommerce);
  const commerceReadyUidRef = useRef<string | null>(null);
  const lastSyncedCommerceRef = useRef<string>("");
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) return;

    void initFirebaseAnalytics();

    const unsubAuth = subscribeFirebaseAuth((sessionUser) => {
      setSessionUser(sessionUser);
    });
    const unsubProducts = subscribeProducts(setProducts, markCloudLoaded);
    const unsubCoupons = subscribeCoupons(setCoupons);
    const unsubSettings = subscribeStoreSettings(setSettings);

    return () => {
      unsubAuth();
      unsubProducts();
      unsubCoupons();
      unsubSettings();
    };
  }, [setSessionUser, setProducts, markCloudLoaded, setCoupons, setSettings]);

  useEffect(() => {
    if (!isFirebaseConfigured || !cloudCustomCatalogs) return;
    setCustomCatalogsFromCloud(cloudCustomCatalogs);
  }, [cloudCustomCatalogs, setCustomCatalogsFromCloud]);

  useEffect(() => {
    if (!isFirebaseConfigured || !cloudRemovedCatalogs) return;
    setRemovedCatalogsFromCloud(cloudRemovedCatalogs);
  }, [cloudRemovedCatalogs, setRemovedCatalogsFromCloud]);

  // Subscribe to approved reviews publicly, or all reviews (including pending) for admins.
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const isAdmin = user?.role === "admin";
    return subscribeReviews(setReviews, isAdmin);
  }, [user?.role, setReviews]);

  // Subscribe to role-scoped collections (full admin feeds vs customer's own orders/returns).
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const previousUserId = prevUserIdRef.current;
    prevUserIdRef.current = user?.id ?? null;

    if (!user) {
      setAdminSessionActive(false);
      setCustomers([]);
      setEnquiries([]);
      setSubscribers([]);
      // Only clear orders/returns when transitioning out of an authenticated session so guest
      // tracking and return submissions persist across page reloads.
      if (previousUserId) {
        setOrders([]);
        setReturns([]);
      }
      return;
    }

    if (user.role === "admin") {
      setAdminSessionActive(true);
      const unsubOrders = subscribeAllOrders(setOrders);
      const unsubCustomers = subscribeCustomers(setCustomers);
      const unsubEnquiries = subscribeEnquiries(setEnquiries);
      const unsubReturns = subscribeAllReturns(setReturns);
      const unsubSubs = subscribeSubscribers(setSubscribers);
      return () => {
        unsubOrders();
        unsubCustomers();
        unsubEnquiries();
        unsubReturns();
        unsubSubs();
      };
    }

    setAdminSessionActive(false);
    setCustomers([]);
    setEnquiries([]);
    setSubscribers([]);
    const unsubUserOrders = subscribeUserOrders(user.email, setOrders);
    const unsubUserReturns = subscribeUserReturns(user.email, setReturns);
    return () => {
      unsubUserOrders();
      unsubUserReturns();
    };
  }, [
    user,
    setAdminSessionActive,
    setOrders,
    setCustomers,
    setEnquiries,
    setReturns,
    setSubscribers,
  ]);

  // Hydrate/merge signed-in user's saved cloud cart & wishlist before enabling write-back sync.
  useEffect(() => {
    commerceReadyUidRef.current = null;
    lastSyncedCommerceRef.current = "";
    if (!isFirebaseConfigured || !user?.id) {
      return;
    }
    const activeUid = user.id;
    let cancelled = false;
    void getUserCommerceFromFirestore(activeUid)
      .then((cloud) => {
        if (cancelled) return;
        hydrateCloudCommerce(activeUid, cloud.cart, cloud.wishlist);
        commerceReadyUidRef.current = activeUid;
        const latest = useCommerceStore.getState();
        const sig = JSON.stringify({ cart: latest.cart, wishlist: latest.wishlist });
        const cloudSig = JSON.stringify({ cart: cloud.cart, wishlist: cloud.wishlist });
        lastSyncedCommerceRef.current = sig;
        if (sig !== cloudSig) {
          void updateUserCommerceInFirestore(activeUid, latest.cart, latest.wishlist).catch(
            console.error,
          );
        }
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) {
          commerceReadyUidRef.current = activeUid;
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, hydrateCloudCommerce]);

  // Sync signed-in customer's cart & wishlist to Firestore users/{uid}.
  useEffect(() => {
    if (!isFirebaseConfigured || !user?.id || commerceReadyUidRef.current !== user.id) return;
    const sig = JSON.stringify({ cart, wishlist });
    if (sig === lastSyncedCommerceRef.current) return;
    lastSyncedCommerceRef.current = sig;
    void updateUserCommerceInFirestore(user.id, cart, wishlist).catch(console.error);
  }, [user?.id, cart, wishlist]);

  return null;
}
