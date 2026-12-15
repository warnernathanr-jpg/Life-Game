begin;
select plan(4);

select is((select count(*)::int from public.building_types
  where id in ('bakery', 'bookstore', 'pharmacy', 'farmers_market', 'post_office', 'dog_park', 'recycling', 'solar_farm')), 8,
  'eight new building types');
select results_eq($$ select w, d from public.building_types where id in ('farmers_market', 'recycling', 'solar_farm') order by id $$,
  $$ values (2, 1), (2, 1), (2, 2) $$, 'market and recycling are 2x1, solar farm 2x2');
select ok((select bool_and(cost > 0 and unlock_area is not null) from public.building_types
  where id in ('bakery', 'bookstore', 'pharmacy', 'farmers_market', 'post_office', 'dog_park', 'recycling', 'solar_farm')),
  'all cost coins and unlock with area points');

insert into auth.users (id, email) values ('c3333333-3333-3333-3333-333333333333', 'more@example.com');
insert into public.coin_ledger (user_id, amount, kind, reason) values ('c3333333-3333-3333-3333-333333333333', 1000, 'bonus', 'test');
update public.building_types set unlock_area = null, unlock_points = null where id = 'solar_farm';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3333333-3333-3333-3333-333333333333"}', true);
select lives_ok($$ select * from public.buy_building('solar_farm', 0, 0) $$, 'a solar farm can be built');

select * from finish();
rollback;
