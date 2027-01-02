"use client";

import { Bell, BellRing, PartyPopper } from "lucide-react";

import { useEffect, useState, useTransition } from "react";
import { claimReward } from "@/app/(game)/actions";
import { isStandalone, pushSupported, refreshSubscription, subscribeThisDevice } from "@/lib/push-client";
import { track } from "@/lib/analytics";
import { isNativeApp, nativeReminderState, turnOnNativeReminders } from "@/lib/native";

type Prompt = "installed" | "notify" | "notified" | null;

const SNOOZE_KEY = "lifecity:prompt-snooze";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

function snoozed(which: string) {
  try {
    const raw = localStorage.getItem(`${SNOOZE_KEY}:${which}`);
    return raw ? Date.now() - Number(raw) < SNOOZE_MS : false;
  } catch {
    return false;
  }
}
function snooze(which: string) {
  try {
    localStorage.setItem(`${SNOOZE_KEY}:${which}`, String(Date.now()));
  } catch {}
}

/**
 * The popup that offers the daily reminder after the first check-off, wherever this device can get pushes (200 coins once
 * it's subscribed). Nobody is asked to add the website to their home screen: LifeCity's app is the App Store one. Players
 * who add it by themselves still get its reward when they open it from there, and can turn on notifications.
 * The iPhone app from the App Store pays nothing for reminders: Apple doesn't allow rewards for turning notifications on
 * (App Review Guideline 5.1.2(i)). Opening it pays the home-screen reward.
 */
export function RewardPrompts({ claimed, hold = false }: { claimed: string[]; hold?: boolean }) {
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [native, setNative] = useState(false);
  const hasHome = claimed.includes("home_screen");
  const hasNotify = claimed.includes("notifications");

  useEffect(() => {
    // Keeps Android's own "install this website" bar away.
    const onBip = (e: Event) => e.preventDefault();
    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  useEffect(() => {
    if (isNativeApp()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNative(true);
      if (!hasHome) {
        start(async () => {
          const r = await claimReward("home_screen");
          if (r.ok && r.coins > 0) setPrompt("installed");
        });
        return;
      }
      if (hold || snoozed("notify")) return;
      let t: ReturnType<typeof setTimeout> | undefined;
      let gone = false;
      nativeReminderState()
        .then((s) => {
          if (s === "ask" && !gone) t = setTimeout(() => setPrompt((now) => now ?? "notify"), 1500);
        })
        .catch(() => {});
      return () => {
        gone = true;
        clearTimeout(t);
      };
    }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = isStandalone();
    // Devices that turned notifications on before the push key changed move to the new key, without asking again.
    refreshSubscription().catch(() => {});
    if (standalone && !hasHome) {
      // Opened from the home screen: pay the install reward.
      start(async () => {
        const r = await claimReward("home_screen");
        if (r.ok && r.coins > 0) setPrompt("installed");
      });
      return;
    }
    const canNotify = pushSupported() && Notification.permission !== "denied";
    if (!hasNotify && canNotify && !snoozed("notify") && !hold) {
      const t = setTimeout(() => setPrompt("notify"), 1500);
      return () => clearTimeout(t);
    }
  }, [hasHome, hasNotify, hold]);

  useEffect(() => {
    if (prompt === "notify") track("prompt_shown", { which: prompt });
  }, [prompt]);

  function close() {
    track("prompt_dismissed", { which: "notify" });
    snooze("notify");
    setPrompt(null);
  }

  function enableNotifications() {
    setError(null);
    start(async () => {
      try {
        if (isNativeApp()) {
          if (await turnOnNativeReminders()) setPrompt("notified");
          else setError("Notifications are off for LifeCity. You can turn them on in your iPhone's Settings app.");
          return;
        }
        const failed = await subscribeThisDevice();
        if (failed) return setError(failed);
        const r = await claimReward("notifications");
        if (!r.ok) return setError(r.error);
        setPrompt("notified");
      } catch {
        setError("Notifications couldn't be turned on in this browser.");
      }
    });
  }

  if (!prompt) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+var(--nav-pad))] z-50 flex justify-center px-4 md:bottom-6" role="dialog" aria-modal="false" aria-labelledby="reward-h">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl">
        {prompt === "installed" && (
          <div className="text-center">
            <PartyPopper className="mx-auto size-10 text-good" aria-hidden />
            <h2 id="reward-h" className="mt-1 font-bold">{native ? "Welcome to the app!" : "Thanks for adding LifeCity!"}</h2>
            <p className="font-semibold text-coin">+200 coins</p>
            <button type="button" className="btn-primary mt-4 w-full" onClick={() => setPrompt(!native && !hasNotify && "Notification" in window ? "notify" : null)}>Nice!</button>
          </div>
        )}

        {prompt === "notify" && (
          <>
            <div className="flex items-start gap-3">
              <Bell className="size-8 shrink-0 text-accent-text" aria-hidden />
              <div className="min-w-0 flex-1">
                <h2 id="reward-h" className="font-bold">Get a daily reminder</h2>
                {!native && <p className="text-sm font-semibold text-coin">Get 200 coins</p>}
              </div>
              <button type="button" aria-label="Not now" onClick={() => close()} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-raised">×</button>
            </div>
            <p className="mt-2 text-sm text-muted">One gentle nudge a day, only if you haven&apos;t checked off a task yet. Change the time or turn it off any time in Settings.</p>
            {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
            <button type="button" className="btn-primary mt-4 w-full" disabled={pending} onClick={enableNotifications}>
              {pending ? "Turning on…" : "Turn on reminders"}
            </button>
            <button type="button" className="link mt-3 text-sm" onClick={() => close()}>Maybe later</button>
          </>
        )}

        {prompt === "notified" && (
          <div className="text-center">
            <BellRing className="mx-auto size-10 text-good" aria-hidden />
            <h2 id="reward-h" className="mt-1 font-bold">Reminders are on</h2>
            {!native && <p className="font-semibold text-coin">+200 coins</p>}
            <button type="button" className="btn-primary mt-4 w-full" onClick={() => setPrompt(null)}>Great</button>
          </div>
        )}
      </div>
    </div>
  );
}
