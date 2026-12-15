-- Goals earn area points too: a checked step and a reached goal add points to the goal's life area,
-- equal to the coins they paid (step: like a task, 10 / 25 / 50 / 100; goal: ten times its tier, from day 3).
-- Unchecking, deleting a checked step or reopening a goal takes the coins back, and the points with them.
-- Goals without a life area earn coins only.
create or replace function private.area_points(p_user uuid)
returns table (area public.life_area, points bigint) language sql stable set search_path = '' as $$
  select a.area, sum(a.points)::bigint from (
    select c.area, c.points from public.task_completions c where c.user_id = p_user
    union all
    select f.area, f.points from public.focus_sessions f where f.user_id = p_user and f.area is not null
    union all
    select g.area, s.coins from public.goal_steps s join public.goals g on g.id = s.goal_id
    where s.user_id = p_user and g.area is not null and s.done_at is not null and s.coins > 0
    union all
    select g.area, g.reward_coins from public.goals g
    where g.user_id = p_user and g.area is not null and g.completed_at is not null and g.reward_coins > 0
  ) a group by a.area;
$$;
