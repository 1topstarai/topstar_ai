"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { browserSupabase } from "@/lib/supabase/client";

function Form() {
  const sp = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(sp.get("role") ? "signup" : "signin");
  const [role, setRole] = useState<"fresher" | "employer">(sp.get("role") === "employer" ? "employer" : "fresher");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const sb = browserSupabase();
    const r = mode === "signup" ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
    if (r.error) return setMsg(r.error.message);
    const token = r.data.session?.access_token;
    if (!token) return setMsg("Check your email to confirm your account, then sign in.");
    const res = await fetch("/api/auth/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ access_token: token, role: mode === "signup" ? role : undefined }) });
    if (!res.ok) return setMsg("Could not start a session.");
    const next = sp.get("next") ?? "/connect";
    window.location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/connect"; // same-origin paths only
  }

  return (
    <main className="mx-auto max-w-sm space-y-4 p-8">
      <h1 className="text-xl font-semibold">{mode === "signup" ? "Create your account" : "Sign in"}</h1>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm">Email<input className="mt-1 w-full rounded border p-2" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label className="block text-sm">Password<input className="mt-1 w-full rounded border p-2" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></label>
        {mode === "signup" && (
          <fieldset className="text-sm"><legend>I am a</legend>
            {(["fresher", "employer"] as const).map((r) => <label key={r} className="mr-4"><input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} /> {r}</label>)}
          </fieldset>
        )}
        <button className="w-full rounded bg-blue-600 p-2 text-white">{mode === "signup" ? "Sign up" : "Sign in"}</button>
        {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
      </form>
      <button className="text-sm underline" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>{mode === "signup" ? "Have an account? Sign in" : "New here? Create an account"}</button>
    </main>
  );
}

export default function Login() { return <Suspense><Form /></Suspense>; }
