import Link from "next/link";
import { getPromoBanner, isPromoBannerActive } from "@/lib/promo-banner";

export default async function PromotionBanner() {
  const settings = await getPromoBanner();
  if (!isPromoBannerActive(settings)) return null;
  return (
    <Link href={settings.destination} className="promo-banner" aria-label={settings.headline + ". View offers"}>
      <span className="promo-banner-copy">
        <strong>{settings.headline}</strong>
      </span>
      <span className="promo-banner-cta">View offers <b aria-hidden="true">↗</b></span>
    </Link>
  );
}
