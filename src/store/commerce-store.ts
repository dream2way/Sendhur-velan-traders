"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = {
  lineId: string;
  productId: string;
  size: string;
  thickness: string;
  firmness: string;
  color?: string;
  quantity: number;
};

type Toast = { id: number; message: string } | null;

type CommerceState = {
  ownerUid: string | null;
  cart: CartLine[];
  buyNowItem: CartLine | null;
  wishlist: string[];
  compareIds: string[];
  toast: Toast;
  conciergeOpen: boolean;
  conciergeTopic: string;
  addToCart: (line: Omit<CartLine, "lineId">) => void;
  startBuyNow: (line: Omit<CartLine, "lineId">) => void;
  updateBuyNowQuantity: (quantity: number) => void;
  clearBuyNow: () => void;
  updateQuantity: (lineId: string, quantity: number) => void;
  removeFromCart: (lineId: string) => void;
  removeLinesFromCart: (lineIds: string[]) => void;
  clearCart: () => void;
  hydrateCloudCommerce: (
    uid: string,
    cloudCart?: CartLine[],
    cloudWishlist?: string[],
    preserveLocalChanges?: boolean,
  ) => void;
  clearSessionCommerce: () => void;
  toggleWishlist: (productId: string) => void;
  toggleCompare: (productId: string, validProductIds?: string[]) => void;
  clearCompare: () => void;
  setToast: (message: string) => void;
  dismissToast: () => void;
  openConcierge: (topic?: string) => void;
  closeConcierge: () => void;
};

export const useCommerceStore = create<CommerceState>()(
  persist(
    (set) => ({
      ownerUid: null,
      cart: [],
      buyNowItem: null,
      wishlist: [],
      compareIds: [],
      toast: null,
      conciergeOpen: false,
      conciergeTopic: "Custom Bespoke Bed Dimensions",
      addToCart: (line) =>
        set((state) => {
          const safeQuantity = Math.max(1, Math.floor(line.quantity || 1));
          const found = state.cart.find(
            (entry) =>
              entry.productId === line.productId &&
              entry.size === line.size &&
              entry.thickness === line.thickness &&
              entry.firmness === line.firmness &&
              (entry.color ?? "") === (line.color ?? ""),
          );
          const cart = found
            ? state.cart.map((entry) =>
                entry.lineId === found.lineId
                  ? { ...entry, quantity: entry.quantity + safeQuantity }
                  : entry,
              )
            : [
                ...state.cart,
                {
                  ...line,
                  quantity: safeQuantity,
                  lineId: `${line.productId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                },
              ];
          return {
            cart,
            toast: { id: Date.now(), message: "Added to your royal shopping bag." },
          };
        }),
      startBuyNow: (line) =>
        set({
          buyNowItem: {
            ...line,
            quantity: Math.max(1, Math.floor(line.quantity || 1)),
            lineId: `buy-now-${line.productId}-${Date.now()}`,
          },
        }),
      updateBuyNowQuantity: (quantity) =>
        set((state) => {
          const safeQuantity = Number.isFinite(quantity) ? Math.floor(quantity) : 0;
          return {
            buyNowItem:
              !state.buyNowItem || safeQuantity < 1
                ? null
                : { ...state.buyNowItem, quantity: safeQuantity },
          };
        }),
      clearBuyNow: () => set({ buyNowItem: null }),
      updateQuantity: (lineId, quantity) =>
        set((state) => {
          const safeQuantity = Number.isFinite(quantity) ? Math.floor(quantity) : 0;
          return {
            cart:
              safeQuantity < 1
                ? state.cart.filter((line) => line.lineId !== lineId)
                : state.cart.map((line) =>
                    line.lineId === lineId ? { ...line, quantity: safeQuantity } : line,
                  ),
          };
        }),
      removeFromCart: (lineId) =>
        set((state) => ({
          cart: state.cart.filter((line) => line.lineId !== lineId),
          toast: { id: Date.now(), message: "Item removed from your bag." },
        })),
      removeLinesFromCart: (lineIds) =>
        set((state) => {
          const removeSet = new Set(lineIds);
          return {
            cart: state.cart.filter((line) => !removeSet.has(line.lineId)),
          };
        }),
      clearCart: () => set({ cart: [] }),
      hydrateCloudCommerce: (
        uid,
        cloudCart = [],
        cloudWishlist = [],
        preserveLocalChanges = false,
      ) =>
        set((state) => {
          // Merge local items only when transitioning from an anonymous guest session (!ownerUid),
          // or when the same account mutated cart/wishlist while the async cloud fetch was in flight.
          const shouldMergeWithLocal =
            state.ownerUid === null || (state.ownerUid === uid && preserveLocalChanges);
          if (!shouldMergeWithLocal) {
            return {
              ownerUid: uid,
              cart: cloudCart,
              wishlist: cloudWishlist,
            };
          }
          const mergedCart = [...state.cart];
          for (const remote of cloudCart) {
            const matchIdx = mergedCart.findIndex(
              (local) =>
                local.productId === remote.productId &&
                local.size === remote.size &&
                local.thickness === remote.thickness &&
                local.firmness === remote.firmness &&
                (local.color ?? "") === (remote.color ?? ""),
            );
            if (matchIdx >= 0) {
              mergedCart[matchIdx] = {
                ...mergedCart[matchIdx],
                quantity: Math.max(mergedCart[matchIdx].quantity, remote.quantity),
              };
            } else {
              mergedCart.push(remote);
            }
          }
          const mergedWishlist = Array.from(new Set([...state.wishlist, ...cloudWishlist]));
          return {
            ownerUid: uid,
            cart: mergedCart,
            wishlist: mergedWishlist,
          };
        }),
      clearSessionCommerce: () => set({ ownerUid: null, cart: [], buyNowItem: null, wishlist: [] }),
      toggleWishlist: (productId) =>
        set((state) => {
          const saved = state.wishlist.includes(productId);
          return {
            wishlist: saved
              ? state.wishlist.filter((id) => id !== productId)
              : [...state.wishlist, productId],
            toast: {
              id: Date.now(),
              message: saved ? "Removed from your wishlist." : "Saved to your wishlist.",
            },
          };
        }),
      toggleCompare: (productId, validProductIds) =>
        set((state) => {
          const baseCompare = validProductIds
            ? state.compareIds.filter((id) => validProductIds.includes(id))
            : state.compareIds;
          const exists = baseCompare.includes(productId);
          if (exists) {
            return {
              compareIds: baseCompare.filter((id) => id !== productId),
              toast: { id: Date.now(), message: "Removed from mattress comparison." },
            };
          }
          if (baseCompare.length >= 3) {
            return {
              compareIds: baseCompare,
              toast: { id: Date.now(), message: "You can compare up to 3 sleep systems at once." },
            };
          }
          return {
            compareIds: [...baseCompare, productId],
            toast: { id: Date.now(), message: "Added to mattress comparison." },
          };
        }),
      clearCompare: () => set({ compareIds: [] }),
      setToast: (message) => set({ toast: { id: Date.now(), message } }),
      dismissToast: () => set({ toast: null }),
      openConcierge: (topic = "Custom Bespoke Bed Dimensions") =>
        set({ conciergeOpen: true, conciergeTopic: topic }),
      closeConcierge: () => set({ conciergeOpen: false }),
    }),
    {
      name: "svt-commerce",
      partialize: (state) => ({
        ownerUid: state.ownerUid ?? null,
        cart: Array.isArray(state.cart) ? state.cart : [],
        buyNowItem: state.buyNowItem ?? null,
        wishlist: Array.isArray(state.wishlist) ? state.wishlist : [],
        compareIds: Array.isArray(state.compareIds) ? state.compareIds : [],
      }),
    },
  ),
);
