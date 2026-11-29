import { authServerMetadata } from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";
export const GET = () => Response.json(authServerMetadata(), { headers: { "cache-control": "public, max-age=300" } });
