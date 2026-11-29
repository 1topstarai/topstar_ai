import { getPromoBanner, DEFAULT_PROMO_BANNER } from "@/lib/promo-banner";
import { savePromoBanner } from "../actions";

export const dynamic = "force-dynamic";

function localInput(value: string) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export default async function PromoBannerAdminPage() {
  const settings = await getPromoBanner();
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div><div className="admin-eyebrow">MARKETING SETTINGS</div><h1>Promotional banner</h1><p>Control the public Black Friday and Cyber Monday campaign banner.</p></div>
        <span className="admin-count">IST · UTC+05:30</span>
      </div>
      <div className="admin-notice">
        <strong>Campaign offer details</strong>
        <p>Fresher: ₹399 one-time payment for lifetime access (regular ₹999). Employer: ₹3,999 for 12 months (regular ₹9,999). The banner links to the shared pricing page. Checkout must independently validate promotional eligibility and prices.</p>
      </div>
      <section className="admin-panel">
        <form action={savePromoBanner} className="admin-control-form">
          <label className="admin-toggle-row"><input type="checkbox" name="enabled" defaultChecked={settings.enabled} /> Enable public banner</label>
          <label>Banner headline
            <input name="headline" type="text" minLength={10} maxLength={140} defaultValue={settings.headline} required />
          </label>
          <div className="admin-date-grid">
            <label>Start date and time (IST)
              <input name="starts_at" type="datetime-local" defaultValue={localInput(settings.starts_at || DEFAULT_PROMO_BANNER.starts_at)} required />
            </label>
            <label>End date and time (IST)
              <input name="ends_at" type="datetime-local" defaultValue={localInput(settings.ends_at || DEFAULT_PROMO_BANNER.ends_at)} required />
            </label>
          </div>
          <label>Click destination (internal path)
            <input name="destination" type="text" pattern="/(?!/).*" maxLength={200} defaultValue={settings.destination || "/pricing"} required />
          </label>
          <p className="admin-footnote">The banner is visible only while enabled and between the saved start and end times. All date/time values are interpreted as India Standard Time. Destination must be an internal path.</p>
          <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required /> I confirm these campaign settings and dates.</label>
          <button className="admin-submit" type="submit">Save banner settings</button>
        </form>
      </section>
    </div>
  );
}
