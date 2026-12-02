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
  password: string;
  role: UserRole;
  addresses: SavedAddress[];
};

export type SessionUser = Omit<RegisteredAccount, "password">;

type AuthResult = { ok: boolean; error?: string; user?: SessionUser };

type AuthState = {
  user: SessionUser | null;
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

const initialAccounts: RegisteredAccount[] = [
  {
    id: "acc-customer-1",
    name: "Dr. Arvind Narayanan",
    email: "arvind.narayanan@example.com",
    phone: "+91 98401 54321",
    password: "Welcome@123",
    role: "customer",
    addresses: [
      {
        id: "addr-1",
        label: "Home · R.A. Puram",
        fullName: "Dr. Arvind Narayanan",
        mobile: "+91 98401 54321",
        pin: "600028",
        house: "Villa 4B, Royal Palms Enclave",
        street: "Greenways Road, R.A. Puram",
        landmark: "Near Chettinad Palace",
        city: "Chennai",
        state: "Tamil Nadu",
        isDefault: true,
      },
    ],
  },
  {
    id: "acc-admin-1",
    name: "Atelier Administrator",
    email: "admin@sendhurvelantraders.com",
    phone: "+91 98400 12345",
    password: "Admin@123",
    role: "admin",
    addresses: [],
  },
];

function stripPassword(account: RegisteredAccount): SessionUser {
  const { password: _ignored, ...safe } = account;
  void _ignored;
  return safe;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accounts: initialAccounts,
      setSessionUser: (user) => set({ user }),
      login: async (email, password) => {
        if (isFirebaseConfigured) {
          const res = await firebaseSignIn(email, password);
          if (res.ok && res.user) {
            set({ user: res.user });
          }
          return res;
        }
        const cleanEmail = email.trim().toLowerCase();
        const found = get().accounts.find(
          (acc) => acc.email.toLowerCase() === cleanEmail && acc.password === password,
        );
        if (!found) {
          return { ok: false, error: "Invalid email address or password." };
        }
        const safe = stripPassword(found);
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
          set({ user: res.user });
        }
        return res;
      },
      register: async ({ name, email, phone, password }) => {
        if (isFirebaseConfigured) {
          const res = await firebaseRegister({ name, email, phone, password });
          if (res.ok && res.user) {
            set({ user: res.user });
          }
          return res;
        }
        const cleanEmail = email.trim().toLowerCase();
        if (get().accounts.some((acc) => acc.email.toLowerCase() === cleanEmail)) {
          return { ok: false, error: "An account with this email already exists." };
        }
        const created: RegisteredAccount = {
          id: `acc-${Date.now()}`,
          name: name.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          password,
          role: "customer",
          addresses: [],
        };
        const safe = stripPassword(created);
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
        set({ user: refreshed });
        return refreshed;
      },
      logout: async () => {
        set({ user: null });
        if (isFirebaseConfigured) {
          useAdminStore.getState().setOrders([]);
          useAdminStore.getState().setReturns([]);
          useCommerceStore.getState().clearSessionCommerce();
          await firebaseSignOut().catch(console.error);
        }
      },
      addAddress: (address) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const newAddr: SavedAddress = { ...address, id: `addr-${Date.now()}` };
        const base =
          address.isDefault || currentUser.addresses.length === 0
            ? currentUser.addresses.map((a) => ({ ...a, isDefault: false }))
            : currentUser.addresses;
        const nextAddresses = [
          { ...newAddr, isDefault: address.isDefault || currentUser.addresses.length === 0 },
          ...base,
        ];

        set((state) => ({
          user: state.user ? { ...state.user, addresses: nextAddresses } : null,
          accounts: state.accounts.map((acc) =>
            acc.id === currentUser.id ? { ...acc, addresses: nextAddresses } : acc,
          ),
        }));

        if (isFirebaseConfigured) {
          void updateUserAddressesInFirestore(currentUser.id, nextAddresses).catch(console.error);
        }
      },
      removeAddress: (addressId) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const remaining = currentUser.addresses.filter((a) => a.id !== addressId);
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
          void updateUserAddressesInFirestore(currentUser.id, remaining).catch(console.error);
        }
      },
      setDefaultAddress: (addressId) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const nextAddresses = currentUser.addresses.map((a) => ({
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
          void updateUserAddressesInFirestore(currentUser.id, nextAddresses).catch(console.error);
        }
      },
    }),
    {
      name: "svt-auth",
      partialize: (state) => ({
        user: state.user,
        accounts: state.accounts,
      }),
    },
  ),
);
