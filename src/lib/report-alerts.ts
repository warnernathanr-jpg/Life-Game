import "server-only";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import type { Database } from "@/lib/database.types";
import { VAPID_PUBLIC_KEY } from "@/lib/push";
import { reportAlertMessage, type ReportAlertKind } from "@/lib/reminders";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Push an alert to the admins' devices about new player reports, and once more about ones still open after 12 hours.
 * Called right after a report and by the hourly reminder job, which retries anything that wasn't delivered.
 */
export async function sendReportAlerts(): Promise<number> {
  const secret = process.env.REMINDER_SECRET;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!secret || !privateKey) return 0;
  const supabase = createClient<Database>(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("report_alerts_due", { p_secret: secret });
  if (error) throw new Error(error.message);

  const vapidDetails = { subject: "https://www.lifecity.app", publicKey: VAPID_PUBLIC_KEY, privateKey };
  const delivered = new Map<ReportAlertKind, number[]>();
  const dead = new Set<string>();
  let sent = 0;
  await Promise.all(
    (data ?? []).map(async (d) => {
      const payload = { ...reportAlertMessage(d.kind, d.report_ids.length, d.open_count), url: "/admin", tag: `report-${d.kind}-${d.report_ids.at(-1)}` };
      try {
        await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(payload), {
          TTL: 24 * 60 * 60,
          urgency: "high",
          vapidDetails,
        });
        delivered.set(d.kind, d.report_ids);
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410 || status === 403) dead.add(d.endpoint);
      }
    }),
  );
  for (const [kind, ids] of delivered) await supabase.rpc("report_alerts_sent", { p_secret: secret, p_kind: kind, p_ids: ids });
  if (dead.size) await supabase.rpc("reminders_drop_devices", { p_secret: secret, p_endpoints: [...dead] });
  return sent;
}
