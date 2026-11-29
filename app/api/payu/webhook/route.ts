import { handlePayuWebhook } from "@/lib/payments/service";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PayU server-to-server callback (form-encoded). Hash-verified, deduplicated and independently verified before any entitlement change. */
export async function POST(req: Request) {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 32_768) return new Response("Payload too large", { status: 413 });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 32_768) return new Response("Payload too large", { status: 413 });
  const params = Object.fromEntries(new URLSearchParams(raw).entries());
  try {
    const r = await handlePayuWebhook(params);
    return Response.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof AppError && e.code === "forbidden") return Response.json({ ok: false }, { status: 400 }); // bad hash/mismatch: do not retry
    console.error("payu webhook", e instanceof Error ? e.message : e);
    return Response.json({ ok: false }, { status: 500 }); // transient: let PayU retry
  }
}
