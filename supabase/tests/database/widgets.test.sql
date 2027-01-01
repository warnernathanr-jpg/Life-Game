-- Widget keys: read what the widgets show, check off a task, and nothing for anyone else.
begin;
select plan(19);

insert into auth.users (id, email) values
  ('a1111111-1111-4111-8111-111111111111', 'w1@example.com'),
  ('a2222222-2222-4222-8222-222222222222', 'w2@example.com');
insert into public.tasks (id, user_id, title, area, difficulty, repeat, times_of_day) values
  ('b1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'Walk', 'health', 'easy', 'daily', null),
  ('b1111111-1111-4111-8111-222222222222', 'a1111111-1111-4111-8111-111111111111', 'Eat well', 'health', 'easy', 'daily', '{morning,night}'),
  ('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 'Secret', 'work', 'easy', 'daily', null);
create temp table k (n integer, token text);
grant all on k to anon, authenticated;

set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.create_widget_token() $$, '42501', null, 'signed-out visitors get no key');
select throws_ok($$ select public.widget_state('nope') $$, 'bad_token', 'a made-up key is refused');
select throws_ok($$ select public.widget_state(null) $$, 'bad_token', 'so is none');
select throws_ok($$ select * from private.widget_tokens $$, '42501', null, 'the table is closed');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1111111-1111-4111-8111-111111111111"}', true);
insert into k values (1, public.create_widget_token());
select is((select length(token) from k where n = 1), 64, 'a signed-in player gets a key');

set local role anon;
select set_config('request.jwt.claims', '', true);
select is((select jsonb_array_length(public.widget_state(token)->'tasks') from k where n = 1), 2, 'the key reads its owner''s tasks only');
select is((select public.widget_state(token)->>'city_name' from k where n = 1), null, 'an unnamed city has no name');
select is((select public.widget_complete(token, 'b1111111-1111-4111-8111-111111111111') from k where n = 1), 20, 'checking off pays the task and the daily bonus');
select is((select public.widget_state(token)->>'balance' from k where n = 1), '120', 'and the balance follows');
select is(coalesce(current_setting('request.jwt.claims', true), ''), '', 'the caller stays signed out afterwards');
select throws_ok($$ select public.widget_complete((select token from k where n = 1), 'b1111111-1111-4111-8111-111111111111') $$, 'already_done', 'only once a day');
select is((select public.widget_complete(token, 'b1111111-1111-4111-8111-222222222222', 'morning') from k where n = 1), 10, 'one time of day');
select throws_ok($$ select public.widget_complete((select token from k where n = 1), 'b2222222-2222-4222-8222-222222222222') $$, 'task_not_found', 'not someone else''s task');
select public.drop_widget_token((select token from k where n = 1));
select throws_ok($$ select public.widget_state((select token from k where n = 1)) $$, 'bad_token', 'a dropped key stops working');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1111111-1111-4111-8111-111111111111"}', true);
insert into k select g, public.create_widget_token() from generate_series(2, 7) g;
reset role;
select is((select count(*)::int from private.widget_tokens), 5, 'five keys at most');
select is((select count(*)::int from public.events where name = 'task_completed' and props->>'from' = 'widget'), 2, 'check-offs are logged as from a widget');
set local role anon;
select throws_ok($$ select public.widget_state((select token from k where n = 2)) $$, 'bad_token', 'the oldest one went');
select lives_ok($$ select public.widget_state((select token from k where n = 7)) $$, 'the newest works');
reset role;
update private.widget_tokens set used_at = now() - interval '91 days';
select throws_ok($$ select public.widget_state((select token from k where n = 7)) $$, 'bad_token', 'unused for 90 days: expired');
select * from finish();
rollback;
