"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { browserSupabase } from "@/lib/supabase/client";

function Brand() {
  return <Link href="/" className="brand" aria-label="topstar.ai home"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link>;
}

function Form() {
  const sp = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(sp.get("role") ? "signup" : "signin");
  const [role, setRole] = useState<"fresher" | "employer">(sp.get("role") === "employer" ? "employer" : "fresher");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const pendingRoleKey = "topstar_pending_signup_role";
    const pendingPlanKey = "topstar_pending_checkout_plan";
    const requestedPlan = sp.get("plan");
    if (requestedPlan === "fresher" || requestedPlan === "employer") window.localStorage.setItem(pendingPlanKey, requestedPlan);
    if (mode === "signup") window.localStorage.setItem(pendingRoleKey, role);
    const pendingRole = window.localStorage.getItem(pendingRoleKey);
    const roleToPersist = mode === "signup" ? role : (pendingRole === "fresher" || pendingRole === "employer" ? pendingRole : undefined);
    const sb = browserSupabase();
    const r = mode === "signup" ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
    if (r.error) return setMsg(r.error.message);
    const token = r.data.session?.access_token;
    if (!token) return setMsg("Check your email to confirm your account, then sign in on this device to finish setting up your selected account type.");
    const res = await fetch("/api/auth/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ access_token: token, ...(roleToPersist ? { role: roleToPersist } : {}) }) });
    if (!res.ok) return setMsg(res.status === 403 ? "This account is suspended." : "Could not start a session. Please try again.");
    if (roleToPersist) window.localStorage.removeItem(pendingRoleKey);
    const pendingPlan = window.localStorage.getItem(pendingPlanKey);
    if (pendingPlan === "fresher" || pendingPlan === "employer") {
      if (pendingPlan !== (roleToPersist ?? role)) {
        return setMsg("The selected plan does not match this account type. Please return to pricing and choose the correct plan.");
      }
      const checkout = await fetch("/api/payment/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: pendingPlan }),
      });
      const checkoutData = await checkout.json().catch(() => ({}));
      if (!checkout.ok || typeof checkoutData.checkout_url !== "string") {
        return setMsg(checkoutData.error || "Your account is ready, but checkout could not be started. Please sign in again to continue.");
      }
      window.localStorage.removeItem(pendingPlanKey);
      window.location.href = checkoutData.checkout_url;
      return;
    }
    const next = sp.get("next") ?? "/dashboard";
    window.location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/connect";
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <Brand />
        <h1>{mode === "signup" ? "A good first step." : "Welcome back."}</h1>
        <p className="auth-intro">{mode === "signup" ? "Create your account and start building a career path that belongs to you." : "Sign in to pick up where you left off."}</p>
        <form onSubmit={submit} className="auth-form">
          <label>Email address<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" /></label>
          <label>Password<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="At least 8 characters" /></label>
          {mode === "signup" && (
            <fieldset><legend>I’m joining as a</legend>
              <div className="role-options">
                {(["fresher", "employer"] as const).map((r) => <label key={r}><input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} /> {r === "fresher" ? "Fresher" : "Employer"}</label>)}
              </div>
            </fieldset>
          )}
          <button className="button button-dark">{mode === "signup" ? "Create account" : "Sign in"} <span aria-hidden="true">↗</span></button>
          {msg && <p role="alert" className="auth-error">{msg}</p>}
        </form>
        <button className="auth-toggle" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>{mode === "signup" ? "Already have an account? Sign in" : "New to topstar.ai? Create an account"}</button>
        <Link href="/" className="auth-back">← Back to home</Link>
      </section>
    </main>
  );
}

export default function Login() { return <Suspense><Form /></Suspense>; }
