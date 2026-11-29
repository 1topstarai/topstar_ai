import Link from "next/link";
import { config } from "@/lib/config";

const steps = [
  ["01", "Create your account", "Sign up on topstar.ai as a job seeker or employer. Your account is separate from your ChatGPT connection."],
  ["02", "Add topstar.ai in ChatGPT", "Use ChatGPT developer mode or the published app listing when it becomes available."],
  ["03", "Approve the secure connection", "ChatGPT opens our sign-in and consent flow. OAuth with PKCE provides a short-lived, account-specific token."],
  ["04", "Get to work", "Explore roles, build a learning path or manage your hiring workflow. Payments are confirmed server-side."],
];

export default function Connect() {
  const base = config.appUrl;
  return (
    <main className="site-shell connect-page">
      <header className="account-top"><Link href="/" className="brand"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link><Link href="/auth/login" className="account-back">Sign in ↗</Link></header>
      <section className="connect-hero"><div className="eyebrow"><span className="eyebrow-dot" /> YOUR CAREER WORKSPACE</div><h1>Bring your next<br /><em>career move</em> to ChatGPT.</h1><p>Connect once, then search for opportunities, learn job-ready skills and manage your progress in a simple conversation.</p><div className="hero-actions"><Link className="button button-dark" href="/auth/login?role=fresher">Create your account <span>↗</span></Link><Link className="button button-light" href="/">Explore topstar.ai</Link></div></section>
      <section className="connect-steps"><div className="eyebrow">FOUR SIMPLE STEPS</div><h2>Up and running, <em>securely.</em></h2><div className="connect-step-grid">{steps.map(([number,title,description]) => <article className="connect-step" key={number}><span>{number}</span><h3>{title}</h3><p>{description}</p></article>)}</div></section>
      <section className="connect-security"><div className="security-symbol">⌑</div><div><div className="eyebrow">SECURITY BUILT IN</div><h2>No keys to copy.<br /><em>No silent sharing.</em></h2><p>We use account-specific authorization. Employers do not see your identity or contact details just because you connect or apply. You control any direct profile sharing.</p></div></section>
      <section className="endpoint-panel"><div className="eyebrow">FOR DEVELOPERS</div><h2>Connection endpoints</h2><p>These endpoints are used by the ChatGPT app integration. You do not need to copy or share credentials.</p><div className="endpoint-row"><span>Fresher</span><code>{base}/api/mcp/fresher</code></div><div className="endpoint-row"><span>Employer</span><code>{base}/api/mcp/employer</code></div><div className="endpoint-row"><span>Admin</span><code>{base}/api/mcp/admin</code><small>Administrators only</small></div></section>
      <p className="connect-note">Adding a custom app in ChatGPT may require developer mode or a published app. See <code>docs/CHATGPT_APP_SETUP.md</code> for setup details.</p>
    </main>
  );
}
