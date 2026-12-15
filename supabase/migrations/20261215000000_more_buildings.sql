-- Eight more buildings: four shops, a post office, a dog park, a recycling center and a solar farm.
-- Apply only after the app code that draws them is live (a new row shows in the build menu right away).
insert into public.building_types
  (id, name, category, icon, description, cost, size, w, d, population, jobs, happiness, unlock_area, unlock_points, sort_order)
values
  ('bakery', 'Bakery', 'commercial', '🥐',
   'Fresh bread every morning, with a flat upstairs and a round sign out front.', 90, 1, 1, 1, 0, 4, 3, 'personal', 50, 21),
  ('bookstore', 'Bookstore', 'commercial', '📚',
   'A two-storey bookshop with a bay window full of books.', 130, 1, 1, 1, 0, 4, 3, 'knowledge', 100, 25),
  ('pharmacy', 'Pharmacy', 'commercial', '💊',
   'Medicines and advice, with a green cross sign and a drive-up window.', 160, 1, 1, 1, 0, 5, 4, 'health', 175, 25),
  ('farmers_market', 'Farmers'' Market', 'commercial', '🥕',
   'An open timber market hall with produce stalls (2×1).', 180, 2, 2, 1, 0, 8, 5, 'health', 125, 23),
  ('post_office', 'Post Office', 'service', '✉️',
   'Letters and parcels, with a flag out front and a mail van (1×1).', 180, 1, 1, 1, 0, 8, 3, 'work', 100, 44),
  ('dog_park', 'Dog Park', 'service', '🐕',
   'A fenced lawn with a dog house, a hurdle and a tunnel.', 70, 1, 1, 1, 0, 0, 5, 'health', 50, 40),
  ('recycling', 'Recycling Center', 'industrial', '♻️',
   'Sorts the town''s recycling into bales; much cleaner than a factory (2×1).', 200, 2, 2, 1, 0, 12, -1, 'work', 200, 31),
  ('solar_farm', 'Solar Farm', 'industrial', '☀️',
   'Rows of solar panels behind a fence: clean, quiet power (2×2).', 300, 2, 2, 2, 0, 4, 1, 'work', 300, 32)
on conflict (id) do nothing;
