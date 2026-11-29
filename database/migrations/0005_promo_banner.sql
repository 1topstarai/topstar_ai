-- Seed the initial Black Friday / Cyber Monday campaign configuration.
-- Admins can change the enabled flag, copy, date range and internal destination in /admin/promo-banner.
insert into public.platform_settings (key, value)
values (
  'promo_banner',
  jsonb_build_object(
    'enabled', true,
    'headline', 'Black Friday & Cyber Monday Deals — 60% OFF',
    'starts_at', '2026-11-29T00:00:00+05:30',
    'ends_at', '2026-12-04T23:59:00+05:30',
    'destination', '/pricing'
  )
)
on conflict (key) do nothing;
