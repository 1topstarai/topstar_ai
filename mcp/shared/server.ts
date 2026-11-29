import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { invokeTool, type Namespace, type ToolDef } from "./registry";
import { WIDGET_HTML, WIDGET_MIME, WIDGET_URI } from "./widget";
import { verifyAccessToken, mcpResource, type AuthContext } from "../../lib/auth/oauth";
import { config } from "../../lib/config";
import { AppError } from "../../lib/errors";

export const resourceMetadataUrl = (ns: Namespace) => `${config.appUrl}/.well-known/oauth-protected-resource/api/mcp/${ns}`;

export function buildServer(ns: Namespace, tools: ToolDef[], auth: AuthContext | null) {
  const server = new McpServer({ name: `everything-careers-${ns}`, version: "0.1.0" });
  server.registerResource("careers-widget", WIDGET_URI, { mimeType: WIDGET_MIME, description: "EVERYTHING CAREERS interface", _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } } }, async () => ({
    contents: [{ uri: WIDGET_URI, mimeType: WIDGET_MIME, text: WIDGET_HTML }],
  }));
  for (const t of tools) {
    server.registerTool(
      t.name,
      {
        title: t.name.replace(/_/g, " "),
        description: t.description,
        inputSchema: t.input,
        annotations: { readOnlyHint: t.readOnly, destructiveHint: !!t.confirm, idempotentHint: t.readOnly, openWorldHint: false },
        _meta: {
          ui: { resourceUri: WIDGET_URI }, "openai/outputTemplate": WIDGET_URI,
          securitySchemes: [{ type: "oauth2", scopes: [`careers.${ns}`] }],
          "openai/toolInvocation/invoking": "Working…", "openai/toolInvocation/invoked": "Done",
        },
      },
      async (args: any) => invokeTool(t, auth, args, resourceMetadataUrl(ns)) as any,
    );
  }
  return server;
}

const unauthorized = (ns: Namespace, msg: string) =>
  new Response(JSON.stringify({ error: "unauthorized", message: msg }), {
    status: 401, headers: { "content-type": "application/json", "www-authenticate": `Bearer resource_metadata="${resourceMetadataUrl(ns)}"` },
  });

/** HTTP entry used by the Next.js routes. Stateless Streamable HTTP: one server per request (serverless-safe). */
export async function handleMcpRequest(req: Request, ns: Namespace, tools: ToolDef[]): Promise<Response> {
  const m = /^Bearer (.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return unauthorized(ns, "Missing bearer token");
  let auth: AuthContext;
  try { auth = await verifyAccessToken(m[1], mcpResource(ns)); }
  catch (e) { return e instanceof AppError && e.code === "forbidden" ? new Response("Forbidden", { status: 403 }) : unauthorized(ns, "Invalid token"); }
  const server = buildServer(ns, tools, auth);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req);
}
