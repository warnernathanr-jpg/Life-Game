-- Home screen widgets for the iPhone app.
--
-- A widget runs outside the app, without the player's sign-in cookie. So the signed-in app asks for a widget key
-- (create_widget_token) and hands it to the widgets on that phone. The key can do two things only: read what the widgets
-- show (widget_state) and check off a task (widget_complete). It can't read the account, spend coins or change anything else.
-- Only a hash is stored. Each player keeps their 5 newest keys; one unused for 90 days stops working, and signing out drops it.
-- /api/widget calls the last three with the publishable key; the widget key is the guard.

create table private.widget_tokens (
  token_hash bytea primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  used_at timestamptz not null default now()
);
create index widget_tokens_user_idx on private.widget_tokens (user_id, created_at);
alter table private.widget_tokens enable row level security;
revoke all on private.widget_tokens from public, anon, authenticated;

create function public.create_widget_token()
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform private.lock_profile(v_user); -- refuses signed-out callers
  insert into private.widget_tokens (token_hash, user_id, created_at)
  values (sha256(convert_to(v_token, 'UTF8')), v_user, clock_timestamp());
  delete from private.widget_tokens w
  where w.user_id = v_user
    and w.token_hash not in (select n.token_hash from private.widget_tokens n where n.user_id = v_user order by n.created_at desc limit 5);
  return v_token;
end $$;

-- Who a key belongs to. Raises bad_token for an unknown or expired one.
create function private.widget_user(p_token text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  update private.widget_tokens w set used_at = now()
  where w.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) and w.used_at > now() - interval '90 days'
  returning w.user_id into v_user;
  if v_user is null then
    raise exception 'bad_token' using errcode = '28000';
  end if;
  return v_user;
end $$;
revoke execute on function private.widget_user(text) from public, anon, authenticated;

-- Everything the widgets show. Acts as the key's owner (the claims setting lasts for this call's transaction), so the tasks
-- come from the same my_tasks() the app uses; src/lib/widget.ts picks today's from them.
create function public.widget_state(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.widget_user(p_token);
  v_before text := current_setting('request.jwt.claims', true);
  v_state jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  select jsonb_build_object(
    'today', d.today,
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.my_tasks() t where t.archived_at is null), '[]'::jsonb),
    'balance', private.balance(p.id),
    'coins_today', coalesce((select sum(l.amount) from public.coin_ledger l
      where l.user_id = p.id and l.kind in ('task', 'task_undo', 'bonus', 'focus', 'goal')
        and (l.created_at at time zone p.timezone)::date = d.today), 0),
    'focus_minutes', coalesce((select sum(f.minutes) from public.focus_sessions f
      where f.user_id = p.id and f.status = 'completed' and f.local_day = d.today), 0),
    'city_name', case when p.city_name in ('Click Here to Name City', 'My City') then null else p.city_name end,
    'population', private.city_population(p.id)
  ) into v_state
  from public.profiles p cross join lateral (select private.local_today(p.timezone) as today) d
  where p.id = v_user;
  perform set_config('request.jwt.claims', coalesce(v_before, ''), true);
  return v_state;
end $$;

-- Check a task off from a widget: the same complete_task() and daily bonus as in the app.
create function public.widget_complete(p_token text, p_task_id uuid, p_slot text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.widget_user(p_token);
  v_before text := current_setting('request.jwt.claims', true);
  v_coins integer;
  v_bonus integer;
  v_day integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  select c.coins into v_coins from public.complete_task(p_task_id, p_slot) c;
  select b.coins, b.day_number into v_bonus, v_day from public.claim_daily_bonus() b;
  perform set_config('request.jwt.claims', coalesce(v_before, ''), true);
  insert into public.events (user_id, name, props) values (v_user, 'task_completed', jsonb_build_object('coins', v_coins, 'from', 'widget'));
  if v_bonus > 0 then
    insert into public.events (user_id, name, props) values (v_user, 'daily_bonus', jsonb_build_object('coins', v_bonus, 'day', v_day));
  end if;
  return v_coins + v_bonus;
end $$;

-- Signing out on that phone: the key stops working.
create function public.drop_widget_token(p_token text)
returns void
language sql security definer set search_path = '' as $$
  delete from private.widget_tokens where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'));
$$;

revoke execute on function public.create_widget_token(), public.widget_state(text), public.widget_complete(text, uuid, text), public.drop_widget_token(text)
  from public, anon;
grant execute on function public.create_widget_token() to authenticated;
grant execute on function public.widget_state(text), public.widget_complete(text, uuid, text), public.drop_widget_token(text) to anon, authenticated;
