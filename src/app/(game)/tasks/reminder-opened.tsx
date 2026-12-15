"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";

/** Logs that the player opened the app from the daily reminder (the notification links to /tasks?from=reminder). */
export function ReminderOpened() {
  useEffect(() => {
    track("reminder_open");
    // Drop the marker so a refresh doesn't count again.
    const url = new URL(window.location.href);
    url.searchParams.delete("from");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  return null;
}
