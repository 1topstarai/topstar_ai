import { revokeToken } from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 16_384) return new Response(null, { status: 200 });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 16_384) return new Response(null, { status: 200 });
  const f = new URLSearchParams(raw);
  if (f.get("token")) await revokeToken(f.get("token")!);
  return new Response(null, { status: 200 }); // RFC 7009: always 200
}
