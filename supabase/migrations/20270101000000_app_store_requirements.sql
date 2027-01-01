-- What Apple requires of an app with accounts and player names (App Review Guidelines 5.1.1(v) and 1.2):
-- deleting your account in the app, a filter for offensive names, reporting a player, and blocking a player.

-- 1. Delete account --------------------------------------------------------------------------------------------------
-- Everything a player has hangs off auth.users with "on delete cascade". Visits logged before they signed up (same
-- browser id, no account) go too, unless another account used that browser.
create function public.delete_account(p_confirm text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if p_confirm is distinct from 'DELETE' then
    raise exception 'confirm_delete' using errcode = '22023';
  end if;
  delete from public.events e
  where e.user_id is null
    and e.anon_id in (select mine.anon_id from public.events mine where mine.user_id = v_user and mine.anon_id is not null)
    and not exists (select 1 from public.events o where o.anon_id = e.anon_id and o.user_id is not null and o.user_id <> v_user);
  delete from auth.users u where u.id = v_user;
end $$;

-- 2. Offensive names -------------------------------------------------------------------------------------------------
-- Player and city names are the only text other players see. Common letter swaps (0 for o, $ for s...) are undone first.
create function private.name_allowed(p_name text)
returns boolean
language sql immutable set search_path = '' as $$
  with n as (select translate(lower(coalesce(p_name, '')), '013457@$!', 'oieastasi') as t)
  select t !~ '\m(cunt|shit|shitty|bitch|bitches|whore|slut|rape|rapist|nazi|nazis|kkk|fag|fags|dyke|tranny|kike|spic|chink|gook|wetback|coon|retard|porn|penis|vagina|dildo|cock|pussy|cum|pedo|pedophile|asshole|bastard)s?\M'
    and regexp_replace(t, '[^a-z]', '', 'g') !~ '(fuck|nigger|nigga|faggot|hitler|motherf|childporn|heilh)'
  from n;
$$;

create function private.check_names() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- Signing up must never fail over a name: leave it out instead.
    if not private.name_allowed(new.display_name) then new.display_name := null; end if;
    return new;
  end if;
  if (new.display_name is distinct from old.display_name and not private.name_allowed(new.display_name))
     or (new.city_name is distinct from old.city_name and not private.name_allowed(new.city_name)) then
    raise exception 'name_not_allowed' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger profiles_check_names before insert or update of display_name, city_name on public.profiles
  for each row execute function private.check_names();
revoke execute on function private.name_allowed(text), private.check_names() from public, anon, authenticated;

-- 3. Blocking --------------------------------------------------------------------------------------------------------
create table private.blocked_players (
  user_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index blocked_players_blocked_idx on private.blocked_players (blocked_id);
alter table private.blocked_players enable row level security;
revoke all on private.blocked_players from public, anon, authenticated;

-- Has either of the two blocked the other?
create function private.is_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.blocked_players b
    where (b.user_id = p_a and b.blocked_id = p_b) or (b.user_id = p_b and b.blocked_id = p_a));
$$;
revoke execute on function private.is_blocked(uuid, uuid) from public, anon, authenticated;

-- Blocking ends the friendship and any request, both ways.
create function public.block_player(p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_other = v_user or not exists (select 1 from public.profiles p where p.id = p_other) then
    raise exception 'unknown_player' using errcode = 'P0002';
  end if;
  insert into private.blocked_players (user_id, blocked_id) values (v_user, p_other) on conflict do nothing;
  delete from public.friendships f where (f.user_id = v_user and f.friend_id = p_other) or (f.user_id = p_other and f.friend_id = v_user);
  delete from public.friend_requests r where (r.from_id = v_user and r.to_id = p_other) or (r.from_id = p_other and r.to_id = v_user);
end $$;

create function public.unblock_player(p_other uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.blocked_players b where b.user_id = auth.uid() and b.blocked_id = p_other;
$$;

create function public.my_blocked_players()
returns table (player_id uuid, display_name text, city_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.city_name
  from private.blocked_players b join public.profiles p on p.id = b.blocked_id
  where b.user_id = auth.uid() order by b.created_at desc;
$$;

-- Blocked players don't see each other in Top cities, can't visit, and can't send requests.
create or replace function public.leaderboard()
returns table (rank integer, user_id uuid, display_name text, city_name text, population integer, buildings integer, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select t.rank, t.user_id, p.display_name, p.city_name, t.population, t.buildings, t.user_id = auth.uid()
  from private.top_cities(10) t join public.profiles p on p.id = t.user_id
  where not private.is_blocked(auth.uid(), t.user_id)
  order by t.rank;
$$;

create or replace function public.friend_city(p_friend uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.is_blocked(auth.uid(), p_friend)
     or (not exists (select 1 from public.friendships f where f.user_id = auth.uid() and f.friend_id = p_friend)
         and not exists (select 1 from private.top_cities(10) t where t.user_id = p_friend)) then
    raise exception 'not_a_friend' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'city_name', p.city_name,
      'display_name', p.display_name,
      'city_size', p.city_size,
      'placed', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'type_id', b.type_id, 'x', b.x, 'y', b.y,
                 'facing', b.facing, 'rotated', b.rotated, 'color_seed', b.color_seed) order by b.created_at)
               from public.placed_buildings b where b.user_id = p.id), '[]'::jsonb),
      'controls', coalesce((select jsonb_agg(jsonb_build_object('x', c.x, 'y', c.y, 'kind', c.kind))
               from public.road_controls c where c.user_id = p.id), '[]'::jsonb)
    )
    from public.profiles p where p.id = p_friend
  );
end $$;

create or replace function public.add_friend(p_code text)
returns table (friend_id uuid, city_name text, status text)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_friend public.profiles;
begin
  select * into v_friend from public.profiles p where p.city_code = upper(btrim(p_code));
  -- A block looks the same as a wrong code, so nobody can tell they were blocked.
  if not found or private.is_blocked(v_user, v_friend.id) then
    raise exception 'unknown_city_code' using errcode = 'P0002';
  end if;
  if v_friend.id = v_user then
    raise exception 'own_city_code' using errcode = '22023';
  end if;
  if exists (select 1 from public.friendships f where f.user_id = v_user and f.friend_id = v_friend.id) then
    return query select v_friend.id, v_friend.city_name, 'friends'::text;
  elsif exists (select 1 from public.friend_requests r where r.from_id = v_friend.id and r.to_id = v_user) then
    perform private.make_friends(v_user, v_friend.id); -- they asked first: that's a yes
    return query select v_friend.id, v_friend.city_name, 'friends'::text;
  else
    insert into public.friend_requests (from_id, to_id) values (v_user, v_friend.id) on conflict do nothing;
    return query select v_friend.id, v_friend.city_name, 'requested'::text;
  end if;
end $$;

-- 4. Reports ---------------------------------------------------------------------------------------------------------
-- The names are copied, so a report still makes sense after the player changes them. Admins see open reports on /admin.
create table private.player_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('name', 'harassment', 'cheating', 'other')),
  display_name text,
  city_name text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index player_reports_open_idx on private.player_reports (created_at) where resolved_at is null;
create index player_reports_reporter_idx on private.player_reports (reporter_id);
create index player_reports_reported_idx on private.player_reports (reported_id);
alter table private.player_reports enable row level security;
revoke all on private.player_reports from public, anon, authenticated;

create function public.report_player(p_other uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_other = v_user or not exists (select 1 from public.profiles p where p.id = p_other) then
    raise exception 'unknown_player' using errcode = 'P0002';
  end if;
  if (select count(*) from private.player_reports r where r.reporter_id = v_user and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_reports' using errcode = '22023';
  end if;
  insert into private.player_reports (reporter_id, reported_id, reason, display_name, city_name)
  select v_user, p.id, p_reason, p.display_name, p.city_name from public.profiles p
  where p.id = p_other
    and not exists (select 1 from private.player_reports r
      where r.reporter_id = v_user and r.reported_id = p_other and r.reason = p_reason and r.resolved_at is null);
end $$;

create function public.admin_reports()
returns table (id bigint, created_at timestamptz, reason text, reported_id uuid, reported_email text, display_name text, city_name text, reporter_email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  return query
    select r.id, r.created_at, r.reason, r.reported_id, u.email::text, r.display_name, r.city_name, ru.email::text
    from private.player_reports r
    join auth.users u on u.id = r.reported_id
    left join auth.users ru on ru.id = r.reporter_id
    where r.resolved_at is null
    order by r.created_at;
end $$;

-- Close a report; with p_clear_names the player's name and city name go back to the defaults.
create function public.admin_resolve_report(p_id bigint, p_clear_names boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_reported uuid;
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update private.player_reports r set resolved_at = now() where r.id = p_id returning r.reported_id into v_reported;
  if p_clear_names and v_reported is not null then
    update public.profiles p set display_name = null, city_name = default where p.id = v_reported;
  end if;
end $$;

revoke execute on function public.delete_account(text), public.block_player(uuid), public.unblock_player(uuid),
  public.my_blocked_players(), public.report_player(uuid, text), public.admin_reports(),
  public.admin_resolve_report(bigint, boolean) from public, anon;
grant execute on function public.delete_account(text), public.block_player(uuid), public.unblock_player(uuid),
  public.my_blocked_players(), public.report_player(uuid, text), public.admin_reports(),
  public.admin_resolve_report(bigint, boolean) to authenticated;
