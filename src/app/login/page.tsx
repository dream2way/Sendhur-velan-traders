"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SiteChrome } from "@/components/site-chrome";
import { Button } from "@/components/ui";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="catalog-loading shell" aria-busy="true" />}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const hydrated = useHydrated();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\")
      ? rawNext
      : null;
  const user = useAuthStore((state) => state.user);
  const login = useAuthStore((state) => state.login);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const sendPasswordReset = useAuthStore((state) => state.sendPasswordReset);
  const logout = useAuthStore((state) => state.logout);
  const setToast = useCommerceStore((state) => state.setToast);
  const [authError, setAuthError] = useState("");
  const [authInfo, setAuthInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  function navigateAfterLogin(role: "customer" | "admin") {
    if (nextPath) {
      router.push(nextPath);
    } else if (role === "admin") {
      router.push("/admin");
    } else {
      router.push("/account");
    }
  }

  async function onSubmit(values: LoginForm) {
    setBusy(true);
    setAuthError("");
    setAuthInfo("");
    const result = await login(values.email, values.password);
    setBusy(false);

    if (!result.ok || !result.user) {
      setAuthError(result.error || "Sign in failed.");
      return;
    }
    setRedirecting(true);
    setToast(`Welcome back, ${result.user.name}.`);
    navigateAfterLogin(result.user.role);
  }

  async function handleGoogleLogin() {
    setBusy(true);
    setAuthError("");
    const result = await loginWithGoogle();
    setBusy(false);
    if (!result.ok || !result.user) {
      setAuthError(result.error || "Google sign-in failed.");
      return;
    }
    setRedirecting(true);
    setToast(`Welcome back, ${result.user.name}.`);
    navigateAfterLogin(result.user.role);
  }

  async function handleForgotPassword() {
    const email = getValues("email").trim();
    if (!email || !email.includes("@")) {
      setAuthError("Enter your email address above first to receive a password reset link.");
      return;
    }
    setBusy(true);
    const res = await sendPasswordReset(email);
    setBusy(false);
    if (!res.ok) {
      setAuthError(res.error || "Could not send password reset email.");
      return;
    }
    setAuthError("");
    setAuthInfo(`Password reset link sent to ${email}.`);
  }

  function fillCustomerSample() {
    setValue("email", "arvind.narayanan@example.com");
    setValue("password", "Welcome@123");
    setAuthError("");
  }

  if (hydrated && user && !redirecting) {
    return (
      <SiteChrome>
        <main className="auth-page shell">
          <section className="auth-card">
            <span className="eyebrow">Private Client Portal</span>
            <h1>Signed in as {user.name}</h1>
            <p>You are currently signed in with {user.email}.</p>
            <div className="empty-cart-actions" style={{ marginTop: 16 }}>
              <Link href={nextPath || (user.role === "admin" ? "/admin" : "/account")}>
                <Button>{user.role === "admin" ? "Open Admin Console" : "Go to My Account"}</Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  await logout();
                  setToast("Signed out. You can sign in with another account.");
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
          <span className="eyebrow">Private Client Portal</span>
          <h1>Sign In to Your Sanctuary</h1>
          <p>
            Access saved delivery addresses, track orders, and manage return or exchange requests.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="auth-form">
            <label>
              Email address
              <input
                {...register("email")}
                type="email"
                placeholder="arvind.narayanan@example.com"
              />
              {errors.email && <small className="form-error">{errors.email.message}</small>}
            </label>
            <label>
              Password
              <input {...register("password")} type="password" placeholder="Enter your password" />
              {errors.password && <small className="form-error">{errors.password.message}</small>}
            </label>
            {authError && <p className="form-error">{authError}</p>}
            {authInfo && <p className="success-text">{authInfo}</p>}
            <Button type="submit" className="full-width" disabled={busy}>
              <LogIn size={16} /> {busy ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          {isFirebaseConfigured && (
            <div className="auth-firebase-extras">
              <Button
                type="button"
                variant="outline"
                className="full-width auth-google-btn"
                disabled={busy}
                onClick={handleGoogleLogin}
              >
                Continue with Google
              </Button>
              <button
                type="button"
                className="auth-reset-link"
                disabled={busy}
                onClick={handleForgotPassword}
              >
                Forgot your password?
              </button>
            </div>
          )}

          {!isFirebaseConfigured && (
            <div className="auth-demo-box">
              <div>
                <KeyRound size={15} />
                <span>
                  Local mode sample: <b>arvind.narayanan@example.com</b> / <b>Welcome@123</b>
                </span>
              </div>
              <button type="button" onClick={fillCustomerSample}>
                Auto-fill
              </button>
            </div>
          )}

          <div className="auth-footer-links">
            <span>
              New to Sendhur Velan Traders? <Link href="/register">Create an account</Link>
            </span>
            <Link href="/admin">Atelier Admin Sign In →</Link>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
