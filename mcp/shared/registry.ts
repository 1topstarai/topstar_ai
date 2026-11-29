import { z, type ZodRawShape } from "zod";
import { AppError } from "../../lib/errors";
import { audit } from "../../lib/audit";
import { getStore } from "../../lib/store";
import { hasEmployerAccess, hasFresherAccess } from "../../lib/entitlements";
import type { AuthContext } from "../../lib/auth/oauth";
import { checkRate } from "./ratelimit";

export type Namespace = "fresher" | "employer" | "admin";
export type Entitlement = "none" | "fresher" | "employer";

export type Ctx = AuthContext & { ns: Namespace; employerId?: string };

export type ToolDef = {
  name: string;
  description: string;
  input: ZodRawShape;
  ns: Namespace;
  /** Paid-feature gate, checked on every call from the database. */
  entitlement: Entitlement;
  readOnly: boolean;
  /** High-risk: caller must pass confirm=true (admin). */
  confirm?: boolean;
  /** Audit every invocation (writes and admin reads). */
  audit?: boolean;
  view?: string;
  handler: (ctx: Ctx, args: any) => Promise<unknown>;
};

const roleFor: Record<Namespace, string> = { fresher: "fresher", employer: "employer", admin: "admin" };

export function defineTool<S extends ZodRawShape>(
  t: Omit<ToolDef, "input" | "handler" | "readOnly"> & { input: S; readOnly?: boolean; handler: (ctx: Ctx, args: z.infer<z.ZodObject<S>>) => Promise<unknown> },
): ToolDef {
  const input: ZodRawShape = t.confirm ? { ...t.input, confirm: z.literal(true).describe("Must be true to confirm this high-risk action") } : t.input;
  return { ...t, input, readOnly: t.readOnly ?? false } as ToolDef;
}

export type ToolResult = { isError?: boolean; content: { type: "text"; text: string }[]; structuredContent?: Record<string, unknown>; _meta?: Record<string, unknown> };

/** Single enforcement pipeline used by the real MCP transport and by tests: validate -> authn/z -> entitlement -> run -> audit. */
export async function invokeTool(def: ToolDef, auth: AuthContext | null, rawArgs: unknown, resourceMetadataUrl?: string): Promise<ToolResult> {
  try {
    if (!auth) throw new AppError("unauthenticated", "Sign in to continue");
    if (!auth.scopes.includes(`careers.${def.ns}`) || !auth.roles.includes(roleFor[def.ns]))
      throw new AppError("forbidden", `This account cannot use the ${def.ns} tools`);
    try {
      if (!(await checkRate(`${auth.userId}:${def.ns}`))) throw new AppError("forbidden", "Rate limit exceeded");
    } catch (e) {
      if (e instanceof AppError) throw e;
      console.error("MCP rate limiter unavailable", e);
      throw new AppError("internal", "MCP temporarily unavailable");
    }
    const parsed = z.object(def.input).strict().safeParse(rawArgs ?? {});
    if (!parsed.success) throw new AppError("invalid", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));

    const ctx: Ctx = { ...auth, ns: def.ns };
    if (def.ns === "employer" && def.entitlement !== "none") {
      const s = await getStore();
      const [emp] = await s.select("employer_profiles", { user_id: auth.userId });
      if (!emp) throw new AppError("forbidden", "Create an employer profile first");
      ctx.employerId = emp.id;
      if (emp.suspended) throw new AppError("forbidden", "Employer account suspended");
      if (!(await hasEmployerAccess(emp.id))) throw new AppError("payment_required", "An active employer subscription is required");
    } else if (def.ns === "employer") {
      const s = await getStore();
      const [emp] = await s.select("employer_profiles", { user_id: auth.userId });
      if (emp) ctx.employerId = emp.id;
    }
    if (def.entitlement === "fresher" && !(await hasFresherAccess(auth.userId)))
      throw new AppError("payment_required", "Fresher access has not been activated (verified payment required)");

    const out = await def.handler(ctx, parsed.data);
    if (def.audit || !def.readOnly) await audit(auth.userId, `mcp.${def.ns}.${def.name}`, null, { args: redact(parsed.data) });
    const data = (out ?? {}) as Record<string, unknown>;
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { view: def.view ?? def.name, ...data },
    };
  } catch (e) {
    return errorResult(e, resourceMetadataUrl);
  }
}

const redact = (a: any) => JSON.parse(JSON.stringify(a, (k, v) => (/content|token|secret|password/i.test(k) ? "[redacted]" : v)));

export function errorResult(e: unknown, resourceMetadataUrl?: string): ToolResult {
  if (e instanceof AppError) {
    const r: ToolResult = { isError: true, content: [{ type: "text", text: e.message }], structuredContent: { error: e.code, message: e.message } };
    if (e.code === "unauthenticated" && resourceMetadataUrl)
      r._meta = { "mcp/www_authenticate": [`Bearer resource_metadata="${resourceMetadataUrl}", error="invalid_token", error_description="${e.message}"`] };
    return r;
  }
  console.error("tool error", e);
  return { isError: true, content: [{ type: "text", text: "Internal error" }], structuredContent: { error: "internal" } };
}
