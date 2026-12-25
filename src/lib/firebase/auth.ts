import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User,
} from "firebase/auth";
import { getFirebaseServices, isConfiguredAdminEmail } from "@/lib/firebase/config";
import { getOrCreateUserDoc } from "@/lib/firebase/firestore";
import type { SessionUser } from "@/store/auth-store";

let registrationBarrier: Promise<void> | null = null;

async function withAuthBarrier<T>(fn: () => Promise<T>): Promise<T> {
  let resolveBarrier: () => void = () => {};
  registrationBarrier = new Promise<void>((resolve) => {
    resolveBarrier = resolve;
  });
  try {
    return await fn();
  } finally {
    registrationBarrier = null;
    resolveBarrier();
  }
}

async function toSessionUser(firebaseUser: User, extraPhone = ""): Promise<SessionUser> {
  const email = firebaseUser.email ?? "";
  const canClaimAdminByEmail = isConfiguredAdminEmail(email) && firebaseUser.emailVerified;
  const role = canClaimAdminByEmail ? "admin" : "customer";
  const docData = await getOrCreateUserDoc(firebaseUser.uid, {
    name: firebaseUser.displayName || email.split("@")[0] || "Atelier Guest",
    email,
    phone: firebaseUser.phoneNumber || extraPhone,
    role,
    addresses: [],
  });

  return {
    id: docData.id,
    name: docData.name,
    email: docData.email,
    phone: docData.phone,
    role: docData.role,
    addresses: docData.addresses,
    emailVerified: firebaseUser.emailVerified,
  };
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? "";
  if (
    code.includes("invalid-credential") ||
    code.includes("wrong-password") ||
    code.includes("user-not-found")
  ) {
    return "Invalid email address or password.";
  }
  if (code.includes("email-already-in-use")) {
    return "An account with this email already exists.";
  }
  if (code.includes("weak-password")) {
    return "Password should be at least 6 characters.";
  }
  if (code.includes("popup-closed-by-user")) {
    return "Google sign-in popup was closed before completion.";
  }
  return (error as { message?: string })?.message || "Authentication failed.";
}

export async function firebaseSignIn(
  email: string,
  password: string,
): Promise<{ ok: boolean; error?: string; user?: SessionUser }> {
  const services = getFirebaseServices();
  if (!services) return { ok: false, error: "Firebase is not configured." };

  try {
    return await withAuthBarrier(async () => {
      const credential = await signInWithEmailAndPassword(services.auth, email.trim(), password);
      const user = await toSessionUser(credential.user);
      return { ok: true, user };
    });
  } catch (error) {
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function firebaseRegister({
  name,
  email,
  phone,
  password,
}: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; error?: string; user?: SessionUser }> {
  const services = getFirebaseServices();
  if (!services) return { ok: false, error: "Firebase is not configured." };

  return withAuthBarrier(async () => {
    try {
      const credential = await createUserWithEmailAndPassword(
        services.auth,
        email.trim(),
        password,
      );
      await updateProfile(credential.user, { displayName: name.trim() });
      if (!credential.user.emailVerified) {
        await sendEmailVerification(credential.user).catch(() => undefined);
      }
      const user = await toSessionUser(credential.user, phone.trim());
      return { ok: true, user };
    } catch (error) {
      return { ok: false, error: mapFirebaseAuthError(error) };
    }
  });
}

export async function firebaseSendVerificationEmail(): Promise<{ ok: boolean; error?: string }> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) {
    return { ok: false, error: "Sign in first to request email verification." };
  }
  try {
    await sendEmailVerification(services.auth.currentUser);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function firebaseRefreshSessionUser(): Promise<SessionUser | null> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return null;
  try {
    await services.auth.currentUser.reload();
    await services.auth.currentUser.getIdToken(true);
    return await toSessionUser(services.auth.currentUser);
  } catch (error) {
    console.error("Failed to refresh Firebase session user:", error);
    return null;
  }
}

export async function firebaseGoogleSignIn(): Promise<{
  ok: boolean;
  error?: string;
  user?: SessionUser;
}> {
  const services = getFirebaseServices();
  if (!services) return { ok: false, error: "Firebase is not configured." };

  return withAuthBarrier(async () => {
    try {
      const provider = new GoogleAuthProvider();
      const credential = await signInWithPopup(services.auth, provider);
      const user = await toSessionUser(credential.user);
      return { ok: true, user };
    } catch (error) {
      return { ok: false, error: mapFirebaseAuthError(error) };
    }
  });
}

export async function firebaseSendPasswordReset(
  email: string,
): Promise<{ ok: boolean; error?: string }> {
  const services = getFirebaseServices();
  if (!services) return { ok: false, error: "Firebase is not configured." };
  try {
    await sendPasswordResetEmail(services.auth, email.trim());
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function firebaseSignOut() {
  const services = getFirebaseServices();
  if (!services) return;
  await signOut(services.auth);
}

export function subscribeFirebaseAuth(
  onUserChange: (user: SessionUser | null) => void,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onAuthStateChanged(services.auth, async (firebaseUser) => {
    if (registrationBarrier) {
      await registrationBarrier;
    }
    if (!firebaseUser) {
      onUserChange(null);
      return;
    }
    try {
      const session = await toSessionUser(firebaseUser);
      onUserChange(session);
    } catch {
      onUserChange({
        id: firebaseUser.uid,
        name: firebaseUser.displayName || "Client",
        email: firebaseUser.email || "",
        phone: firebaseUser.phoneNumber || "",
        role:
          isConfiguredAdminEmail(firebaseUser.email || "") && firebaseUser.emailVerified
            ? "admin"
            : "customer",
        addresses: [],
        emailVerified: firebaseUser.emailVerified,
      });
    }
  });
}
