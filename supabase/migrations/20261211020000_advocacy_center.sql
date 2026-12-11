-- LGBT Advocacy Center: a 2x1 service building with a Pride flag out front (support, counselling and events).
insert into public.building_types
  (id, name, category, icon, description, cost, size, w, d, population, jobs, happiness, unlock_area, unlock_points, sort_order)
values
  ('advocacy_center', 'LGBT Advocacy Center', 'service', '🏳️‍🌈',
   'Support, counselling and community events, with a Pride flag out front (2×1).', 260, 2, 2, 1, 0, 6, 8, 'personal', 300, 46);
