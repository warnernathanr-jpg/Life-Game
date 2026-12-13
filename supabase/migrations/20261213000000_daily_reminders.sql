-- Daily reminders (web push) and the daily bonus.
--
-- Reminders: once a day, at the player's chosen local hour, a push notification goes to every device they turned
-- notifications on for, unless they've already checked off a task that day. After 3 reminders in a row without a
-- check-off it drops to once a week, and after 8 it stops until they check something off again.
-- Sending happens in the app (/api/reminders, which holds the VAPID private key); this file only decides who is due.
-- The route proves itself with a shared secret kept in Supabase Vault ('reminder_secret') and in Vercel
-- (REMINDER_SECRET), so the app still never needs the service-role key.
--
-- Daily bonus: the first check-off of each local day pays 10 coins, plus 5 for every earlier day played, up to 30.
-- "Days played" counts days with a check-off and never resets (PROJECT.md: never punish missed days).

-- Player settings ------------------------------------------------------------------------------------------------
alter table public.profiles
  add column reminders_on boolean not null default true,
  add column reminder_hour smallint not null default 18 check (reminder_hour in (9, 12, 18, 20));
grant update (reminders_on, reminder_hour) on public.profiles to authenticated;

-- Reminders sent: one row per player per local day. opened_at is set when the notification is tapped.
create table private.reminder_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  sent_at timestamptz not null default now(),
  devices integer not null default 0,
  primary key (user_id, day)
);

-- Daily bonuses paid: one per player per local day.
create table private.daily_bonuses (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  coins integer not null check (coins > 0),
  primary key (user_id, day)
);

-- Daily bonus -----------------------------------------------------------------------------------------------------

-- Days with a real check-off (hand-granted test points pay 0 coins and don't count) before p_day.
create function private.days_played_before(p_user uuid, p_day date)
returns integer language sql stable set search_path = '' as $$
  select count(distinct c.local_day)::integer from public.task_completions c
  where c.user_id = p_user and c.local_day < p_day and c.coins > 0;
$$;

create function private.daily_bonus_coins(p_days_before integer)
returns integer language sql immutable set search_path = '' as $$
  select 10 + 5 * least(greatest(p_days_before, 0), 4);
$$;

-- Pay today's daily bonus if the player has checked off a task today and hasn't had it yet.
-- Returns the coins paid now (0 if not due), which day of playing today is, and the balance.
create function public.claim_daily_bonus()
returns table (coins integer, day_number integer, balance bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_today date;
  v_before integer;
  v_coins integer;
  v_rows integer;
begin
  v_profile := private.lock_profile(v_user);
  v_today := private.local_today(v_profile.timezone);
  v_before := private.days_played_before(v_user, v_today);
  if not exists (select 1 from public.task_completions c where c.user_id = v_user and c.local_day = v_today and c.coins > 0) then
    return query select 0, v_before + 1, private.balance(v_user);
    return;
  end if;
  v_coins := private.daily_bonus_coins(v_before);
  insert into private.daily_bonuses (user_id, day, coins) values (v_user, v_today, v_coins) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return query select 0, v_before + 1, private.balance(v_user);
    return;
  end if;
  insert into public.coin_ledger (user_id, amount, kind, reason)
  values (v_user, v_coins, 'bonus', 'Daily bonus (day ' || (v_before + 1) || ' played)');
  return query select v_coins, v_before + 1, private.balance(v_user);
end $$;

-- What today's bonus is and whether it's been collected (for the Tasks page).
create function public.my_daily_bonus()
returns table (coins integer, paid_today boolean, day_number integer)
language sql stable security definer set search_path = '' as $$
  with me as (select p.id, private.local_today(p.timezone) as today from public.profiles p where p.id = auth.uid()),
  d as (select me.id, me.today, private.days_played_before(me.id, me.today) as before from me)
  select coalesce(b.coins, private.daily_bonus_coins(d.before)), b.user_id is not null, d.before + 1
  from d left join private.daily_bonuses b on b.user_id = d.id and b.day = d.today;
$$;

revoke execute on function public.claim_daily_bonus(), public.my_daily_bonus() from public, anon;
grant execute on function public.claim_daily_bonus(), public.my_daily_bonus() to authenticated;

-- Reminders -------------------------------------------------------------------------------------------------------

create function private.reminder_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32 and p_secret = (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'reminder_secret' limit 1), false);
$$;
revoke execute on function private.reminder_secret_ok(text) from public, anon, authenticated;

-- Who gets a reminder right now. Called once an hour by the sender; each player is logged as sent here, so a second
-- call in the same hour returns nobody. One row per device.
create function public.reminders_due(p_secret text)
returns table (user_id uuid, endpoint text, p256dh text, auth text, city_name text, bonus integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.reminder_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with cand as (
    select p.id, p.city_name, private.local_today(p.timezone) as today
    from public.profiles p
    where p.reminders_on
      and extract(hour from now() at time zone p.timezone)::integer = p.reminder_hour
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  ),
  state as (
    select c.*,
      (select max(t.local_day) from public.task_completions t where t.user_id = c.id and t.coins > 0) as last_play,
      (select max(r.day) from private.reminder_log r where r.user_id = c.id) as last_sent
    from cand c
  ),
  due as (
    select s.*, (select count(*) from private.reminder_log r where r.user_id = s.id and r.day > coalesce(s.last_play, '-infinity'::date))::integer as ignored
    from state s
    where coalesce(s.last_play, '-infinity'::date) < s.today          -- nothing checked off today
      and coalesce(s.last_sent, '-infinity'::date) < s.today          -- not reminded today
  ),
  picked as (
    select d.* from due d
    where d.ignored < 3 or (d.ignored < 8 and d.today - d.last_sent >= 7)
  ),
  logged as (
    insert into private.reminder_log (user_id, day, devices)
    select pk.id, pk.today, (select count(*) from public.push_subscriptions s where s.user_id = pk.id)
    from picked pk
    on conflict do nothing
    returning user_id, devices
  ),
  ev as (
    insert into public.events (user_id, name, props)
    select l.user_id, 'reminder_sent', jsonb_build_object('devices', l.devices, 'ignored', pk.ignored)
    from logged l join picked pk on pk.id = l.user_id
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth,
    case when pk.city_name in ('Click Here to Name City', 'My City') then null else pk.city_name end,
    private.daily_bonus_coins(private.days_played_before(pk.id, pk.today))
  from logged l
  join picked pk on pk.id = l.user_id
  join public.push_subscriptions s on s.user_id = l.user_id;
end $$;

-- Devices whose push service said the subscription is gone (404 / 410): forget them.
create function public.reminders_drop_devices(p_secret text, p_endpoints text[])
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_rows integer;
begin
  if not private.reminder_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
  get diagnostics v_rows = row_count;
  return v_rows;
end $$;

-- The sender calls these with the publishable key; the secret is the guard.
revoke execute on function public.reminders_due(text), public.reminders_drop_devices(text, text[]) from public;
grant execute on function public.reminders_due(text), public.reminders_drop_devices(text, text[]) to anon, authenticated;

-- Forget one device (Settings → Reminders off on this device, or a key change).
create function public.drop_push_subscription(p_endpoint text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint = p_endpoint;
$$;
revoke execute on function public.drop_push_subscription(text) from public, anon;
grant execute on function public.drop_push_subscription(text) to authenticated;
