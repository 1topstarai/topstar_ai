import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { userScopes, validateAuthorizeRequest } from "@/lib/auth/oauth";
import { csrfToken } from "@/lib/auth/csrf";

export const dynamic = "force-dynamic";
type SP = Record<string, string | undefined>;

export default async function Authorize({ searchParams }: { searchParams: Promise<SP> }) {
  const p = await searchParams;
  try {
    await validateAuthorizeRequest({ client_id: p.client_id ?? "", redirect_uri: p.redirect_uri ?? "", code_challenge: p.code_challenge ?? "", code_challenge_method: p.code_challenge_method ?? "" });
  } catch {
    return <main className="mx-auto max-w-md p-8"><h1 className="text-xl font-semibold">Invalid connection request</h1><p>This link is not a valid ChatGPT connection request. Start again from ChatGPT.</p></main>;
  }
  const user = await currentUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent("/oauth/authorize?" + new URLSearchParams(p as Record<string, string>).toString())}`);
  const scopes = await userScopes(user.id, user.email);
  return (
    <main className="mx-auto max-w-md space-y-4 p-8">
      <h1 className="text-xl font-semibold">Connect EVERYTHING CAREERS to ChatGPT</h1>
      <p>Signed in as <b>{user.email}</b>. ChatGPT will be able to use these parts of your account:</p>
      <ul className="list-disc pl-6">{scopes.length ? scopes.map((s) => <li key={s}>{s.replace("careers.", "")} tools</li>) : <li>No usable role on this account</li>}</ul>
      <p className="text-sm opacity-75">ChatGPT never sees your password. Your profile stays private to employers unless you choose otherwise inside the app.</p>
      {scopes.length > 0 && (
        <form method="post" action="/oauth/approve" className="flex gap-3">
          {Object.entries(p).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}
          <input type="hidden" name="csrf" value={csrfToken(user.id, p)} />
          <button name="decision" value="approve" className="rounded bg-blue-600 px-4 py-2 text-white">Allow</button>
          <button name="decision" value="deny" className="rounded border px-4 py-2">Cancel</button>
        </form>
      )}
    </main>
  );
}
