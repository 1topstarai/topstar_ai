import { beforeEach, describe, expect, it } from "vitest";
import { ensureAccount } from "../lib/supabase/server";
import { getStore } from "../lib/store";

describe("sign-up role persistence", () => {
  it("stores the selected fresher role for a new account", async () => {
    const user = { id: crypto.randomUUID(), email: "new-fresher@example.com", name: "New Fresher" };
    await ensureAccount(user, "fresher");
    expect(await (await getStore()).select("user_roles", { user_id: user.id })).toMatchObject([{ role: "fresher" }]);
  });

  it("stores the selected employer role for a new account", async () => {
    const user = { id: crypto.randomUUID(), email: "new-employer@example.com", name: "New Employer" };
    await ensureAccount(user, "employer");
    expect(await (await getStore()).select("user_roles", { user_id: user.id })).toMatchObject([{ role: "employer" }]);
  });

  it("does not add or replace a role for an existing account", async () => {
    const user = { id: crypto.randomUUID(), email: "existing-fresher@example.com", name: "Existing Fresher" };
    await ensureAccount(user, "fresher");
    await ensureAccount(user, "employer");
    expect(await (await getStore()).select("user_roles", { user_id: user.id })).toMatchObject([{ role: "fresher" }]);
  });

  it("does not assign a role when none was selected", async () => {
    const user = { id: crypto.randomUUID(), email: "no-role@example.com", name: "No Role" };
    await ensureAccount(user);
    expect(await (await getStore()).select("user_roles", { user_id: user.id })).toHaveLength(0);
  });
});
