-- Run the reminder sender at the top of every hour: pg_cron calls the app's /api/reminders with the shared secret
-- from Vault. Before applying, store the secret once (not in git):
--   select vault.create_secret('<random 48+ chars>', 'reminder_secret');
-- and put the same value in Vercel as REMINDER_SECRET.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'lifecity-daily-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://www.lifecity.app/api/reminders',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-reminder-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);
