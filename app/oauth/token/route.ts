import { exchangeCode, refreshTokens } from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";
const noStore = { "cache-control": "no-store", pragma: "no-cache" };

export async function POST(req: Request) {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 16_384) return Response.json({ error: "invalid_request" }, { status: 413, headers: noStore });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 16_384) return Response.json({ error: "invalid_request" }, { status: 413, headers: noStore });
  const f = new URLSearchParams(raw);
  try {
    if (f.get("grant_type") === "authorization_code") {
      const t = await exchangeCode({ code: f.get("code") ?? "", client_id: f.get("client_id") ?? "", redirect_uri: f.get("redirect_uri") ?? "", code_verifier: f.get("code_verifier") ?? "", resource: f.get("resource") ?? undefined });
      return Response.json(t, { headers: noStore });
    }
    if (f.get("grant_type") === "refresh_token") {
      return Response.json(await refreshTokens({ refresh_token: f.get("refresh_token") ?? "", client_id: f.get("client_id") ?? "" }), { headers: noStore });
    }
    return Response.json({ error: "unsupported_grant_type" }, { status: 400, headers: noStore });
  } catch {
    return Response.json({ error: "invalid_grant" }, { status: 400, headers: noStore });
  }
}
