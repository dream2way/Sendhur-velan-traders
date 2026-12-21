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
  removedDefaultCatalogs: string[];
  cloudLoaded: boolean;
  setProducts: (products: Product[]) => void;
  setCustomCatalogsFromCloud: (cloudCatalogs: string[]) => void;
  setRemovedCatalogsFromCloud: (removedCatalogs: string[]) => void;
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
      removedDefaultCatalogs: [],
      cloudLoaded: false,
      setProducts: (products) =>
        set((state) => {
          const removedSet = new Set(state.removedDefaultCatalogs.map((c) => c.toLowerCase()));
          const activeDefaults = DEFAULT_CATALOGS.filter((c) => !removedSet.has(c.toLowerCase()));
          return {
            products,
            catalogs: mergeCatalogNames(activeDefaults, [
              ...state.customCatalogs,
              ...products.map((p) => p.category),
            ]),
            cloudLoaded: true,
          };
        }),
      setCustomCatalogsFromCloud: (cloudCatalogs) =>
        set((state) => {
          const cleanCloud = mergeCatalogNames([], cloudCatalogs);
          const removedSet = new Set(state.removedDefaultCatalogs.map((c) => c.toLowerCase()));
          const activeDefaults = DEFAULT_CATALOGS.filter((c) => !removedSet.has(c.toLowerCase()));
          return {
            customCatalogs: cleanCloud,
            catalogs: mergeCatalogNames(activeDefaults, [
              ...cleanCloud,
              ...state.products.map((p) => p.category),
            ]),
          };
        }),
      setRemovedCatalogsFromCloud: (removedCatalogs) =>
        set((state) => {
          const cleanRemoved = mergeCatalogNames([], removedCatalogs);
          const removedSet = new Set(cleanRemoved.map((c) => c.toLowerCase()));
          const activeDefaults = DEFAULT_CATALOGS.filter((c) => !removedSet.has(c.toLowerCase()));
          return {
            removedDefaultCatalogs: cleanRemoved,
            catalogs: mergeCatalogNames(activeDefaults, [
              ...state.customCatalogs,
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
          customCatalogs: DEFAULT_CATALOGS.some((d) => d.toLowerCase() === clean.toLowerCase())
            ? state.customCatalogs
            : mergeCatalogNames(state.customCatalogs, [clean]),
          removedDefaultCatalogs: state.removedDefaultCatalogs.filter(
            (c) => c.toLowerCase() !== clean.toLowerCase(),
          ),
        }));
      },
      removeCatalog: (name) => {
        const target = name.trim().toLowerCase();
        if (!target) return;
        const removedProducts = get().products.filter(
          (product) => product.category.toLowerCase() === target,
        );
        const defaultMatch = DEFAULT_CATALOGS.find((d) => d.toLowerCase() === target);
        set((state) => ({
          catalogs: state.catalogs.filter((c) => c.toLowerCase() !== target),
          customCatalogs: state.customCatalogs.filter((c) => c.toLowerCase() !== target),
          removedDefaultCatalogs: defaultMatch
            ? mergeCatalogNames(state.removedDefaultCatalogs, [defaultMatch])
            : state.removedDefaultCatalogs,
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
        const cleanCat = product.category.trim();
        const isDefault = DEFAULT_CATALOGS.some((d) => d.toLowerCase() === cleanCat.toLowerCase());
        set((state) => ({
          products: state.products.some((item) => item.id === product.id)
            ? state.products.map((item) => (item.id === product.id ? product : item))
            : [product, ...state.products],
          catalogs: mergeCatalogNames(state.catalogs, [cleanCat]),
          customCatalogs: isDefault
            ? state.customCatalogs
            : mergeCatalogNames(state.customCatalogs, [cleanCat]),
          removedDefaultCatalogs: state.removedDefaultCatalogs.filter(
            (c) => c.toLowerCase() !== cleanCat.toLowerCase(),
          ),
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
          void adjustFirestoreStock(snapshot, items, direction).catch((err) => {
            console.error(err);
            useCommerceStore.getState().setToast("Stock updated locally, but cloud sync failed.");
          });
        }
      },
      resetProducts: () => {
        set({
          products: seedProducts,
          catalogs: DEFAULT_CATALOGS,
          customCatalogs: [],
          removedDefaultCatalogs: [],
        });
        if (isFirebaseConfigured) {
          void resetFirestoreProducts(seedProducts).catch((err) => {
            console.error(err);
            useCommerceStore
              .getState()
              .setToast("Catalog reset locally, but cloud sync failed. Check admin permissions.");
          });
        }
      },
    }),
    {
      name: "svt-products",
      partialize: (state) => ({
        products: state.products,
        catalogs: state.catalogs,
        customCatalogs: state.customCatalogs,
        removedDefaultCatalogs: state.removedDefaultCatalogs,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<ProductStore> | undefined) ?? {};
        const list = Array.isArray(persisted.products) ? persisted.products : currentState.products;
        const customCatalogs = Array.isArray(persisted.customCatalogs)
          ? persisted.customCatalogs
          : [];
        const removedDefaultCatalogs = Array.isArray(persisted.removedDefaultCatalogs)
          ? persisted.removedDefaultCatalogs
          : [];
        const removedSet = new Set(removedDefaultCatalogs.map((c) => c.toLowerCase()));
        const activeDefaults = DEFAULT_CATALOGS.filter((c) => !removedSet.has(c.toLowerCase()));
        const catalogs = Array.isArray(persisted.catalogs)
          ? persisted.catalogs
          : mergeCatalogNames(activeDefaults, [...customCatalogs, ...list.map((p) => p.category)]);
        return {
          ...currentState,
          ...persisted,
          catalogs,
          customCatalogs,
          removedDefaultCatalogs,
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
