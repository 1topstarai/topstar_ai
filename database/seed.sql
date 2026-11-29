-- Reference data only. No users, no vacancies. Demo jobs must be created explicitly by an admin (source = 'demo', shown as DEMO).
insert into languages (code, name) values
  ('en','English'), ('ta','தமிழ்'), ('hi','हिन्दी'), ('te','తెలుగు'), ('kn','ಕನ್ನಡ'), ('ml','മലയാളം')
on conflict (code) do nothing;

insert into pricing_plans (kind, amount_usd, interval, active) values
  ('fresher', 10, 'one_time', true), ('employer', 299, 'monthly', true)
on conflict do nothing;

insert into platform_settings (key, value) values
  ('subscription_grace_days', '7'::jsonb),
  ('score_weights', '{"practical":0.4,"assessments":0.3,"coverage":0.2,"projects":0.1}'::jsonb)
on conflict (key) do nothing;

insert into skills (slug, name, category) values
  ('sql','SQL','data'), ('excel','Excel','data'), ('python','Python','programming'), ('data visualization','Data Visualization','data'),
  ('javascript','JavaScript','programming'), ('communication','Communication','general'), ('customer support','Customer Support','general'),
  ('accounting','Accounting','finance'), ('financial analysis','Financial Analysis','finance')
on conflict (slug) do nothing;

insert into job_categories (name) values ('Software'), ('Data'), ('Finance'), ('Customer Support'), ('Marketing') on conflict (name) do nothing;
