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

export const DEFAULT_CATALOGS = [
  "Natural Latex",
  "Orthopedic",
  "Memory Foam",
  "Premium Foam",
  "Luxury Hybrid",
  "Pillows & Accessories",
];

function mergeCatalogNames(existing: string[], additions: string[]): string[] {
  const result = [...existing];
  for (const raw of additions) {
    const clean = raw.trim();
    if (clean && !result.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      result.push(clean);
    }
  }
  return result;
}

type ProductStore = {
  products: Product[];
  catalogs: string[];
  customCatalogs: string[];
  cloudLoaded: boolean;
  setProducts: (products: Product[]) => void;
  setCustomCatalogsFromCloud: (cloudCatalogs: string[]) => void;
  markCloudLoaded: () => void;
  addCatalog: (name: string) => void;
  removeCatalog: (name: string) => void;
  saveProduct: (product: Product) => void;
  toggleProductVisibility: (productId: string) => boolean;
  removeProduct: (productId: string) => void;
  adjustStock: (
    items: Array<{ productId: string; quantity: number }>,
    direction: -1 | 1,
    options?: { syncRemote?: boolean },
  ) => void;
  resetProducts: () => void;
};

export const useProductStore = create<ProductStore>()(
  persist(
    (set, get) => ({
      products: seedProducts,
      catalogs: DEFAULT_CATALOGS,
      customCatalogs: [],
      cloudLoaded: false,
      setProducts: (products) =>
        set((state) => ({
          products,
          catalogs: mergeCatalogNames(DEFAULT_CATALOGS, [
            ...state.customCatalogs,
            ...products.map((p) => p.category),
          ]),
          cloudLoaded: true,
        })),
      setCustomCatalogsFromCloud: (cloudCatalogs) =>
        set((state) => {
          const cleanCloud = mergeCatalogNames([], cloudCatalogs);
          return {
            customCatalogs: cleanCloud,
            catalogs: mergeCatalogNames(DEFAULT_CATALOGS, [
              ...cleanCloud,
              ...state.products.map((p) => p.category),
            ]),
          };
        }),
      markCloudLoaded: () => set({ cloudLoaded: true }),
      addCatalog: (name) => {
        const clean = name.trim();
        if (!clean) return;
        set((state) => ({
          catalogs: mergeCatalogNames(state.catalogs, [clean]),
          customCatalogs: mergeCatalogNames(state.customCatalogs, [clean]),
        }));
      },
      removeCatalog: (name) => {
        const target = name.trim().toLowerCase();
        if (!target) return;
        const removedProducts = get().products.filter(
          (product) => product.category.toLowerCase() === target,
        );
        set((state) => ({
          catalogs: state.catalogs.filter((c) => c.toLowerCase() !== target),
          customCatalogs: state.customCatalogs.filter((c) => c.toLowerCase() !== target),
          products: state.products.filter((product) => product.category.toLowerCase() !== target),
        }));
        if (isFirebaseConfigured && removedProducts.length > 0) {
          for (const product of removedProducts) {
            void deleteFirestoreProduct(product.id).catch((err) => {
              console.error(err);
              useCommerceStore
                .getState()
                .setToast("Removed locally, but cloud sync failed. Check admin permissions.");
            });
          }
        }
      },
      saveProduct: (product) => {
        set((state) => ({
          products: state.products.some((item) => item.id === product.id)
            ? state.products.map((item) => (item.id === product.id ? product : item))
            : [product, ...state.products],
          catalogs: mergeCatalogNames(state.catalogs, [product.category]),
          customCatalogs: mergeCatalogNames(state.customCatalogs, [product.category]),
        }));
        if (isFirebaseConfigured) {
          void upsertFirestoreProduct(product).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Saved locally, but cloud sync failed. Check admin login/permissions.");
          });
        }
      },
      toggleProductVisibility: (productId) => {
        const target = get().products.find((p) => p.id === productId);
        if (!target) return false;
        const nextHidden = !target.hidden;
        const updated: Product = { ...target, hidden: nextHidden };
        set((state) => ({
          products: state.products.map((item) => (item.id === productId ? updated : item)),
        }));
        if (isFirebaseConfigured) {
          void upsertFirestoreProduct(updated).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Updated locally, but cloud sync failed. Check admin permissions.");
          });
        }
        return nextHidden;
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
      adjustStock: (items, direction, options) => {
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
        if (isFirebaseConfigured && options?.syncRemote !== false) {
          void adjustFirestoreStock(snapshot, items, direction).catch(console.error);
        }
      },
      resetProducts: () => {
        set({ products: seedProducts, catalogs: DEFAULT_CATALOGS, customCatalogs: [] });
        if (isFirebaseConfigured) {
          void resetFirestoreProducts(seedProducts).catch(console.error);
        }
      },
    }),
    {
      name: "svt-products",
      partialize: (state) => ({
        products: state.products,
        catalogs: state.catalogs,
        customCatalogs: state.customCatalogs,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<ProductStore> | undefined) ?? {};
        const list = Array.isArray(persisted.products) ? persisted.products : currentState.products;
        const customCatalogs = Array.isArray(persisted.customCatalogs)
          ? persisted.customCatalogs
          : [];
        const catalogs = Array.isArray(persisted.catalogs)
          ? persisted.catalogs
          : mergeCatalogNames(DEFAULT_CATALOGS, [
              ...customCatalogs,
              ...list.map((p) => p.category),
            ]);
        return {
          ...currentState,
          ...persisted,
          catalogs,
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
