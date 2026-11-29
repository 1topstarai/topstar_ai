import { getStore } from "./store";

export async function audit(actor: string | null, action: string, target: string | null, meta: Record<string, unknown> = {}) {
  const s = await getStore();
  await s.insert("audit_logs", { actor_id: actor, action, target, meta });
}
