-- Goal steps and reached goals add area points to the goal's life area; taking the coins back takes the points too.
begin;
select plan(7);

insert into auth.users (id, email) values ('f5111111-1111-1111-1111-111111111111', 'gap@example.com');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f5111111-1111-1111-1111-111111111111"}', true);

insert into public.goals (id, title, target_date, difficulty, area) values
  ('f5222222-2222-2222-2222-222222222222', 'Run a 10k', current_date + 30, 'hard', 'health');
insert into public.goals (id, title, target_date, difficulty) values
  ('f5333333-3333-3333-3333-333333333333', 'No area', current_date + 30, 'easy');
insert into public.goal_steps (id, goal_id, title, position, difficulty) values
  ('f5444444-4444-4444-4444-444444444444', 'f5222222-2222-2222-2222-222222222222', 'Run 5k', 0, 'hard'),
  ('f5555555-5555-5555-5555-555555555555', 'f5333333-3333-3333-3333-333333333333', 'Step', 0, 'epic');

select public.complete_goal_step('f5444444-4444-4444-4444-444444444444');
select results_eq($$ select health from public.my_progress() $$, $$ values (50::bigint) $$, 'a hard step adds 50 Health points');
select public.complete_goal_step('f5555555-5555-5555-5555-555555555555');
select results_eq($$ select health + work + knowledge + personal from public.my_progress() $$, $$ values (50::bigint) $$, 'a goal without an area adds no points');
select public.undo_goal_step('f5444444-4444-4444-4444-444444444444');
select results_eq($$ select health from public.my_progress() $$, $$ values (0::bigint) $$, 'unchecking takes the points back');
select public.complete_goal_step('f5444444-4444-4444-4444-444444444444');

reset role;
update public.goals set created_at = now() - interval '4 days' where id = 'f5222222-2222-2222-2222-222222222222';
set local role authenticated;
select public.complete_goal('f5222222-2222-2222-2222-222222222222');
select results_eq($$ select health from public.my_progress() $$, $$ values (550::bigint) $$, 'reaching a hard goal adds 500 more');
reset role;
select ok(private.is_unlocked('f5111111-1111-1111-1111-111111111111', (select t from public.building_types t where id = 'hospital')),
  'goal points unlock buildings (Hospital, 500 Health)');
set local role authenticated;
select public.reopen_goal('f5222222-2222-2222-2222-222222222222');
select results_eq($$ select health from public.my_progress() $$, $$ values (50::bigint) $$, 'reopening takes the goal points back');
reset role;
select ok(not private.is_unlocked('f5111111-1111-1111-1111-111111111111', (select t from public.building_types t where id = 'hospital')),
  'and the building locks again');

select * from finish();
rollback;
