import { describe, expect, it, vi } from "vitest";
import { invokeTool, type ToolDef } from "../mcp/shared/registry";
import type { AuthContext } from "../lib/auth/oauth";

const tool: ToolDef = {
  name: "read_profile",
  description: "Read a profile",
  input: {},
  ns: "fresher",
  entitlement: "none",
  readOnly: true,
  handler: vi.fn(async () => ({ ok: true })),
};

const auth = (scopes: string[], roles: string[]): AuthContext => ({
  userId: "user-1",
  email: null,
  scopes,
  roles,
});

describe("MCP authorization scope enforcement", () => {
  it("rejects a role without the matching OAuth scope", async () => {
    const handler = vi.fn(async () => ({ ok: true }));
    const result = await invokeTool({ ...tool, handler }, auth([], ["fresher"]), {});
    expect(result.isError).toBe(true);
    expect(result.structuredContent?.error).toBe("forbidden");
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects an OAuth scope without the persisted role", async () => {
    const handler = vi.fn(async () => ({ ok: true }));
    const result = await invokeTool({ ...tool, handler }, auth(["careers.fresher"], []), {});
    expect(result.isError).toBe(true);
    expect(result.structuredContent?.error).toBe("forbidden");
    expect(handler).not.toHaveBeenCalled();
  });

  it("allows the matching persisted role and OAuth scope", async () => {
    const handler = vi.fn(async () => ({ ok: true }));
    const result = await invokeTool({ ...tool, handler }, auth(["careers.fresher"], ["fresher"]), {});
    expect(result.isError).toBeUndefined();
    expect(handler).toHaveBeenCalledOnce();
  });
});
