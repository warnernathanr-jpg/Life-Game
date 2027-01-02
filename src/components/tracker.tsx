"use client";

// Logs a session start (after 30 minutes away) and every page view. Signed-out pages log their own names
// (landing_view, signup_view, login_view), the only page events the database accepts before sign-up.
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { session, track } from "@/lib/analytics";
import { disconnectWidgets } from "@/lib/native-widgets";
import { clearNativeReminders, hideSplash, isNativeApp } from "@/lib/native";

const SIGNED_OUT: Record<string, string> = { "/": "landing_view", "/signup": "signup_view", "/login": "login_view" };

export function Tracker() {
  const pathname = usePathname();
  useEffect(() => void hideSplash(), []);
  useEffect(() => {
    // Signed out in the iPhone app: don't keep reminding, and empty the widgets.
    if (!(pathname in SIGNED_OUT)) return;
    void clearNativeReminders().catch(() => {});
    void disconnectWidgets();
  }, [pathname]);
  useEffect(() => {
    const s = session();
    if (s.isNew) {
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      const params = new URLSearchParams(location.search);
      track("session_start", {
        referrer: document.referrer ? new URL(document.referrer).hostname.slice(0, 100) : null,
        standalone,
        native: isNativeApp(),
        mobile: window.matchMedia("(max-width: 767px)").matches,
        utm_source: params.get("utm_source")?.slice(0, 60) ?? null,
        invite: params.has("invite"),
      });
    }
    track(SIGNED_OUT[pathname] ?? "page_view");
  }, [pathname]);
  return null;
}
