import { createClient as createSupabase } from "@supabase/supabase-js";
import webpush from "web-push";
import type { Database } from "@/lib/database.types";
import { VAPID_PUBLIC_KEY } from "@/lib/push";
import { reminderMessage } from "@/lib/reminders";
import { sendReportAlerts } from "@/lib/report-alerts";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

// Sends the daily reminders. Called at the top of every hour by pg_cron in Supabase (migration
// 20261213000100_reminder_schedule.sql) with the shared secret in `x-reminder-secret`. The database picks who is due
// (reminders_due) and logs them as sent; this only delivers the pushes and forgets devices that are gone.
// Uses the publishable key: the secret is what lets reminders_due() run, so the service-role key is never needed.

export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.REMINDER_SECRET;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!secret || !privateKey) return Response.json({ error: "not_configured" }, { status: 503 });
  if (request.headers.get("x-reminder-secret") !== secret) return new Response(null, { status: 403 });

  // Admin alerts about player reports: retries and the 12-hour reminder. Never holds up the players' reminders.
  const reports = await sendReportAlerts().catch((e: unknown) => {
    console.error("report alerts", e);
    return 0;
  });

  const supabase = createSupabase<Database>(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
  const { data: due, error } = await supabase.rpc("reminders_due", { p_secret: secret });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  webpush.setVapidDetails("https://www.lifecity.app", VAPID_PUBLIC_KEY, privateKey);
  const dead: string[] = [];
  let sent = 0;
  const pickFor = new Map<string, number>();
  await Promise.all(
    (due ?? []).map(async (r) => {
      if (!pickFor.has(r.user_id)) pickFor.set(r.user_id, Math.random());
      const msg = reminderMessage(r.bonus, r.city_name, pickFor.get(r.user_id)!);
      try {
        await webpush.sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
          JSON.stringify({ ...msg, url: "/tasks?from=reminder", tag: "daily-reminder" }),
          { TTL: 4 * 60 * 60, urgency: "normal" },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // Gone (404/410), or made with the old key the server no longer has (403 from some push services).
        if (status === 404 || status === 410 || status === 403) dead.push(r.endpoint);
      }
    }),
  );
  if (dead.length) await supabase.rpc("reminders_drop_devices", { p_secret: secret, p_endpoints: dead });
  return Response.json({ players: pickFor.size, sent, dropped: dead.length, reports });
}
