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
import { useCommerceStore } from "@/store/commerce-store";

type ProductStore = {
  products: Product[];
  customCatalogs: string[];
  cloudLoaded: boolean;
  setProducts: (products: Product[]) => void;
  markCloudLoaded: () => void;
  addCatalog: (name: string) => void;
  saveProduct: (product: Product) => void;
  removeProduct: (productId: string) => void;
  adjustStock: (items: Array<{ productId: string; quantity: number }>, direction: -1 | 1) => void;
  resetProducts: () => void;
};

export const useProductStore = create<ProductStore>()(
  persist(
    (set, get) => ({
      products: seedProducts,
      customCatalogs: [],
      cloudLoaded: false,
      setProducts: (products) => set({ products, cloudLoaded: true }),
      markCloudLoaded: () => set({ cloudLoaded: true }),
      addCatalog: (name) => {
        const clean = name.trim();
        if (!clean) return;
        set((state) => {
          const exists = state.customCatalogs.some((c) => c.toLowerCase() === clean.toLowerCase());
          if (exists) return state;
          return { customCatalogs: [...state.customCatalogs, clean] };
        });
      },
      saveProduct: (product) => {
        set((state) => {
          const catalogExists = state.customCatalogs.some(
            (c) => c.toLowerCase() === product.category.toLowerCase(),
          );
          return {
            products: state.products.some((item) => item.id === product.id)
              ? state.products.map((item) => (item.id === product.id ? product : item))
              : [product, ...state.products],
            customCatalogs: catalogExists
              ? state.customCatalogs
              : [...state.customCatalogs, product.category],
          };
        });
        if (isFirebaseConfigured) {
          void upsertFirestoreProduct(product).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Saved locally, but cloud sync failed. Check admin login/permissions.");
          });
        }
      },
      removeProduct: (productId) => {
        set((state) => ({
          products: state.products.filter((product) => product.id !== productId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreProduct(productId).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Removed locally, but cloud sync failed. Check admin permissions.");
          });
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
        set({ products: seedProducts, customCatalogs: [] });
        if (isFirebaseConfigured) {
          void resetFirestoreProducts(seedProducts).catch(console.error);
        }
      },
    }),
    {
      name: "svt-products",
      partialize: (state) => ({
        products: state.products,
        customCatalogs: state.customCatalogs,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<ProductStore> | undefined) ?? {};
        const list = Array.isArray(persisted.products) ? persisted.products : currentState.products;
        const customCatalogs = Array.isArray(persisted.customCatalogs)
          ? persisted.customCatalogs
          : [];
        return {
          ...currentState,
          ...persisted,
          customCatalogs,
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
