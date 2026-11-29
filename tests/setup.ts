import { beforeEach } from "vitest";
import { MemoryStore, setStore } from "../lib/store";
import { setPayuClient } from "../lib/payu";
import { setAIProvider } from "../lib/ai";
import { setGhFetch } from "../lib/github";
import { resetRateLimits } from "../mcp/shared/ratelimit";

Object.assign(process.env, {
  NEXT_PUBLIC_APP_URL: "https://topstar.ai",
  OAUTH_ISSUER_URL: "https://topstar.ai",
  OAUTH_SIGNING_SECRET: "test-signing-secret-test-signing-secret-1234",
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  PAYU_ENVIRONMENT: "test",
  PAYU_MERCHANT_KEY: "testkey",
  PAYU_MERCHANT_SALT: "testsalt",
  PAYU_USD_ENABLED: "true",
  GITHUB_CLIENT_ID: "gh-client",
  GITHUB_CLIENT_SECRET: "gh-secret",
  ADMIN_EMAILS: "boss@example.com",
  AI_API_KEY: "",
});

beforeEach(() => {
  setStore(new MemoryStore());
  setPayuClient(null);
  setAIProvider(null); // deterministic: no AI
  setGhFetch(null);
  resetRateLimits();
});
