import { describe, expect, it } from "vitest";
import { userScopes } from "../lib/auth/oauth";
import { getStore } from "../lib/store";

describe("admin identity", () => {
  it("does not grant admin scope from a matching email address", async () => {
    const store = await getStore();
    const profile = await store.insert("profiles", {
      id: crypto.randomUUID(), email: "boss@example.com", full_name: "Admin Candidate", suspended: false,
    });
    await store.insert("user_roles", { user_id: profile.id, role: "fresher" });
    expect(await userScopes(profile.id, "boss@example.com")).toEqual(["careers.fresher"]);
  });

  it("grants admin scope only when the persisted admin role exists", async () => {
    const store = await getStore();
    const profile = await store.insert("profiles", {
      id: crypto.randomUUID(), email: "ordinary@example.com", full_name: "Admin", suspended: false,
    });
    await store.insert("user_roles", { user_id: profile.id, role: "admin" });
    expect(await userScopes(profile.id, "ordinary@example.com")).toEqual(["careers.admin"]);
  });
});
