-- First-party event tracking, to see where new players drop off.
-- The app logs small named events (sessions, page views, Getting started taps, first task, first building...) through
-- public.track_event(). Nobody can read the table directly; admins see totals through admin_funnel() / admin_events().

create table public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  -- A random id kept in the browser, so a visit before sign-up (landing, sign-up page) joins up with the account.
  anon_id uuid,
  -- A browser session: a new one after 30 minutes without activity.
  session_id uuid,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,39}$'),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 2000),
  path text check (char_length(path) <= 200)
);
create index events_user_time_idx on public.events (user_id, created_at);
create index events_name_time_idx on public.events (name, created_at);
create index events_anon_idx on public.events (anon_id) where anon_id is not null;
alter table public.events enable row level security;
-- No policies and no grants: only track_event() writes, only the admin functions read.
revoke all on public.events from public, anon, authenticated;

-- Signed-out visitors may only log these (the landing and sign-in pages).
create function private.anon_event(p_name text) returns boolean
language sql immutable set search_path = '' as $$
  select p_name in ('landing_view', 'signup_view', 'login_view', 'signup_submit', 'signup_error', 'session_start');
$$;
revoke execute on function private.anon_event(text) from public, anon, authenticated;

create function public.track_event(
  p_name text,
  p_props jsonb default '{}'::jsonb,
  p_anon_id uuid default null,
  p_session_id uuid default null,
  p_path text default null
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  -- Never raise: tracking must not break the app. Bad input is dropped.
  if p_name is null or p_name !~ '^[a-z][a-z0-9_]{1,39}$' then return; end if;
  if auth.uid() is null and not private.anon_event(p_name) then return; end if;
  if p_props is null or jsonb_typeof(p_props) <> 'object' or pg_column_size(p_props) > 2000 then
    p_props := '{}'::jsonb;
  end if;
  insert into public.events (user_id, anon_id, session_id, name, props, path)
  values (auth.uid(), p_anon_id, p_session_id, p_name, p_props, left(p_path, 200));
end $$;
revoke execute on function public.track_event(text, jsonb, uuid, uuid, text) from public;
grant execute on function public.track_event(text, jsonb, uuid, uuid, text) to anon, authenticated;

-- New-player funnel for players who signed up in the last N days (admins excluded).
-- grp 'players': each step counts players who reached it (most steps come from the game tables, so they also cover
-- players from before tracking started). grp 'visitors': browsers (anon ids) on the landing / sign-up pages.
create function public.admin_funnel(p_days integer default 30)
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

-- Every event name in the last N days: how many times and by how many players (admins excluded).
create function public.admin_events(p_days integer default 7)
returns table (name text, events integer, players integer, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return query
    select e.name, count(*)::integer, count(distinct coalesce(e.user_id, e.anon_id))::integer, max(e.created_at)
    from public.events e
    where e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
      and (e.user_id is null or e.user_id not in (select user_id from private.admins))
    group by e.name
    order by 3 desc, 2 desc;
end $$;

revoke execute on function public.admin_funnel(integer), public.admin_events(integer) from public, anon;
grant execute on function public.admin_funnel(integer), public.admin_events(integer) to authenticated;
