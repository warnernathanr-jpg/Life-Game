-- Admin phone alerts about player reports: who gets them, when, and only until they're sent or the report is closed.
begin;
select plan(11);

insert into auth.users (id, email) values
  ('e1111111-1111-4111-8111-111111111111', 'ra1@example.com'),
  ('e2222222-2222-4222-8222-222222222222', 'ra2@example.com'),
  ('e3333333-3333-4333-8333-333333333333', 'ra3@example.com');
insert into private.admins (user_id) values ('e3333333-3333-4333-8333-333333333333');
insert into vault.decrypted_secrets (name, decrypted_secret) values ('reminder_secret', repeat('s', 40));
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('e1111111-1111-4111-8111-111111111111', 'https://push.example/player', repeat('k', 87), repeat('a', 22)),
  ('e3333333-3333-4333-8333-333333333333', 'https://push.example/admin1', repeat('k', 87), repeat('a', 22)),
  ('e3333333-3333-4333-8333-333333333333', 'https://push.example/admin2', repeat('k', 87), repeat('a', 22));

set local role anon;
select throws_ok($$ select * from public.report_alerts_due('wrong') $$, 'forbidden', 'due needs the secret');
select throws_ok($$ select public.report_alerts_sent('wrong', 'new', '{1}') $$, 'forbidden', 'sent needs the secret');
select is_empty($$ select * from public.report_alerts_due(repeat('s', 40)) $$, 'nothing without reports');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1111111-1111-4111-8111-111111111111"}', true);
select public.report_player('e2222222-2222-4222-8222-222222222222', 'name');

set local role anon;
select results_eq($$ select kind, open_count, endpoint from public.report_alerts_due(repeat('s', 40)) order by endpoint $$,
  $$ values ('new', 1, 'https://push.example/admin1'), ('new', 1, 'https://push.example/admin2') $$, 'a new report alerts every admin device, and no player');
select isnt_empty($$ select * from public.report_alerts_due(repeat('s', 40)) $$, 'still due until it was sent');
select public.report_alerts_sent(repeat('s', 40), 'new', (select report_ids from public.report_alerts_due(repeat('s', 40)) limit 1));
select is_empty($$ select * from public.report_alerts_due(repeat('s', 40)) $$, 'sent once');

reset role;
update private.player_reports set created_at = now() - interval '11 hours';
select is_empty($$ select * from public.report_alerts_due(repeat('s', 40)) $$, 'no reminder after 11 hours');
update private.player_reports set created_at = now() - interval '12 hours';
select results_eq($$ select distinct kind from public.report_alerts_due(repeat('s', 40)) $$, $$ values ('reminder') $$, 'a reminder after 12');
savepoint s;
update private.player_reports set resolved_at = now();
select is_empty($$ select * from public.report_alerts_due(repeat('s', 40)) $$, 'not once the report is closed');
rollback to savepoint s;
select lives_ok($$ select public.report_alerts_sent(repeat('s', 40), 'reminder', (select report_ids from public.report_alerts_due(repeat('s', 40)) limit 1)) $$, 'mark the reminder');
select is_empty($$ select * from public.report_alerts_due(repeat('s', 40)) $$, 'only one reminder');

select * from finish();
rollback;
