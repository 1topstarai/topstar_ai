// Fails if any server-only secret name or value appears in client-delivered assets (.next/static).
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = ".next/static";
if (!existsSync(root)) { console.error("Run `next build` first."); process.exit(2); }

const NAMES = ["SUPABASE_SECRET_KEY", "PAYU_MERCHANT_SALT", "PAYU_MERCHANT_KEY", "OAUTH_SIGNING_SECRET", "TOKEN_ENCRYPTION_KEY", "GITHUB_CLIENT_SECRET", "AI_API_KEY", "CRON_SECRET", "MCP_BACKEND_SECRET"];
const values = NAMES.map((n) => process.env[n]).filter((v) => v && v.length >= 8);

const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(js|css|html|map|json)$/.test(p) && files.push(p); } })(root);

const hits = [];
for (const f of files) {
  const t = readFileSync(f, "utf8");
  for (const n of NAMES) if (t.includes(n)) hits.push(`${f}: contains name ${n}`);
  for (const v of values) if (t.includes(v)) hits.push(`${f}: contains a secret value`);
}
if (hits.length) { console.error(hits.join("\n")); process.exit(1); }
console.log(`OK: scanned ${files.length} client assets; no server secret names or values found.`);
