"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  firebaseGoogleSignIn,
  firebaseRefreshSessionUser,
  firebaseRegister,
  firebaseSendPasswordReset,
  firebaseSendVerificationEmail,
  firebaseSignIn,
  firebaseSignOut,
} from "@/lib/firebase/auth";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { updateUserAddressesInFirestore } from "@/lib/firebase/firestore";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";

export type SavedAddress = {
  id: string;
  label: string;
  fullName: string;
  mobile: string;
  pin: string;
  house: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  isDefault: boolean;
};

export type UserRole = "customer" | "admin";

export type RegisteredAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  addresses: SavedAddress[];
};

export type SessionUser = Omit<RegisteredAccount, "passwordHash"> & {
  emailVerified?: boolean;
};

type AuthResult = { ok: boolean; error?: string; user?: SessionUser };

type AuthState = {
  user: SessionUser | null;
  authReady: boolean;
  accounts: RegisteredAccount[];
  setSessionUser: (user: SessionUser | null) => void;
  login: (email: string, password: string) => Promise<AuthResult>;
  loginWithGoogle: () => Promise<AuthResult>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerification: () => Promise<{ ok: boolean; error?: string }>;
  refreshSession: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
  addAddress: (address: Omit<SavedAddress, "id">) => void;
  removeAddress: (addressId: string) => void;
  setDefaultAddress: (addressId: string) => void;
};

const initialAccounts: RegisteredAccount[] = [];

async function hashLocalPassword(secret: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    const data = new TextEncoder().encode(secret);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < secret.length; i += 1) {
    const ch = secret.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}

function stripPasswordHash(account: RegisteredAccount): SessionUser {
  const { passwordHash: _ignored, ...safe } = account;
  void _ignored;
  return safe;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      authReady: !isFirebaseConfigured,
      accounts: initialAccounts,
      setSessionUser: (user) => set({ user, authReady: true }),
      login: async (email, password) => {
        if (isFirebaseConfigured) {
          const res = await firebaseSignIn(email, password);
          if (res.ok && res.user) {
            set({ user: res.user, authReady: true });
          }
          return res;
        }
        const cleanEmail = email.trim().toLowerCase();
        const passwordHash = await hashLocalPassword(password);
        const found = get().accounts.find(
          (acc) => acc.email.toLowerCase() === cleanEmail && acc.passwordHash === passwordHash,
        );
        if (!found) {
          return { ok: false, error: "Invalid email address or password." };
        }
        const safe: SessionUser = { ...stripPasswordHash(found), emailVerified: true };
        set({ user: safe });
        return { ok: true, user: safe };
      },
      loginWithGoogle: async () => {
        if (!isFirebaseConfigured) {
          return {
            ok: false,
            error: "Configure Firebase environment variables in .env.local to use Google sign-in.",
          };
        }
        const res = await firebaseGoogleSignIn();
        if (res.ok && res.user) {
          set({ user: res.user, authReady: true });
        }
        return res;
      },
      register: async ({ name, email, phone, password }) => {
        if (isFirebaseConfigured) {
          const res = await firebaseRegister({ name, email, phone, password });
          if (res.ok && res.user) {
            set({ user: res.user, authReady: true });
          }
          return res;
        }
        const cleanEmail = email.trim().toLowerCase();
        if (get().accounts.some((acc) => acc.email.toLowerCase() === cleanEmail)) {
          return { ok: false, error: "An account with this email already exists." };
        }
        const passwordHash = await hashLocalPassword(password);
        const created: RegisteredAccount = {
          id: `acc-${Date.now()}`,
          name: name.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          passwordHash,
          role: "customer",
          addresses: [],
        };
        const safe: SessionUser = { ...stripPasswordHash(created), emailVerified: true };
        set((state) => ({
          accounts: [...state.accounts, created],
          user: safe,
        }));
        return { ok: true, user: safe };
      },
      sendPasswordReset: async (email) => {
        if (!isFirebaseConfigured) {
          return { ok: false, error: "Password reset emails require Firebase Auth configuration." };
        }
        return firebaseSendPasswordReset(email);
      },
      resendVerification: async () => {
        if (!isFirebaseConfigured) {
          return { ok: false, error: "Email verification requires Firebase Auth configuration." };
        }
        return firebaseSendVerificationEmail();
      },
      refreshSession: async () => {
        if (!isFirebaseConfigured) return get().user;
        const refreshed = await firebaseRefreshSessionUser();
        if (refreshed) {
          set({ user: refreshed, authReady: true });
        }
        return refreshed;
      },
      logout: async () => {
        set({ user: null });
        if (isFirebaseConfigured) {
          useAdminStore.getState().setOrders([]);
          useAdminStore.getState().setReturns([]);
          useAdminStore.getState().setCustomers([]);
          useAdminStore.getState().setEnquiries([]);
          useAdminStore.getState().setSubscribers([]);
          useCommerceStore.getState().clearSessionCommerce();
          await firebaseSignOut().catch(console.error);
        }
      },
      addAddress: (address) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const previousAddresses = currentUser.addresses;
        const newAddr: SavedAddress = { ...address, id: `addr-${Date.now()}` };
        const base =
          address.isDefault || previousAddresses.length === 0
            ? previousAddresses.map((a) => ({ ...a, isDefault: false }))
            : previousAddresses;
        const nextAddresses = [
          { ...newAddr, isDefault: address.isDefault || previousAddresses.length === 0 },
          ...base,
        ];

        set((state) => ({
          user: state.user ? { ...state.user, addresses: nextAddresses } : null,
          accounts: state.accounts.map((acc) =>
            acc.id === currentUser.id ? { ...acc, addresses: nextAddresses } : acc,
          ),
        }));

        if (isFirebaseConfigured) {
          void updateUserAddressesInFirestore(currentUser.id, nextAddresses).catch((err) => {
            console.error(err);
            set((state) => ({
              user: state.user ? { ...state.user, addresses: previousAddresses } : null,
              accounts: state.accounts.map((acc) =>
                acc.id === currentUser.id ? { ...acc, addresses: previousAddresses } : acc,
              ),
            }));
            useCommerceStore.getState().setToast("Could not save address to cloud.");
          });
        }
      },
      removeAddress: (addressId) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const previousAddresses = currentUser.addresses;
        const remaining = previousAddresses.filter((a) => a.id !== addressId);
        if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        set((state) => ({
          user: state.user ? { ...state.user, addresses: remaining } : null,
          accounts: state.accounts.map((acc) =>
            acc.id === currentUser.id ? { ...acc, addresses: remaining } : acc,
          ),
        }));
        if (isFirebaseConfigured) {
          void updateUserAddressesInFirestore(currentUser.id, remaining).catch((err) => {
            console.error(err);
            set((state) => ({
              user: state.user ? { ...state.user, addresses: previousAddresses } : null,
              accounts: state.accounts.map((acc) =>
                acc.id === currentUser.id ? { ...acc, addresses: previousAddresses } : acc,
              ),
            }));
            useCommerceStore.getState().setToast("Could not remove address from cloud.");
          });
        }
      },
      setDefaultAddress: (addressId) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const previousAddresses = currentUser.addresses;
        const nextAddresses = previousAddresses.map((a) => ({
          ...a,
          isDefault: a.id === addressId,
        }));
        set((state) => ({
          user: state.user ? { ...state.user, addresses: nextAddresses } : null,
          accounts: state.accounts.map((acc) =>
            acc.id === currentUser.id ? { ...acc, addresses: nextAddresses } : acc,
          ),
        }));
        if (isFirebaseConfigured) {
          void updateUserAddressesInFirestore(currentUser.id, nextAddresses).catch((err) => {
            console.error(err);
            set((state) => ({
              user: state.user ? { ...state.user, addresses: previousAddresses } : null,
              accounts: state.accounts.map((acc) =>
                acc.id === currentUser.id ? { ...acc, addresses: previousAddresses } : acc,
              ),
            }));
            useCommerceStore.getState().setToast("Could not update default address in cloud.");
          });
        }
      },
    }),
    {
      name: "svt-auth",
      partialize: (state) =>
        isFirebaseConfigured
          ? {}
          : {
              user: state.user,
              accounts: state.accounts,
            },
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<AuthState> | undefined) ?? {};
        const rawAccounts = isFirebaseConfigured
          ? []
          : Array.isArray(persisted.accounts)
            ? persisted.accounts
            : currentState.accounts;
        const sanitizedAccounts = rawAccounts
          .filter((acc) => typeof (acc as { passwordHash?: unknown }).passwordHash === "string")
          .map((acc) => ({
            id: acc.id,
            name: acc.name,
            email: acc.email,
            phone: acc.phone,
            passwordHash: acc.passwordHash,
            role: acc.role,
            addresses: Array.isArray(acc.addresses) ? acc.addresses : [],
          }));
        return {
          ...currentState,
          user: isFirebaseConfigured ? currentState.user : (persisted.user ?? currentState.user),
          accounts:
            !isFirebaseConfigured && sanitizedAccounts.length === 0
              ? currentState.accounts
              : sanitizedAccounts,
        };
      },
    },
  ),
);
