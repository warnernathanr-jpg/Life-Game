"use client";

import { Bell } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { claimReward, setReminders } from "../actions";
import { isIOS, isStandalone, pushSupported, subscribeThisDevice, unsubscribeThisDevice } from "@/lib/push-client";
import { isNativeApp, nativeReminderState, turnOffNativeReminders, turnOnNativeReminders } from "@/lib/native";
import { REMINDER_HOURS } from "@/lib/reminders";

type Device = "loading" | "on" | "off" | "blocked" | "ios-browser" | "app-blocked" | "unsupported";

/** Daily reminder: on/off and the time (saved on the account), plus whether this device gets them. */
export function ReminderSettings({ on, hour }: { on: boolean; hour: number }) {
  const [enabled, setEnabled] = useState(on);
  const [time, setTime] = useState(hour);
  const [device, setDevice] = useState<Device>("loading");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (isNativeApp()) {
        const s = await nativeReminderState();
        return setDevice(s === "on" ? "on" : s === "blocked" ? "app-blocked" : "off");
      }
      if (!("Notification" in window) || !("serviceWorker" in navigator)) return setDevice("unsupported");
      if (!pushSupported()) return setDevice(isIOS() && !isStandalone() ? "ios-browser" : "unsupported");
      if (Notification.permission === "denied") return setDevice("blocked");
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      setDevice(Notification.permission === "granted" && sub ? "on" : "off");
    })().catch(() => setDevice("unsupported"));
  }, []);

  function save(nextOn: boolean, nextHour: number) {
    setEnabled(nextOn);
    setTime(nextHour);
    setMsg(null);
    start(async () => {
      const r = await setReminders(nextOn, nextHour);
      setMsg(r.ok ? { text: "Saved.", ok: true } : { text: r.error, ok: false });
    });
  }

  function turnOnHere() {
    setMsg(null);
    start(async () => {
      try {
        if (isNativeApp()) {
          const on = await turnOnNativeReminders();
          setDevice(on ? "on" : "app-blocked");
          return setMsg(on ? { text: "Reminders are on for this iPhone.", ok: true } : null);
        }
        const failed = await subscribeThisDevice();
        if (failed) {
          setDevice(Notification.permission === "denied" ? "blocked" : "off");
          return setMsg({ text: failed, ok: false });
        }
        setDevice("on");
        const r = await claimReward("notifications");
        setMsg({ text: r.ok && r.coins > 0 ? `Reminders are on for this device. +${r.coins} coins!` : "Reminders are on for this device.", ok: true });
      } catch {
        setMsg({ text: "Notifications couldn't be turned on in this browser.", ok: false });
      }
    });
  }

  function turnOffHere() {
    setMsg(null);
    start(async () => {
      await (isNativeApp() ? turnOffNativeReminders() : unsubscribeThisDevice()).catch(() => {});
      setDevice("off");
      setMsg({ text: "This device won't get reminders.", ok: true });
    });
  }

  return (
    <section className="card" aria-labelledby="rem-h">
      <h2 id="rem-h" className="flex items-center gap-2 font-semibold">
        <Bell className="size-4" aria-hidden /> Reminders
      </h2>
      <label className="mt-2 flex cursor-pointer items-center justify-between gap-3">
        <span className="text-sm">
          Daily reminder
          <span className="block text-xs text-muted">One nudge a day, only if you haven&apos;t checked off a task yet.</span>
        </span>
        <input type="checkbox" className="size-5 accent-[var(--t-accent)]" checked={enabled} disabled={pending} onChange={(e) => save(e.target.checked, time)} />
      </label>
      {enabled && (
        <fieldset className="mt-3">
          <legend className="text-sm font-medium">Time</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {REMINDER_HOURS.map((h) => (
              <button
                key={h.hour}
                type="button"
                aria-pressed={time === h.hour}
                disabled={pending}
                onClick={() => save(true, h.hour)}
                className={`min-h-9 rounded-full border px-3 text-sm ${time === h.hour ? "border-accent bg-accent-soft font-semibold text-accent-text" : "border-line text-muted hover:bg-raised"}`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-3 text-sm">
        {device === "on" && (
          <p className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-good">This device gets reminders.</span>
            <button type="button" className="link text-sm" disabled={pending} onClick={turnOffHere}>Stop on this device</button>
          </p>
        )}
        {device === "off" && (
          <button type="button" className="btn-secondary" disabled={pending} onClick={turnOnHere}>Turn on for this device</button>
        )}
        {device === "blocked" && <p className="text-muted">Notifications are blocked for LifeCity in this browser&apos;s settings.</p>}
        {device === "app-blocked" && <p className="text-muted">Notifications are off for LifeCity. Turn them on in your iPhone&apos;s Settings app, under LifeCity.</p>}
        {device === "ios-browser" && <p className="text-muted">On iPhone, reminders work from the home-screen app: Share → Add to Home Screen, then open LifeCity from there.</p>}
        {device === "unsupported" && <p className="text-muted">This browser can&apos;t show notifications.</p>}
      </div>
      {msg && <p role="status" className={`mt-2 text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
    </section>
  );
}
