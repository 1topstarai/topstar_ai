import { registerClient } from "@/lib/auth/oauth";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (contentLength > 16_384) return Response.json({ error: "invalid_client_metadata" }, { status: 413 });
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 16_384) return Response.json({ error: "invalid_client_metadata" }, { status: 413 });
    const body = JSON.parse(raw);
    return Response.json(await registerClient({ redirect_uris: body.redirect_uris, client_name: String(body.client_name ?? "").slice(0, 100) || undefined }), { status: 201 });
  } catch (e) {
    return Response.json({ error: "invalid_client_metadata", error_description: e instanceof AppError ? e.message : "bad request" }, { status: 400 });
  }
}
