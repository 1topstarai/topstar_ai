import { z } from "zod";
import { defineTool, type Namespace } from "./registry";
import { AppError } from "../../lib/errors";
import { getStore } from "../../lib/store";
import { config } from "../../lib/config";
import { labels, LANGUAGES } from "../../lib/i18n";
import { getEntitlements, getEmployerSubscription, graceDays, subscriptionActive } from "../../lib/entitlements";
import { createEmployerSubscription, createFresherPayment, getPlans, paymentStatus } from "../../lib/payments/service";

/** Payment/onboarding tools. Available before payment (entitlement "none") but always authenticated. */
export function onboardingTools(ns: "fresher" | "employer") {
  const t = (name: string) => `${name}`;
  return [
    defineTool({
      name: t("open_everything_careers"), ns, entitlement: "none", readOnly: true, view: "home",
      description: "Open the EVERYTHING CAREERS home screen: a search-first start page. Use when the user opens the app or has not said what they want yet.",
      input: { language: z.enum(LANGUAGES).optional() },
      handler: async (ctx, a) => {
        const s = await getStore();
        const [cp] = await s.select("candidate_profiles", { user_id: ctx.userId });
        const L = labels(a.language ?? cp?.language);
        return {
          headline: L.headline, subheading: L.subheading, placeholder: L.placeholder, labels: L,
          examples: ["I am a BCom graduate looking for finance jobs in Chennai.", "I know Python but have no work experience.", "I want to become a data analyst.", "Find entry-level software developer jobs.", "Help me prepare for a customer support role."],
        };
      },
    }),
    defineTool({
      name: t("get_available_plans"), ns, entitlement: "none", readOnly: true, view: "plans",
      description: "List current plans and prices in INR. Fresher: one-time lifetime access. Employer: 12-month access, renewed manually.",
      input: {},
      handler: async () => ({ plans: await getPlans() }),
    }),
    defineTool({
      name: t("get_payment_status"), ns, entitlement: "none", readOnly: true, view: "payment_status",
      description: "Show the status of your payments. Paid access is activated only after PayU's server-to-server confirmation is independently verified.",
      input: { payment_id: z.string().uuid().optional() },
      handler: async (ctx, a) => ({ payments: await paymentStatus(ctx.userId, a.payment_id) }),
    }),
    defineTool({
      name: t("get_subscription_status"), ns, entitlement: "none", readOnly: true, view: "subscription_status",
      description: "Show your subscription status (employers) or lifetime access state (freshers).",
      input: {},
      handler: async (ctx) => {
        if (ctx.ns === "employer" || ctx.roles.includes("employer")) {
          const s = await getStore();
          const [emp] = await s.select("employer_profiles", { user_id: ctx.userId });
          if (!emp) return { subscription: null };
          const sub = await getEmployerSubscription(emp.id);
          return { subscription: sub && { status: sub.status, price_usd: sub.price_usd, paid_through: sub.paid_through, active: subscriptionActive(sub, new Date(), await graceDays()) } };
        }
        return { fresher_access: (await getEntitlements(ctx.userId)).fresher_access, billing: "one_time" };
      },
    }),
    defineTool({
      name: t("get_account_entitlements"), ns, entitlement: "none", readOnly: true, view: "entitlements",
      description: "Show what your account is entitled to use right now.",
      input: {},
      handler: async (ctx) => ({ entitlements: await getEntitlements(ctx.userId) }),
    }),
    defineTool({
      name: t("start_chatgpt_authorization"), ns, entitlement: "none", readOnly: true, view: "authorization",
      description: "Get the page where you can (re)connect or change your account link with ChatGPT. Uses OAuth with PKCE; no secret is ever shown or copied.",
      input: {},
      handler: async () => ({ connect_url: `${config.appUrl}/connect`, note: "ChatGPT links accounts through OAuth. You never need to copy a token." }),
    }),
    ...(ns === "fresher"
      ? [defineTool({
          name: t("create_fresher_payment"), ns, entitlement: "none", view: "pay_fresher",
          description: "Start the one-time INR fresher payment. Returns a PayU hosted-checkout link. Access activates only after verified server confirmation.",
          input: {},
          handler: async (ctx) => {
            const s = await getStore();
            const [p] = await s.select("profiles", { id: ctx.userId });
            return createFresherPayment(ctx.userId, p?.email ?? ctx.email ?? "", p?.full_name ?? "User");
          },
        })]
      : [defineTool({
          name: t("create_employer_subscription"), ns, entitlement: "none", view: "pay_employer",
          description: "Start the 12-month INR employer plan. Returns a PayU hosted-checkout link. Renewal is manual; no recurring mandate is created.",
          input: {},
          handler: async (ctx) => {
            if (!ctx.employerId) throw new AppError("forbidden", "Create an employer profile first");
            const s = await getStore();
            const [p] = await s.select("profiles", { id: ctx.userId });
            return createEmployerSubscription(ctx.userId, ctx.employerId, p?.email ?? ctx.email ?? "", p?.full_name ?? "Employer");
          },
        })]),
  ];
}
export type { Namespace };
