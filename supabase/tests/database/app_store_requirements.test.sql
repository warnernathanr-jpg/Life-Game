-- Deleting an account, the name filter, blocking and reporting.
begin;
select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1111111-1111-1111-1111-111111111111', 'as1@example.com', '{"display_name":"Ann"}'),
  ('a2222222-2222-2222-2222-222222222222', 'as2@example.com', '{"display_name":"F u c k you"}'),
  ('a3333333-3333-3333-3333-333333333333', 'as3@example.com', '{"display_name":"Cy"}');
insert into private.admins (user_id) values ('a3333333-3333-3333-3333-333333333333');
update public.profiles set city_code = 'AAAAA2' where id = 'a1111111-1111-1111-1111-111111111111';
update public.profiles set city_code = 'BBBBB2' where id = 'a2222222-2222-2222-2222-222222222222';
select is((select display_name from public.profiles where id = 'a2222222-2222-2222-2222-222222222222'), null, 'an offensive sign-up name is left out');
insert into public.friendships (user_id, friend_id) values
  ('a1111111-1111-1111-1111-111111111111', 'a2222222-2222-2222-2222-222222222222'),
  ('a2222222-2222-2222-2222-222222222222', 'a1111111-1111-1111-1111-111111111111');
insert into public.events (user_id, anon_id, name) values
  (null, 'b1111111-1111-1111-1111-111111111111', 'landing_view'), ('a1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'sign_up'),
  (null, 'b2222222-2222-2222-2222-222222222222', 'landing_view');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1111111-1111-1111-1111-111111111111"}', true);
select lives_ok($$ update public.profiles set city_name = 'Scunthorpe Heights', display_name = 'Dick Hancock' where id = auth.uid() $$, 'ordinary names are fine');
select throws_ok($$ update public.profiles set city_name = 'Sh1t Town' where id = auth.uid() $$, 'name_not_allowed', 'offensive city names are refused');
select throws_ok($$ update public.profiles set display_name = 'H.i.t.l.e.r' where id = auth.uid() $$, 'name_not_allowed', 'spaced-out ones too');

select throws_ok($$ select public.report_player(auth.uid(), 'name') $$, 'unknown_player', 'no reporting yourself');
select lives_ok($$ select public.report_player('a2222222-2222-2222-2222-222222222222', 'name') $$, 'report a player');
select public.report_player('a2222222-2222-2222-2222-222222222222', 'name');
select throws_ok($$ select * from public.admin_reports() $$, 'not_admin', 'players cannot read reports');
select throws_ok($$ select public.admin_resolve_report(1, true) $$, 'not_admin', 'or close them');
select throws_ok($$ select * from private.player_reports $$, '42501', null, 'the table is closed');

select lives_ok($$ select public.friend_city('a2222222-2222-2222-2222-222222222222') $$, 'friends can visit');
select lives_ok($$ select public.block_player('a2222222-2222-2222-2222-222222222222') $$, 'block a friend');
select throws_ok($$ select public.friend_city('a2222222-2222-2222-2222-222222222222') $$, 'not_a_friend', 'no visiting after a block');
select is((select count(*)::int from public.my_friends()), 0, 'the friendship is over');
select is((select count(*)::int from public.my_blocked_players()), 1, 'listed as blocked');
select set_config('request.jwt.claims', '{"sub":"a2222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::int from public.my_friends()), 0, 'on both sides');
select throws_ok($$ select * from public.add_friend('AAAAA2') $$, 'unknown_city_code', 'a blocked player cannot ask again');
select is((select count(*)::int from public.my_blocked_players()), 0, 'and is not told');

select set_config('request.jwt.claims', '{"sub":"a3333333-3333-3333-3333-333333333333"}', true);
select results_eq($$ select reason, reported_email, reporter_email from public.admin_reports() $$, $$ values ('name', 'as2@example.com', 'as1@example.com') $$, 'admins see one open report');
select public.admin_resolve_report((select id from public.admin_reports()), true);
select is((select count(*)::int from public.admin_reports()), 0, 'and can close it');

select set_config('request.jwt.claims', '{"sub":"a1111111-1111-1111-1111-111111111111"}', true);
select public.unblock_player('a2222222-2222-2222-2222-222222222222');
select results_eq($$ select status from public.add_friend('BBBBB2') $$, $$ values ('requested') $$, 'unblocking lets you ask again');
select throws_ok($$ select public.delete_account('delete') $$, 'confirm_delete', 'deleting needs the exact word');
select lives_ok($$ select public.delete_account('DELETE') $$, 'delete my account');
reset role;
select is((select count(*)::int from auth.users where id = 'a1111111-1111-1111-1111-111111111111')
  + (select count(*)::int from public.profiles where id = 'a1111111-1111-1111-1111-111111111111')
  + (select count(*)::int from public.coin_ledger where user_id = 'a1111111-1111-1111-1111-111111111111')
  + (select count(*)::int from public.events where anon_id = 'b1111111-1111-1111-1111-111111111111'), 0, 'nothing of theirs is left');
select is((select count(*)::int from public.events where anon_id = 'b2222222-2222-2222-2222-222222222222'), 1, 'other visitors stay');
select * from finish();
rollback;
