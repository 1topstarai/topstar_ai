import { protectedResourceMetadata } from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ ns: string }> }) {
  const { ns } = await params;
  if (!["fresher", "employer", "admin"].includes(ns)) return new Response("Not found", { status: 404 });
  return Response.json(protectedResourceMetadata(ns as any), { headers: { "cache-control": "public, max-age=300" } });
}
