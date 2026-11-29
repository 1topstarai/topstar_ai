import { config } from "@/lib/config";

export default function Connect() {
  const base = config.appUrl;
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold">Connect to ChatGPT</h1>
      <ol className="list-decimal space-y-2 pl-6">
        <li>Create an account and sign in on this site.</li>
        <li>In ChatGPT, add the EVERYTHING CAREERS app (see below). ChatGPT will open a sign-in/consent page on this site.</li>
        <li>Approve. ChatGPT receives a short-lived, account-specific token via OAuth with PKCE. You never copy a secret.</li>
        <li>Pay inside ChatGPT (fresher USD 10 one-time, employer USD 299/month) and start using the platform.</li>
      </ol>
      <h2 className="text-lg font-semibold">MCP endpoints</h2>
      <ul className="font-mono text-sm">
        <li>Fresher: {base}/api/mcp/fresher</li><li>Employer: {base}/api/mcp/employer</li><li>Admin (administrators only): {base}/api/mcp/admin</li>
      </ul>
      <p className="text-sm opacity-75">Adding a custom app in ChatGPT requires developer mode or a published app; see docs/CHATGPT_APP_SETUP.md.</p>
    </main>
  );
}
