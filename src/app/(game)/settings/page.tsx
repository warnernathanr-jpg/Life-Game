import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import Link from "next/link";
import { SettingsForms } from "./settings-forms";
import { BlockedPlayers } from "./blocked-players";
import { DeleteAccount } from "./delete-account";
import { ReminderSettings } from "./reminder-settings";
import { DEFAULT_REMINDER_HOUR } from "@/lib/reminders";

export const metadata: Metadata = { title: "Settings · LifeCity" };

async function SettingsContent() {
  const { email, supabase } = await requireUser();
  const [{ data: profile }, { data: isAdmin }, { data: reminders }, { data: blocked }] = await Promise.all([
    supabase.from("profiles").select("display_name").maybeSingle(),
    supabase.rpc("am_admin"),
    // Separate read: until the reminders migration is applied these columns don't exist, and the card stays hidden.
    supabase.from("profiles").select("reminders_on, reminder_hour").maybeSingle(),
    supabase.rpc("my_blocked_players"),
  ]);
  return (
    <>
      {isAdmin && (
        <Link href="/admin" className="card flex items-center justify-between gap-2 border-accent/60 hover:border-accent">
          <span>
            <span className="block font-semibold">Admin</span>
            <span className="block text-sm text-muted">Sign-ups and players (only you can see this)</span>
          </span>
          <span aria-hidden className="text-muted">→</span>
        </Link>
      )}
      {reminders && <ReminderSettings on={reminders.reminders_on ?? true} hour={reminders.reminder_hour ?? DEFAULT_REMINDER_HOUR} />}
      <SettingsForms email={email} name={profile?.display_name ?? ""} />
      {blocked && blocked.length > 0 && <BlockedPlayers players={blocked} />}
      <DeleteAccount />
    </>
  );
}

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
