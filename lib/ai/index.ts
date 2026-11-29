import { env } from "../config";
import { getStore } from "../store";

export interface AIProvider {
  name: string;
  model: string;
  complete(system: string, user: string): Promise<string>;
}

type F = typeof fetch;

export class AnthropicProvider implements AIProvider {
  name = "anthropic";
  constructor(private key: string, public model: string, private f: F = fetch) {}
  async complete(system: string, user: string) {
    const r = await this.f("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": this.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, max_tokens: 2048, system, messages: [{ role: "user", content: user }] }),
    });
    if (!r.ok) throw new Error(`AI provider error ${r.status}`);
    const j: any = await r.json();
    return (j.content ?? []).map((c: any) => c.text ?? "").join("");
  }
}

export class OpenAIProvider implements AIProvider {
  name = "openai";
  constructor(private key: string, public model: string, private f: F = fetch) {}
  async complete(system: string, user: string) {
    const r = await this.f("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${this.key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (!r.ok) throw new Error(`AI provider error ${r.status}`);
    const j: any = await r.json();
    return j.choices?.[0]?.message?.content ?? "";
  }
}

let override: AIProvider | null | undefined;
export const setAIProvider = (p: AIProvider | null | undefined) => { override = p; };

/** Provider/model: platform_settings (admin) over env. The API key is server-side env only. */
export async function getAI(): Promise<AIProvider | null> {
  if (override !== undefined) return override;
  const key = env("AI_API_KEY");
  if (!key) return null;
  const s = await getStore();
  const [p] = await s.select("platform_settings", { key: "ai_provider" });
  const [m] = await s.select("platform_settings", { key: "ai_model" });
  const provider = String(p?.value ?? env("AI_PROVIDER", "anthropic"));
  const model = String(m?.value ?? env("AI_MODEL"));
  if (!model) return null;
  return provider === "openai" ? new OpenAIProvider(key, model) : new AnthropicProvider(key, model);
}

/** Ask for JSON; returns null on any failure so callers fall back to deterministic content. */
export async function completeJson<T>(system: string, user: string): Promise<T | null> {
  const ai = await getAI();
  if (!ai) return null;
  try {
    const out = await ai.complete(system + "\nRespond with a single JSON object only.", user);
    const m = out.match(/\{[\s\S]*\}/);
    return m ? (JSON.parse(m[0]) as T) : null;
  } catch { return null; }
}
