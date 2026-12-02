"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { products as seedProducts, type Product } from "@/data/products";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import {
  adjustFirestoreStock,
  deleteFirestoreProduct,
  resetFirestoreProducts,
  upsertFirestoreProduct,
} from "@/lib/firebase/firestore";

type ProductStore = {
  products: Product[];
  cloudLoaded: boolean;
  setProducts: (products: Product[]) => void;
  markCloudLoaded: () => void;
  saveProduct: (product: Product) => void;
  removeProduct: (productId: string) => void;
  adjustStock: (items: Array<{ productId: string; quantity: number }>, direction: -1 | 1) => void;
  resetProducts: () => void;
};

export const useProductStore = create<ProductStore>()(
  persist(
    (set, get) => ({
      products: seedProducts,
      cloudLoaded: false,
      setProducts: (products) => set({ products, cloudLoaded: true }),
      markCloudLoaded: () => set({ cloudLoaded: true }),
      saveProduct: (product) => {
        set((state) => ({
          products: state.products.some((item) => item.id === product.id)
            ? state.products.map((item) => (item.id === product.id ? product : item))
            : [product, ...state.products],
        }));
        if (isFirebaseConfigured) {
          void upsertFirestoreProduct(product).catch(console.error);
        }
      },
      removeProduct: (productId) => {
        set((state) => ({
          products: state.products.filter((product) => product.id !== productId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreProduct(productId).catch(console.error);
        }
      },
      adjustStock: (items, direction) => {
        const snapshot = get().products;
        set((state) => ({
          products: state.products.map((product) => {
            const totalQty = items
              .filter((item) => item.productId === product.id)
              .reduce((sum, item) => sum + item.quantity, 0);
            if (!totalQty || product.stock === "Made to order") return product;
            const currentCount = product.stockCount ?? 10;
            const nextCount = Math.max(0, currentCount + direction * totalQty);
            const nextStock: Product["stock"] = nextCount === 0 ? "Out of stock" : "In stock";
            return {
              ...product,
              stockCount: nextCount,
              stock: nextStock,
              specifications: {
                ...product.specifications,
                availability: nextStock,
              },
            };
          }),
        }));
        if (isFirebaseConfigured) {
          void adjustFirestoreStock(snapshot, items, direction).catch(console.error);
        }
      },
      resetProducts: () => {
        set({ products: seedProducts });
        if (isFirebaseConfigured) {
          void resetFirestoreProducts(seedProducts).catch(console.error);
        }
      },
    }),
    {
      name: "svt-products",
      partialize: (state) => ({ products: state.products }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<ProductStore> | undefined) ?? {};
        const list = Array.isArray(persisted.products) ? persisted.products : currentState.products;
        return {
          ...currentState,
          ...persisted,
          products: list.map((p) => {
            const seed = seedProducts.find((s) => s.id === p.id);
            return {
              ...seed,
              ...p,
              stockCount: p.stockCount ?? seed?.stockCount ?? (p.stock === "In stock" ? 12 : 6),
              variantPrices: p.variantPrices ?? {},
            };
          }),
        };
      },
    },
  ),
);
