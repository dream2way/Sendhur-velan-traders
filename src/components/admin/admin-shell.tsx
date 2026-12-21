"use client";

import {
  BarChart3,
  BedDouble,
  ChevronRight,
  CircleUserRound,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PackageSearch,
  Settings,
  ShoppingBag,
  Star,
  Tags,
  Users,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { useHydrated } from "@/hooks/use-hydrated";
import { isConfiguredAdminEmail, isFirebaseConfigured } from "@/lib/firebase/config";
import { useAuthStore } from "@/store/auth-store";
import { useCommerceStore } from "@/store/commerce-store";

const navigation = [
  ["Overview", "/admin", LayoutDashboard],
  ["Products & inventory", "/admin/products", BedDouble],
  ["Orders & returns", "/admin/orders", ShoppingBag],
  ["Customers & enquiries", "/admin/customers", Users],
  ["Offers & coupons", "/admin/marketing", Tags],
  ["Reviews", "/admin/reviews", Star],
  ["Store settings", "/admin/settings", Settings],
] as const;

export function AdminShell({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const user = useAuthStore((state) => state.user);
  const authReady = useAuthStore((state) => state.authReady);
  const login = useAuthStore((state) => state.login);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const resendVerification = useAuthStore((state) => state.resendVerification);
  const refreshSession = useAuthStore((state) => state.refreshSession);
  const logout = useAuthStore((state) => state.logout);
  const setToast = useCommerceStore((state) => state.setToast);

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function handleAdminSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const res = await login(email, password);
    setBusy(false);

    if (!res.ok || !res.user) {
      setLoginError(res.error || "Invalid credentials.");
      return;
    }
    if (res.user.role !== "admin") {
      setLoginError("This account does not have administrator privileges.");
      return;
    }
    setLoginError("");
    setToast(`Signed in to Atelier Control Room as ${res.user.name}.`);
  }

  async function handleAdminGoogleSignIn() {
    setBusy(true);
    const res = await loginWithGoogle();
    setBusy(false);
    if (!res.ok || !res.user) {
      setLoginError(res.error || "Google sign-in failed.");
      return;
    }
    if (res.user.role !== "admin") {
      setLoginError(
        `Signed in as ${res.user.email}, which is not listed in NEXT_PUBLIC_ADMIN_EMAILS.`,
      );
      return;
    }
    setLoginError("");
    setToast(`Signed in to Atelier Control Room as ${res.user.name}.`);
  }

  if (!hydrated || !authReady) {
    return (
      <div className="admin-gate">
        <div className="admin-gate-card">
          <span className="admin-kicker">Sendhur Velan Operations</span>
          <h1>Loading Control Room…</h1>
        </div>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    const pendingAdminVerification = Boolean(
      isFirebaseConfigured && user && isConfiguredAdminEmail(user.email) && user.role !== "admin",
    );
    return (
      <div className="admin-gate">
        <form className="admin-gate-card" onSubmit={handleAdminSignIn}>
          <div className="admin-gate-head">
            <Image
              src="/images/logo.png"
              alt="Sendhur Velan Traders"
              width={480}
              height={346}
              className="brand-logo-gate"
            />
            <div>
              <span className="admin-kicker">Restricted Workspace</span>
              <h1>Atelier Control Room</h1>
            </div>
          </div>
          <p>
            Sign in with an administrator account to manage catalog, orders, and store config.
            {isFirebaseConfigured
              ? " Admin role is granted to verified emails listed in NEXT_PUBLIC_ADMIN_EMAILS."
              : ""}
          </p>
          {pendingAdminVerification && (
            <div className="auth-demo-box">
              <div>
                <KeyRound size={15} />
                <span>
                  Signed in as <b>{user?.email}</b>. Verify your email address (or use Google
                  Sign-In) to unlock Firestore admin rules.
                </span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await resendVerification();
                    setToast(
                      res.ok
                        ? "Verification email sent. Check your inbox."
                        : res.error || "Could not send verification email.",
                    );
                  }}
                >
                  Resend email
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const refreshed = await refreshSession();
                      if (refreshed?.role === "admin") {
                        setToast("Email verified — admin workspace unlocked.");
                      } else if (refreshed) {
                        setToast("Email still shows unverified. Confirm link in inbox first.");
                      } else {
                        setToast("Could not verify status. Check your connection and try again.");
                      }
                    } catch {
                      setToast("Could not check verification status. Please try again.");
                    }
                  }}
                >
                  Check status
                </button>
              </div>
            </div>
          )}
          <label>
            Administrator email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="senthurvelantradersofficial@gmail.com"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter password"
              required
            />
          </label>
          {loginError && <p className="form-error">{loginError}</p>}
          <Button type="submit" className="full-width" disabled={busy}>
            <Lock size={15} /> {busy ? "Signing in..." : "Sign in to control room"}
          </Button>
          {isFirebaseConfigured && (
            <Button
              type="button"
              variant="outline"
              className="full-width auth-google-btn"
              disabled={busy}
              onClick={handleAdminGoogleSignIn}
            >
              Continue with Google
            </Button>
          )}
          {!isFirebaseConfigured && (
            <div className="auth-demo-box">
              <div>
                <KeyRound size={15} />
                <span>
                  Local mode admin: <b>admin@sendhurvelantraders.com</b> / <b>Admin@123</b>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail("admin@sendhurvelantraders.com");
                  setPassword("Admin@123");
                  setLoginError("");
                }}
              >
                Auto-fill
              </button>
            </div>
          )}
          <div className="admin-gate-footer">
            <Link href="/">← Return to storefront</Link>
            {user && (
              <button type="button" onClick={() => void logout()}>
                Sign out current customer ({user.email})
              </button>
            )}
          </div>
        </form>
      </div>
    );
  }

  const links = (
    <nav className="admin-nav" aria-label="Admin navigation">
      <Link className="admin-brand" href="/">
        <span className="brand-crest admin">
          <Image
            src="/images/logo.png"
            alt="Sendhur Velan Traders"
            width={480}
            height={346}
            className="brand-logo-admin"
          />
        </span>
        <b>
          <small>Control room</small>
        </b>
      </Link>
      <p>Operations</p>
      {navigation.map(([label, href, Icon]) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            className={active ? "active" : ""}
            href={href}
            key={href}
            onClick={() => setOpen(false)}
          >
            <Icon size={17} />
            {label}
            <ChevronRight size={14} />
          </Link>
        );
      })}
      <div className="admin-nav-bottom">
        <Link href="/catalog">
          <PackageSearch size={17} />
          View storefront
        </Link>
        <button
          type="button"
          className="admin-signout-nav"
          onClick={async () => {
            await logout();
            setToast("Signed out of admin workspace.");
          }}
        >
          <LogOut size={15} />
          Sign out ({user.name})
        </button>
        <small>
          {isFirebaseConfigured ? "Connected to Firebase" : "Local browser workspace"}
          <br />
          Manage cloud sync under Store settings.
        </small>
      </div>
    </nav>
  );

  return (
    <div className="admin-app">
      <aside className="admin-sidebar">{links}</aside>
      {open && (
        <div
          className="admin-mobile-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
          onClick={() => setOpen(false)}
        >
          <aside onClick={(event) => event.stopPropagation()}>
            {links}
            <button
              type="button"
              className="admin-mobile-close"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
            >
              <X />
            </button>
          </aside>
        </div>
      )}
      <main className="admin-main">
        <header className="admin-header">
          <button
            type="button"
            className="admin-menu"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
          >
            <Menu />
          </button>
          <div>
            <span>{eyebrow}</span>
            <h1>{title}</h1>
          </div>
          <div className="admin-user">
            <CircleUserRound />
            <div>
              <b>{user.name}</b>
              <small>{user.email}</small>
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

export function AdminEmpty({
  title,
  copy,
  action,
}: {
  title: string;
  copy: string;
  action?: ReactNode;
}) {
  return (
    <section className="admin-empty">
      <BarChart3 />
      <h2>{title}</h2>
      <p>{copy}</p>
      {action}
    </section>
  );
}
