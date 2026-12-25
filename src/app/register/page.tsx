"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";

const registerSchema = z
  .object({
    name: z.string().min(2, "Enter your full name."),
    email: z.string().email("Enter a valid email address."),
    phone: z.string().regex(/^[0-9+ -]{8,16}$/, "Enter a valid mobile number."),
    password: z.string().min(6, "Password must be at least 6 characters."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useAuthStore((state) => state.user);
  const registerAccount = useAuthStore((state) => state.register);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const logout = useAuthStore((state) => state.logout);
  const setToast = useCommerceStore((state) => state.setToast);
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", phone: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: RegisterForm) {
    setBusy(true);
    setAuthError("");
    const result = await registerAccount({
      name: values.name,
      email: values.email,
      phone: values.phone,
      password: values.password,
    });
    setBusy(false);

    if (!result.ok) {
      setAuthError(result.error || "Unable to create account.");
      return;
    }
    setRedirecting(true);
    setToast("Account created! Welcome to Sendhur Velan Traders.");
    router.push("/account");
  }

  async function handleGoogleRegister() {
    setBusy(true);
    setAuthError("");
    const result = await loginWithGoogle();
    setBusy(false);
    if (!result.ok || !result.user) {
      setAuthError(result.error || "Google sign-in failed.");
      return;
    }
    setRedirecting(true);
    setToast(`Welcome, ${result.user.name}.`);
    router.push(result.user.role === "admin" ? "/admin" : "/account");
  }

  if (hydrated && user && !redirecting) {
    return (
      <SiteChrome>
        <main className="auth-page shell">
          <section className="auth-card">
            <span className="eyebrow">Private Client Portal</span>
            <h1>Signed in as {user.name}</h1>
            <p>You already have an active session for {user.email}.</p>
            <div className="empty-cart-actions" style={{ marginTop: 16 }}>
              <Link
                href={user.role === "admin" ? "/admin" : "/account"}
                className="button button-wine"
              >
                {user.role === "admin" ? "Open Admin Console" : "Go to My Account"}
              </Link>
              <Button
                type="button"
                variant="ghost"
                onClick={async () => {
                  await logout();
                  setToast("Signed out. You can register a new account.");
                }}
              >
                Sign out
              </Button>
            </div>
          </section>
        </main>
      </SiteChrome>
    );
  }

  return (
    <SiteChrome>
      <main className="auth-page shell">
        <section className="auth-card">
          <span className="eyebrow">Join the Atelier</span>
          <h1>Create Your Customer Account</h1>
          <p>
            Save delivery estates, streamline checkout, and track your mattresses &amp; warranties.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="auth-form">
            <label>
              Full name
              <input {...register("name")} placeholder="Enter your full name" />
              {errors.name && <small className="form-error">{errors.name.message}</small>}
            </label>
            <label>
              Email address
              <input {...register("email")} type="email" placeholder="you@example.com" />
              {errors.email && <small className="form-error">{errors.email.message}</small>}
            </label>
            <label>
              Mobile number
              <input {...register("phone")} placeholder="+91 98840 47459" />
              {errors.phone && <small className="form-error">{errors.phone.message}</small>}
            </label>
            <label>
              Password
              <input {...register("password")} type="password" placeholder="Minimum 6 characters" />
              {errors.password && <small className="form-error">{errors.password.message}</small>}
            </label>
            <label>
              Confirm password
              <input
                {...register("confirmPassword")}
                type="password"
                placeholder="Re-enter password"
              />
              {errors.confirmPassword && (
                <small className="form-error">{errors.confirmPassword.message}</small>
              )}
            </label>
            {authError && <p className="form-error">{authError}</p>}
            <Button type="submit" className="full-width" disabled={busy}>
              <UserPlus size={16} /> {busy ? "Creating account..." : "Create account"}
            </Button>
          </form>

          {isFirebaseConfigured && (
            <div className="auth-firebase-extras">
              <Button
                type="button"
                variant="outline"
                className="full-width auth-google-btn"
                disabled={busy}
                onClick={handleGoogleRegister}
              >
                Continue with Google
              </Button>
            </div>
          )}

          <div className="auth-footer-links">
            <span>
              Already registered? <Link href="/login">Sign in instead</Link>
            </span>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
