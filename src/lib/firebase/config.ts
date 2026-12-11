import { type FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import { type Auth, getAuth } from "firebase/auth";
import { type Firestore, getFirestore } from "firebase/firestore";
import { type FirebaseStorage, getStorage } from "firebase/storage";

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId,
);

export type FirebaseEnvItem = {
  key: string;
  label: string;
  configured: boolean;
};

export function getFirebaseEnvChecklist(): FirebaseEnvItem[] {
  return [
    {
      key: "NEXT_PUBLIC_FIREBASE_API_KEY",
      label: "Web API Key",
      configured: Boolean(firebaseConfig.apiKey),
    },
    {
      key: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
      label: "Auth Domain",
      configured: Boolean(firebaseConfig.authDomain),
    },
    {
      key: "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
      label: "Project ID",
      configured: Boolean(firebaseConfig.projectId),
    },
    {
      key: "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
      label: "Storage Bucket",
      configured: Boolean(firebaseConfig.storageBucket),
    },
    {
      key: "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
      label: "Messaging Sender ID",
      configured: Boolean(firebaseConfig.messagingSenderId),
    },
    {
      key: "NEXT_PUBLIC_FIREBASE_APP_ID",
      label: "Web App ID",
      configured: Boolean(firebaseConfig.appId),
    },
  ];
}

export function isConfiguredAdminEmail(email: string): boolean {
  const raw =
    process.env.NEXT_PUBLIC_ADMIN_EMAILS ??
    "dream2waydigitalinnovation@gmail.com,senthurvelantradersofficial@gmail.com";
  const allowlist = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(email.trim().toLowerCase());
}

export type FirebaseServices = {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
};

let cachedServices: FirebaseServices | null = null;

export function getFirebaseServices(): FirebaseServices | null {
  if (!isFirebaseConfigured || typeof window === "undefined") {
    return null;
  }
  if (cachedServices) {
    return cachedServices;
  }
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  cachedServices = {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
    storage: getStorage(app),
  };
  return cachedServices;
}

export async function initFirebaseAnalytics() {
  if (!isFirebaseConfigured || !firebaseConfig.measurementId || typeof window === "undefined") {
    return null;
  }
  const services = getFirebaseServices();
  if (!services) return null;
  try {
    const { getAnalytics, isSupported } = await import("firebase/analytics");
    if (await isSupported()) {
      return getAnalytics(services.app);
    }
  } catch {
    // Ignore analytics errors when blocked by ad blockers or unsupported browsers.
  }
  return null;
}
