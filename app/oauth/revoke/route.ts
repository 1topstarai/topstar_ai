import { revokeToken } from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const f = new URLSearchParams(await req.text());
  if (f.get("token")) await revokeToken(f.get("token")!);
  return new Response(null, { status: 200 }); // RFC 7009: always 200
}
