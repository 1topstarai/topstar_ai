import { registerClient } from "@/lib/auth/oauth";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return Response.json(await registerClient({ redirect_uris: body.redirect_uris, client_name: String(body.client_name ?? "").slice(0, 100) || undefined }), { status: 201 });
  } catch (e) {
    return Response.json({ error: "invalid_client_metadata", error_description: e instanceof AppError ? e.message : "bad request" }, { status: 400 });
  }
}
