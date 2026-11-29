import { consumeCheckout } from "@/lib/payments/service";
import { AppError } from "@/lib/errors";
import { config } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Consumes the single-use checkout token and returns a self-submitting form to PayU's hosted checkout. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin !== config.appUrl) return new Response("Bad origin", { status: 403 });
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 8_192) return new Response("Payload too large", { status: 413 });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 8_192) return new Response("Payload too large", { status: 413 });
  const f = new URLSearchParams(raw);
  try {
    const { action, fields } = await consumeCheckout(String(f.get("p")), String(f.get("t")));
    const inputs = Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("");
    return new Response(`<!doctype html><meta charset="utf-8"><title>Redirecting to PayU</title><body><p>Redirecting to PayU secure checkout…</p><form id="f" method="post" action="${esc(action)}">${inputs}<noscript><button>Continue to PayU</button></noscript></form><script>document.getElementById('f').submit()</script>`, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; form-action https://secure.payu.in https://test.payu.in" },
    });
  } catch (e) {
    const msg = e instanceof AppError ? e.message : "Checkout unavailable";
    return new Response(msg, { status: e instanceof AppError && e.code === "unavailable" ? 503 : 403 });
  }
}
