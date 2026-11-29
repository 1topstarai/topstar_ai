import { getStore } from "@/lib/store";

export type PromoBannerSettings = {
  enabled: boolean;
  headline: string;
  starts_at: string;
  ends_at: string;
  destination: string;
};

export const DEFAULT_PROMO_BANNER: PromoBannerSettings = {
  enabled: true,
  headline: "Black Friday & Cyber Monday Deals — 60% OFF",
  starts_at: "2026-11-29T00:00:00+05:30",
  ends_at: "2026-12-04T23:59:00+05:30",
  destination: "/pricing",
};

export async function getPromoBanner(): Promise<PromoBannerSettings> {
  let row: any;
  try {
    [row] = await (await getStore()).select("platform_settings", { key: "promo_banner" });
  } catch {
    return DEFAULT_PROMO_BANNER;
  }
  const value = row?.value as Partial<PromoBannerSettings> | undefined;
  if (!value) return DEFAULT_PROMO_BANNER;
  return {
    enabled: value.enabled === true,
    headline: typeof value.headline === "string" ? value.headline : DEFAULT_PROMO_BANNER.headline,
    starts_at: typeof value.starts_at === "string" ? value.starts_at : DEFAULT_PROMO_BANNER.starts_at,
    ends_at: typeof value.ends_at === "string" ? value.ends_at : DEFAULT_PROMO_BANNER.ends_at,
    destination: typeof value.destination === "string" ? value.destination : DEFAULT_PROMO_BANNER.destination,
  };
}

export function isPromoBannerActive(settings: PromoBannerSettings, now = Date.now()) {
  const start = Date.parse(settings.starts_at);
  const end = Date.parse(settings.ends_at);
  return settings.enabled && Number.isFinite(start) && Number.isFinite(end) && start <= now && now <= end;
}
