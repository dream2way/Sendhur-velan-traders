"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@/data/products";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import {
  adjustFirestoreStock,
  deleteFirestoreProduct,
  upsertFirestoreProduct,
} from "@/lib/firebase/firestore";
import { useCommerceStore } from "@/store/commerce-store";

export const DEFAULT_CATALOGS: string[] = [];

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
  removeCatalog: (name: string) => Promise<boolean>;
  saveProduct: (product: Product) => Promise<boolean>;
  toggleProductVisibility: (productId: string) => boolean;
  removeProduct: (productId: string) => void;
  adjustStock: (
    items: Array<{ productId: string; quantity: number }>,
    direction: -1 | 1,
    options?: { syncRemote?: boolean },
  ) => void;
};

export const useProductStore = create<ProductStore>()(
  persist(
    (set, get) => ({
      products: [],
      catalogs: [],
      customCatalogs: [],
      removedDefaultCatalogs: [],
      cloudLoaded: !isFirebaseConfigured,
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
      removeCatalog: async (name) => {
        const target = name.trim().toLowerCase();
        if (!target) return false;
        const snapshot = get();
        const removedProducts = snapshot.products.filter(
          (product) => product.category.trim().toLowerCase() === target,
        );
        const defaultMatch = DEFAULT_CATALOGS.find((d) => d.toLowerCase() === target);
        set((state) => ({
          catalogs: state.catalogs.filter((c) => c.toLowerCase() !== target),
          customCatalogs: state.customCatalogs.filter((c) => c.toLowerCase() !== target),
          removedDefaultCatalogs: defaultMatch
            ? mergeCatalogNames(state.removedDefaultCatalogs, [defaultMatch])
            : state.removedDefaultCatalogs,
          products: state.products.filter(
            (product) => product.category.trim().toLowerCase() !== target,
          ),
        }));
        if (isFirebaseConfigured && removedProducts.length > 0) {
          try {
            await Promise.all(removedProducts.map((product) => deleteFirestoreProduct(product.id)));
          } catch (err) {
            console.error(err);
            set({
              catalogs: snapshot.catalogs,
              customCatalogs: snapshot.customCatalogs,
              removedDefaultCatalogs: snapshot.removedDefaultCatalogs,
              products: snapshot.products,
            });
            useCommerceStore
              .getState()
              .setToast("Could not remove catalog in cloud. Changes rolled back.");
            return false;
          }
        }
        return true;
      },
      saveProduct: async (product) => {
        const snapshot = get();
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
          try {
            await upsertFirestoreProduct(product);
          } catch (err) {
            console.error(err);
            set({
              products: snapshot.products,
              catalogs: snapshot.catalogs,
              customCatalogs: snapshot.customCatalogs,
              removedDefaultCatalogs: snapshot.removedDefaultCatalogs,
            });
            useCommerceStore.getState().setToast("Cloud sync failed; product changes rolled back.");
            return false;
          }
        }
        return true;
      },
      toggleProductVisibility: (productId) => {
        const snapshot = get().products;
        const target = snapshot.find((p) => p.id === productId);
        if (!target) return false;
        const nextHidden = !target.hidden;
        const updated: Product = { ...target, hidden: nextHidden };
        set((state) => ({
          products: state.products.map((item) => (item.id === productId ? updated : item)),
        }));
        if (isFirebaseConfigured) {
          void upsertFirestoreProduct(updated).catch((err) => {
            console.error(err);
            set({ products: snapshot });
            useCommerceStore
              .getState()
              .setToast("Cloud sync failed; visibility change rolled back.");
          });
        }
        return nextHidden;
      },
      removeProduct: (productId) => {
        const snapshot = get().products;
        set((state) => ({
          products: state.products.filter((product) => product.id !== productId),
        }));
        if (isFirebaseConfigured) {
          void deleteFirestoreProduct(productId).catch((err) => {
            console.error(err);
            set({ products: snapshot });
            useCommerceStore
              .getState()
              .setToast("Cloud sync failed; product deletion rolled back.");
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
            set({ products: snapshot });
            useCommerceStore.getState().setToast("Cloud sync failed; stock change rolled back.");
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
        const catalogs = mergeCatalogNames(activeDefaults, [
          ...customCatalogs,
          ...list.map((p) => p.category),
        ]);
        return {
          ...currentState,
          ...persisted,
          catalogs,
          customCatalogs,
          removedDefaultCatalogs,
          products: list.map((p) => {
            const fallbackStock = p.stock === "Out of stock" ? 0 : p.stock === "In stock" ? 12 : 6;
            return {
              ...p,
              stockCount: p.stockCount ?? fallbackStock,
              variantPrices: p.variantPrices ?? {},
            };
          }),
        };
      },
    },
  ),
);
