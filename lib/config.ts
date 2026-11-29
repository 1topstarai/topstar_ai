export function env(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  get appUrl() { return env("NEXT_PUBLIC_APP_URL", "https://topstar.ai").trim().replace(/\/$/, ""); },
  get issuer() { return env("OAUTH_ISSUER_URL", this.appUrl).replace(/\/$/, ""); },
  get adminEmails() { return env("ADMIN_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean); },
  get payuEnv() {
    const mode = env("PAYU_ENVIRONMENT", "test").trim().toLowerCase();
    return mode === "live" || mode === "production" ? "live" : "test";
  },
};

export const DEFAULT_PRICING = {
  fresher: { amount: 999, interval: "one_time" as const },
  employer: { amount: 9999, interval: "annual" as const },
};

export const PROMOTIONAL_PRICING = {
  fresher: 399,
  employer: 3999,
  endsAt: "2026-12-04T18:29:59.999Z", // Dec 4, 2026 11:59:59 PM Asia/Kolkata
};

export function isPromotionActive(now = new Date()) {
  return now.getTime() <= new Date(PROMOTIONAL_PRICING.endsAt).getTime();
}
