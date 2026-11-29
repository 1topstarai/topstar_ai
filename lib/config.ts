export function env(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  get appUrl() { return env("NEXT_PUBLIC_APP_URL", "https://topstar.ai").replace(/\/$/, ""); },
  get issuer() { return env("OAUTH_ISSUER_URL", this.appUrl).replace(/\/$/, ""); },
  get adminEmails() {
    return env("ADMIN_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  },
  get payuEnv() { return env("PAYU_ENVIRONMENT", "test") === "live" ? "live" : "test"; },
  get payuUsdEnabled() { return env("PAYU_USD_ENABLED") === "true"; },
};

export const DEFAULT_PRICING = {
  fresher: { amount_usd: 10, interval: "one_time" as const },
  employer: { amount_usd: 299, interval: "monthly" as const },
};
