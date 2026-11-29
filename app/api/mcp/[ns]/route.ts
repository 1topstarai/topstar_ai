import { handleMcpRequest } from "@/mcp/shared/server";
import { fresherTools } from "@/mcp/fresher/tools";
import { employerTools } from "@/mcp/employer/tools";
import { adminTools } from "@/mcp/admin/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SERVERS = { fresher: fresherTools, employer: employerTools, admin: adminTools } as const;

async function handle(req: Request, { params }: { params: Promise<{ ns: string }> }) {
  const { ns } = await params;
  if (!(ns in SERVERS)) return new Response("Not found", { status: 404 });
  const key = ns as keyof typeof SERVERS;
  return handleMcpRequest(req, key, SERVERS[key] as any);
}

export const POST = handle;
// Stateless Streamable HTTP: no server-initiated SSE stream and no sessions to delete.
export const GET = async () => new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
export const DELETE = GET;
