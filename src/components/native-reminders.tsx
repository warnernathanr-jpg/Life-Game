"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onNativeReminderTap, REMINDERS_CHANGED, scheduleNativeReminders, type ReminderPlan } from "@/lib/native";

/** iPhone app only: keeps the phone's planned reminders in step with the account, and opens Tasks when one is tapped. */
export function NativeReminders({ on, hour, doneToday, nextBonus, cityName }: ReminderPlan) {
  const router = useRouter();
  // The app can stay open for days: coming back on a new day reloads the page's data and plans again.
  const [day, setDay] = useState(() => new Date().toDateString());
  const [changes, setChanges] = useState(0);

  useEffect(() => {
    void scheduleNativeReminders({ on, hour, doneToday, nextBonus, cityName });
  }, [on, hour, doneToday, nextBonus, cityName, day, changes]);

  useEffect(() => {
    const onVisible = () => {
      const today = new Date().toDateString();
      if (document.visibilityState !== "visible" || today === day) return;
      setDay(today);
      router.refresh();
    };
    const onChanged = () => setChanges((n) => n + 1);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(REMINDERS_CHANGED, onChanged);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(REMINDERS_CHANGED, onChanged);
    };
  }, [day, router]);

  useEffect(() => onNativeReminderTap(() => router.push("/tasks?from=reminder")), [router]);
  return null;
}
