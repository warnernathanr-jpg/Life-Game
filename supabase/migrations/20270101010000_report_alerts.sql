-- Phone alerts for admins about player reports: one as soon as a report comes in, and one more if it's still open
-- 12 hours later. The app sends them (src/lib/report-alerts.ts) right after a report and from the hourly reminder job,
-- with the same shared secret as the daily reminders. A report is only marked once an alert was really delivered, so a
-- failed send is tried again the next hour.
alter table private.player_reports
  add column alerted_at timestamptz,
  add column reminded_at timestamptz;

-- What needs an alert now, one row per admin device. Nothing is marked here.
create function public.report_alerts_due(p_secret text)
returns table (kind text, report_ids bigint[], open_count integer, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.reminder_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with due as (
    select case when r.alerted_at is null then 'new' else 'reminder' end as kind, array_agg(r.id order by r.id) as ids
    from private.player_reports r
    where r.resolved_at is null
      and (r.alerted_at is null or (r.reminded_at is null and r.created_at <= now() - interval '12 hours'))
    group by 1
  )
  select d.kind, d.ids, (select count(*) from private.player_reports o where o.resolved_at is null)::integer,
    s.endpoint, s.p256dh, s.auth
  from due d
  cross join private.admins a
  join public.push_subscriptions s on s.user_id = a.user_id;
end $$;

create function public.report_alerts_sent(p_secret text, p_kind text, p_ids bigint[])
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.reminder_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_kind = 'new' then
    update private.player_reports r set alerted_at = now() where r.id = any (p_ids) and r.alerted_at is null;
  else
    update private.player_reports r set reminded_at = now() where r.id = any (p_ids) and r.reminded_at is null;
  end if;
end $$;

-- Called with the publishable key; the secret is the guard.
revoke execute on function public.report_alerts_due(text), public.report_alerts_sent(text, text, bigint[]) from public;
grant execute on function public.report_alerts_due(text), public.report_alerts_sent(text, text, bigint[]) to anon, authenticated;
