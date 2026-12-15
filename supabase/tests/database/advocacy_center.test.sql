begin;
select plan(5);

select is((select name from public.building_types where id = 'advocacy_center'), 'LGBT Advocacy Center', 'advocacy center exists');
select results_eq($$ select w, d, category::text from public.building_types where id = 'advocacy_center' $$,
  $$ values (2, 1, 'service') $$, '2x1 service building');
select ok((select cost > 0 and jobs > 0 and happiness > 0 from public.building_types where id = 'advocacy_center'), 'costs coins, has jobs and happiness');
select is((select unlock_area::text from public.building_types where id = 'advocacy_center'), 'personal', 'unlocks with Personal points');

-- It can be bought and placed like any 2x1 building.
insert into auth.users (id, email) values ('c2222222-2222-2222-2222-222222222222', 'pride@example.com');
insert into public.coin_ledger (user_id, amount, kind, reason) values ('c2222222-2222-2222-2222-222222222222', 1000, 'bonus', 'test');
update public.building_types set unlock_area = null, unlock_points = null where id = 'advocacy_center';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c2222222-2222-2222-2222-222222222222"}', true);
select lives_ok($$ select * from public.buy_building('advocacy_center', 0, 0) $$, 'can be built');

select * from finish();
rollback;
