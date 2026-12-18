-- Demo cities (2026-12-15). Ten showcase cities made by the team so Top cities isn't empty for new players.
-- Their accounts are listed in private.demo_users. Nobody can sign in to them (no password, no identity).
-- They show in Top cities like any player, but stay out of every /admin number (sign-ups, funnel, player list).
-- The accounts and their buildings were inserted live with execute_sql, not here, so a fresh database has none.
-- To remove them all:  delete from auth.users where id in (select user_id from private.demo_users);
-- (profiles, placed_buildings, coin_ledger and the demo_users rows all cascade.)

create table if not exists private.demo_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on private.demo_users from public, anon, authenticated;

create or replace function public.admin_funnel(p_days integer default 30)
returns table (grp text, step integer, label text, players integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(p_days, 1), 365));
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return query
  with u as (
    select au.id, au.created_at, coalesce(p.timezone, 'UTC') as tz
    from auth.users au left join public.profiles p on p.id = au.id
    where au.created_at >= v_since and au.id not in (select user_id from private.admins)
      and au.id not in (select user_id from private.demo_users)
  ),
  f as (
    select u.id,
      exists (select 1 from public.events e where e.user_id = u.id and e.name in ('tutorial_cta', 'starter_task_added')) as guide_tap,
      exists (select 1 from public.tasks t where t.user_id = u.id)
        or exists (select 1 from public.task_completions c where c.user_id = u.id) as task_added,
      exists (select 1 from public.task_completions c where c.user_id = u.id and c.task_id is not null
        and c.completed_at < u.created_at + interval '1 hour') as checkoff_1h,
      exists (select 1 from public.task_completions c where c.user_id = u.id and c.task_id is not null) as checkoff,
      exists (select 1 from public.placed_buildings b join public.building_types bt on bt.id = b.type_id
        where b.user_id = u.id and bt.category not in ('road', 'landscape')) as built,
      exists (select 1 from public.task_completions c where c.user_id = u.id
        and c.local_day > (u.created_at at time zone u.tz)::date)
        or exists (select 1 from public.events e where e.user_id = u.id
          and (e.created_at at time zone u.tz)::date > (u.created_at at time zone u.tz)::date) as returned
    from u
  )
  select 'players', 1, 'Signed up', count(*)::integer from f
  union all select 'players', 2, 'Tapped a Getting started button (tracked from Dec 12)', count(*) filter (where guide_tap)::integer from f
  union all select 'players', 3, 'Added a task', count(*) filter (where task_added)::integer from f
  union all select 'players', 4, 'Checked off a task within an hour of signing up', count(*) filter (where checkoff_1h)::integer from f
  union all select 'players', 5, 'Checked off a task (ever)', count(*) filter (where checkoff)::integer from f
  union all select 'players', 6, 'Placed a building', count(*) filter (where built)::integer from f
  union all select 'players', 7, 'Came back on a later day', count(*) filter (where returned)::integer from f
  union all select 'visitors', 1, 'Opened the landing page', count(distinct e.anon_id)::integer
    from public.events e where e.name = 'landing_view' and e.created_at >= v_since
  union all select 'visitors', 2, 'Opened the sign-up page', count(distinct e.anon_id)::integer
    from public.events e where e.name = 'signup_view' and e.created_at >= v_since
  union all select 'visitors', 3, 'Pressed Create account', count(distinct e.anon_id)::integer
    from public.events e where e.name = 'signup_submit' and e.created_at >= v_since
  union all select 'visitors', 4, 'Signed up', count(distinct e.anon_id)::integer
    from public.events e where e.name = 'sign_up' and e.created_at >= v_since
  order by 1, 2;
end $$;

create or replace function public.admin_signups(p_days integer default 30)
returns table (day date, signups integer, played integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  select coalesce(timezone, 'UTC') into v_tz from public.profiles where id = auth.uid();
  return query
    select d::date,
      (select count(*)::integer from auth.users u where (u.created_at at time zone v_tz)::date = d::date
         and u.id not in (select user_id from private.demo_users)),
      (select count(*)::integer from auth.users u where (u.created_at at time zone v_tz)::date = d::date
         and u.id not in (select user_id from private.demo_users)
         and exists (select 1 from public.task_completions c where c.user_id = u.id and c.task_id is not null))
    from generate_series((now() at time zone v_tz)::date - (least(greatest(p_days, 1), 365) - 1), (now() at time zone v_tz)::date, interval '1 day') d
    order by 1 desc;
end $$;

create or replace function public.admin_players()
returns table (user_id uuid, email text, display_name text, city_name text, signed_up timestamptz, last_sign_in timestamptz,
  tasks integer, checkoffs integer, last_checkoff timestamptz, buildings integer, population integer, coins bigint,
  land integer, friends integer, tutorial_done boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, p.display_name, p.city_name, u.created_at, u.last_sign_in_at,
      (select count(*)::integer from public.tasks t where t.user_id = u.id),
      (select count(*)::integer from public.task_completions c where c.user_id = u.id and c.task_id is not null),
      (select max(c.completed_at) from public.task_completions c where c.user_id = u.id and c.task_id is not null),
      (select count(*)::integer from public.placed_buildings b join public.building_types bt on bt.id = b.type_id
        where b.user_id = u.id and bt.category not in ('road', 'landscape')),
      private.city_population(u.id),
      private.balance(u.id),
      p.city_size,
      (select count(*)::integer from public.friendships f where f.user_id = u.id),
      exists (select 1 from public.user_rewards r where r.user_id = u.id and r.reward = 'tutorial')
    from auth.users u left join public.profiles p on p.id = u.id
    where not exists (select 1 from private.demo_users d where d.user_id = u.id)
    order by u.created_at desc
    limit 500;
end $$;
