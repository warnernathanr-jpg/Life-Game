-- Rounded lake end: placed, moved and turned like a building; trees and water still can't be.
begin;
select plan(7);
insert into auth.users (id, email) values ('d0222222-2222-2222-2222-222222222222', 'lake@example.com');
insert into public.coin_ledger (user_id, amount, kind, reason) values ('d0222222-2222-2222-2222-222222222222', 1000, 'bonus', 'test');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0222222-2222-2222-2222-222222222222"}', true);
select is((select row(category, w, d, cost)::text from public.building_types where id = 'lake_round'), '(landscape,1,1,8)', 'a 1x1 landscape tile');
select public.buy_tiles('water', '[[0,0],[1,0]]');
select lives_ok($$ select public.buy_building('lake_round', 2, 0) $$, 'placed beside the pond');
select is(private.balance('d0222222-2222-2222-2222-222222222222'), 1000 - 12 - 8::bigint, 'it costs 8 coins');
select lives_ok($$ select public.set_building_facing((select id from public.placed_buildings where type_id = 'lake_round'), 'west') $$, 'turned to face the pond');
select lives_ok($$ select public.move_building((select id from public.placed_buildings where type_id = 'lake_round'), 0, 1, null) $$, 'moved');
select throws_ok($$ select public.buy_building('water', 4, 4) $$, 'P0002', 'unknown_building', 'water is still painted, not placed');
select throws_ok($$ select public.move_building((select id from public.placed_buildings where type_id = 'water' limit 1), 4, 4, null) $$, '22023', 'cant_move', 'water tiles still can''t be moved');
select * from finish();
rollback;
