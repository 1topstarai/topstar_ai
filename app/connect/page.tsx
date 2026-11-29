import Link from "next/link";
import { config } from "@/lib/config";
import { currentUser } from "@/lib/supabase/server";

export const metadata = { title: "Connect to ChatGPT · topstar.ai" };

export default async function Connect() {
  const user = await currentUser();
  const base = config.appUrl.replace(/\/$/, "");
  const endpoints = [
    ["Fresher", base + "/api/mcp/fresher"],
    ["Employer", base + "/api/mcp/employer"],
  ];
  const steps = [
    ["Create your account", "Sign up on topstar.ai and choose whether you are joining as a fresher or an employer."],
    ["Add topstar.ai in ChatGPT", "Use the app setup instructions for your ChatGPT workspace. Availability depends on your ChatGPT app and developer settings."],
    ["Authorize securely", "ChatGPT redirects you to sign in and approve access. OAuth uses an account-specific authorization flow; never paste a permanent backend secret."],
    ["Choose your plan", "Fresher access is ₹399 one-time for lifetime access. Employer access is ₹3,999 for 12 months. Checkout is handled by PayU and access activates only after server-side payment verification."],
  ];
  return (
    <main className="page-frame">
      <div className="page-topline"><Link href="/" className="brand" aria-label="topstar.ai home"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link>{user?.roles.includes("fresher") ? <Link href="/dashboard/fresher" className="page-back">Fresher dashboard ↗</Link> : user?.roles.includes("employer") ? <Link href="/dashboard/employer" className="page-back">Employer dashboard ↗</Link> : !user ? <Link href="/auth/login" className="page-back">Sign in / create account ↗</Link> : null}</div>
      <header className="page-intro"><div className="page-kicker">A CAREER COMPANION INSIDE CHATGPT</div><h1>Connect to ChatGPT</h1><p>Set up your topstar.ai connection with account-specific authorization. Your payment and your sign-in are separate steps—neither requires sharing a permanent secret.</p></header>
      <section className="page-steps" aria-label="Connection steps">{steps.map(([title, detail]) => <article className="page-step" key={title}><h2>{title}</h2><p>{detail}</p></article>)}</section>
      <section className="page-panel" style={{ marginTop: 16 }}>
        <div className="page-panel-head"><div><h2>MCP connection endpoints</h2><p>Use the endpoint appropriate to your account role.</p></div></div>
        <div className="page-endpoints">{endpoints.map(([label, url]) => <div className="page-endpoint" key={label}><span>{label}</span><code>{url}</code></div>)}</div>
      </section>
      <p className="page-note" style={{ marginTop: 18 }}>Adding a custom app in ChatGPT may require developer mode or a published app. Follow <code>docs/CHATGPT_APP_SETUP.md</code> for the current setup instructions.</p>
    </main>
  );
}
