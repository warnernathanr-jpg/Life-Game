"use client";

import { Bell, BellRing, PartyPopper, Share, Smartphone } from "lucide-react";

import { useEffect, useState, useTransition } from "react";
import { claimReward } from "@/app/(game)/actions";
import { isStandalone, pushSupported, refreshSubscription, subscribeThisDevice } from "@/lib/push-client";
import { track } from "@/lib/analytics";
import { isNativeApp, nativeReminderState, turnOnNativeReminders } from "@/lib/native";

type Platform = "ios" | "android" | "desktop";
type Prompt = "install" | "installed" | "notify" | "notified" | null;
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const SNOOZE_KEY = "lifecity:prompt-snooze";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

function platform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}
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
 * Popups for the two one-time rewards: turn on notifications for the daily reminder (200 coins, once the device is
 * subscribed) and add the app to the home screen (200, paid when the app is opened from the home screen).
 * Where pushes work without installing (Android, computers) the notifications popup comes first, after the first
 * check-off; on iPhone it waits for the home-screen app.
 * The iPhone app from the App Store only asks for reminders, and pays nothing for it: Apple doesn't allow rewards for
 * turning notifications on (App Review Guideline 5.1.2(i)). Opening it pays the home-screen reward.
 */
export function RewardPrompts({ claimed, hold = false }: { claimed: string[]; hold?: boolean }) {
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [plat, setPlat] = useState<Platform>("desktop");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [native, setNative] = useState(false);
  const hasHome = claimed.includes("home_screen");
  const hasNotify = claimed.includes("notifications");

  useEffect(() => {
    const onBip = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  useEffect(() => {
    const p = platform();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlat(p);
    if (isNativeApp()) {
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
    if (!standalone && !hasHome && !snoozed("install") && !hold) {
      const t = setTimeout(() => setPrompt("install"), 1500);
      return () => clearTimeout(t);
    }
  }, [hasHome, hasNotify, hold]);

  useEffect(() => {
    if (prompt === "install" || prompt === "notify") track("prompt_shown", { which: prompt });
  }, [prompt]);

  function close(which: "install" | "notify") {
    track("prompt_dismissed", { which });
    snooze(which);
    setPrompt(null);
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);
    if (choice.outcome === "accepted") setPrompt(null);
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
        setError("Notifications couldn't be turned on in this browser. Try again from the home-screen app.");
      }
    });
  }

  if (!prompt) return null;

  return (
    <div className="fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4" role="dialog" aria-modal="false" aria-labelledby="reward-h">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl">
        {prompt === "install" && (
          <>
            <div className="flex items-start gap-3">
              <Smartphone className="size-8 shrink-0 text-accent-text" aria-hidden />
              <div className="min-w-0 flex-1">
                <h2 id="reward-h" className="font-bold">Add LifeCity to your home screen</h2>
                <p className="text-sm text-coin font-semibold">Get 200 coins</p>
              </div>
              <button type="button" aria-label="Not now" onClick={() => close("install")} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-raised">×</button>
            </div>
            {installEvent ? (
              <button type="button" className="btn-primary mt-4 w-full" onClick={install}>Install LifeCity</button>
            ) : plat === "ios" ? (
              <ol className="mt-3 space-y-2 text-sm">
                <li className="flex gap-2"><span className="font-bold text-accent-text">1.</span><span>Tap the <strong>Share</strong> button <span aria-hidden>(the square with an arrow <Share className="inline size-3.5" />)</span> in Safari&apos;s toolbar.</span></li>
                <li className="flex gap-2"><span className="font-bold text-accent-text">2.</span><span>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</span></li>
                <li className="flex gap-2"><span className="font-bold text-accent-text">3.</span><span>Open <strong>LifeCity</strong> from your home screen to collect your coins.</span></li>
              </ol>
            ) : plat === "android" ? (
              <ol className="mt-3 space-y-2 text-sm">
                <li className="flex gap-2"><span className="font-bold text-accent-text">1.</span><span>Tap the <strong>⋮ menu</strong> at the top right of Chrome.</span></li>
                <li className="flex gap-2"><span className="font-bold text-accent-text">2.</span><span>Tap <strong>Add to Home screen</strong> (or <strong>Install app</strong>).</span></li>
                <li className="flex gap-2"><span className="font-bold text-accent-text">3.</span><span>Open <strong>LifeCity</strong> from your home screen to collect your coins.</span></li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-sm">
                <li className="flex gap-2"><span className="font-bold text-accent-text">1.</span><span>On your phone, open this site in Safari (iPhone) or Chrome (Android).</span></li>
                <li className="flex gap-2"><span className="font-bold text-accent-text">2.</span><span>Add it to your home screen from the Share or ⋮ menu.</span></li>
                <li className="flex gap-2"><span className="font-bold text-accent-text">3.</span><span>Open it from the home screen to collect your coins.</span></li>
              </ol>
            )}
            <button type="button" className="link mt-3 text-sm" onClick={() => close("install")}>Maybe later</button>
          </>
        )}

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
              <button type="button" aria-label="Not now" onClick={() => close("notify")} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-raised">×</button>
            </div>
            <p className="mt-2 text-sm text-muted">One gentle nudge a day, only if you haven&apos;t checked off a task yet. Change the time or turn it off any time in Settings.</p>
            {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
            <button type="button" className="btn-primary mt-4 w-full" disabled={pending} onClick={enableNotifications}>
              {pending ? "Turning on…" : "Turn on reminders"}
            </button>
            <button type="button" className="link mt-3 text-sm" onClick={() => close("notify")}>Maybe later</button>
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
