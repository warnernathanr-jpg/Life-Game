-- Daily bonus (first check-off of the day, grows with days played, never resets) and who gets a daily reminder.
begin;
select plan(18);

insert into auth.users (id, email) values
  ('d1111111-1111-1111-1111-111111111111', 'dr1@example.com'),
  ('d2222222-2222-2222-2222-222222222222', 'dr2@example.com'),
  ('d3333333-3333-3333-3333-333333333333', 'dr3@example.com'),
  ('d4444444-4444-4444-4444-444444444444', 'dr4@example.com'),
  ('d5555555-5555-5555-5555-555555555555', 'dr5@example.com');

-- Everyone lives in a time zone where it's 6 PM right now (their default reminder hour).
update public.profiles set timezone = (
  select 'Etc/GMT' || case when o > 0 then '-' || o::text when o < 0 then '+' || (-o)::text else '' end
  from (select ((18 - extract(hour from now() at time zone 'UTC')::integer + 36) % 24) - 12 as o) x
);
-- (offsets past +12 aren't valid Etc zones; -12..+11 covers every hour)
insert into vault.decrypted_secrets (name, decrypted_secret) values ('reminder_secret', repeat('s', 40));

-- Player 1: daily bonus.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-1111-1111-1111-111111111111"}', true);
select results_eq($$ select coins, day_number from public.claim_daily_bonus() $$, $$ values (0, 1) $$, 'no bonus before a check-off');
insert into public.tasks (title, area, difficulty, repeat) values ('Walk', 'health', 'easy', 'daily');
select public.complete_task((select id from public.tasks where title = 'Walk'));
select results_eq($$ select coins, day_number, balance from public.claim_daily_bonus() $$, $$ values (10, 1, 120::bigint) $$, 'first day: +10');
select results_eq($$ select coins from public.claim_daily_bonus() $$, $$ values (0) $$, 'only once a day');
select results_eq($$ select coins, paid_today, day_number from public.my_daily_bonus() $$, $$ values (10, true, 1) $$, 'Tasks page sees it collected');
select is((select count(*)::int from public.coin_ledger where reason like 'Daily bonus%'), 1, 'one ledger row');
select throws_ok($$ select * from private.daily_bonuses $$, '42501', null, 'players cannot read the bonus table');

-- Player 2: played on 2 earlier (not consecutive) days, then 6 earlier days: the bonus grows and caps, never resets.
reset role;
insert into public.tasks (id, user_id, title, area, difficulty, repeat) values ('d2000000-0000-0000-0000-000000000001', 'd2222222-2222-2222-2222-222222222222', 'Read', 'knowledge', 'easy', 'daily');
insert into public.task_completions (task_id, user_id, area, period_start, local_day, coins)
select 'd2000000-0000-0000-0000-000000000001', 'd2222222-2222-2222-2222-222222222222', 'knowledge', d, d, 10
from (select (now() at time zone p.timezone)::date - g as d from public.profiles p, generate_series(5, 9, 4) g where p.id = 'd2222222-2222-2222-2222-222222222222') x;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d2222222-2222-2222-2222-222222222222"}', true);
select results_eq($$ select coins, paid_today, day_number from public.my_daily_bonus() $$, $$ values (20, false, 3) $$, 'third day played (days skipped in between): +20');
reset role;
insert into public.task_completions (task_id, user_id, area, period_start, local_day, coins)
select 'd2000000-0000-0000-0000-000000000001', 'd2222222-2222-2222-2222-222222222222', 'knowledge', d, d, 10
from (select (now() at time zone p.timezone)::date - g as d from public.profiles p, generate_series(10, 13) g where p.id = 'd2222222-2222-2222-2222-222222222222') x;
set local role authenticated;
select public.complete_task('d2000000-0000-0000-0000-000000000001');
select results_eq($$ select coins, day_number from public.claim_daily_bonus() $$, $$ values (30, 7) $$, 'caps at +30');

-- Reminders.
select set_config('request.jwt.claims', '{"sub":"d3333333-3333-3333-3333-333333333333"}', true);
select public.save_push_subscription('https://push.example.com/p3', repeat('k', 40), repeat('a', 16), 'Phone 3');
select set_config('request.jwt.claims', '{"sub":"d4444444-4444-4444-4444-444444444444"}', true);
select public.save_push_subscription('https://push.example.com/p4', repeat('k', 40), repeat('a', 16), 'Phone 4');
update public.profiles set reminders_on = false where id = auth.uid();
select set_config('request.jwt.claims', '{"sub":"d5555555-5555-5555-5555-555555555555"}', true);
select public.save_push_subscription('https://push.example.com/p5', repeat('k', 40), repeat('a', 16), 'Phone 5');
select throws_ok($$ update public.profiles set reminder_hour = 3 where id = auth.uid() $$, '23514', null, 'only the offered hours');
select set_config('request.jwt.claims', '{"sub":"d1111111-1111-1111-1111-111111111111"}', true);
select public.save_push_subscription('https://push.example.com/p1', repeat('k', 40), repeat('a', 16), 'Phone 1');

reset role;
-- Player 5 ignored 3 reminders in a row (the last one yesterday).
insert into private.reminder_log (user_id, day)
select 'd5555555-5555-5555-5555-555555555555', (now() at time zone p.timezone)::date - g from public.profiles p, generate_series(1, 3) g
where p.id = 'd5555555-5555-5555-5555-555555555555';

set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select * from public.reminders_due('wrong') $$, '42501', 'forbidden', 'needs the secret');
select throws_ok($$ select * from public.claim_daily_bonus() $$, '42501', null, 'signed-out visitors cannot claim');
select results_eq($$ select user_id, endpoint, city_name, bonus from public.reminders_due(repeat('s', 40)) $$,
  $$ values ('d3333333-3333-3333-3333-333333333333'::uuid, 'https://push.example.com/p3', null::text, 10) $$,
  'only the player who has not checked off today, has reminders on and has not ignored three');
select is((select count(*)::int from public.reminders_due(repeat('s', 40))), 0, 'a second run in the same hour sends nothing');

reset role;
select is((select count(*)::int from public.events where name = 'reminder_sent' and user_id = 'd3333333-3333-3333-3333-333333333333'), 1, 'sent is logged as an event');
-- Player 5's last reminder was a week ago: a weekly one goes out.
update private.reminder_log set day = day - 6 where user_id = 'd5555555-5555-5555-5555-555555555555';
delete from private.reminder_log where user_id = 'd3333333-3333-3333-3333-333333333333';
-- Player 3 checked off today: no reminder.
insert into public.tasks (id, user_id, title, area, difficulty, repeat) values ('d3000000-0000-0000-0000-000000000001', 'd3333333-3333-3333-3333-333333333333', 'Run', 'health', 'easy', 'daily');
insert into public.task_completions (task_id, user_id, area, period_start, local_day, coins)
select 'd3000000-0000-0000-0000-000000000001', p.id, 'health', (now() at time zone p.timezone)::date, (now() at time zone p.timezone)::date, 10
from public.profiles p where p.id = 'd3333333-3333-3333-3333-333333333333';
set local role anon;
select results_eq($$ select user_id from public.reminders_due(repeat('s', 40)) $$,
  $$ values ('d5555555-5555-5555-5555-555555555555'::uuid) $$, 'weekly after three ignored; nobody who already played today');

-- Eight ignored: stops.
reset role;
delete from private.reminder_log where user_id = 'd5555555-5555-5555-5555-555555555555';
insert into private.reminder_log (user_id, day)
select 'd5555555-5555-5555-5555-555555555555', (now() at time zone p.timezone)::date - 7 * g from public.profiles p, generate_series(1, 8) g
where p.id = 'd5555555-5555-5555-5555-555555555555';
set local role anon;
select is((select count(*)::int from public.reminders_due(repeat('s', 40))), 0, 'stops after eight ignored');

select results_eq($$ select public.reminders_drop_devices(repeat('s', 40), array['https://push.example.com/p5']) $$, $$ values (1) $$, 'dead devices are dropped');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-1111-1111-1111-111111111111"}', true);
select public.drop_push_subscription('https://push.example.com/p1');
reset role;
select is((select count(*)::int from public.push_subscriptions where user_id = 'd1111111-1111-1111-1111-111111111111'), 0, 'a player can forget their own device');

select * from finish();
rollback;
