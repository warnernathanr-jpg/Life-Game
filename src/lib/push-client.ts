"use client";

// Browser side of web push: subscribe this device with the current key, and move devices that subscribed with an old
// key over to the new one (the old key's private half was lost, so pushes to those subscriptions can't be sent).
import { dropPushSubscription, savePushSubscription } from "@/app/(game)/actions";
import { vapidKeyBytes } from "@/lib/push";

export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function isIOS() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}
/** Can this browser get pushes right now? (iPhone only from the home-screen app.) */
export function pushSupported() {
  return "Notification" in window && "PushManager" in window && "serviceWorker" in navigator && (isStandalone() || !isIOS());
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

/** Ask for permission if needed, subscribe and save. Returns an error message, or null when it worked. */
export async function subscribeThisDevice(): Promise<string | null> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "Notifications are blocked. You can turn them on later in your phone's settings for LifeCity.";
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const key = vapidKeyBytes();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    const old = sub.endpoint;
    await sub.unsubscribe();
    sub = null;
    await dropPushSubscription(old);
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const saved = await savePushSubscription(sub.toJSON(), navigator.userAgent);
  return saved.ok ? null : saved.error;
}

/** If notifications are already allowed here, make sure the subscription uses the current key (no prompt). */
export async function refreshSubscription(): Promise<void> {
  if (!pushSupported() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub || sameKey(sub.options.applicationServerKey, vapidKeyBytes())) return;
  await subscribeThisDevice();
}

/** Stop pushes to this device. */
export async function unsubscribeThisDevice(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await dropPushSubscription(endpoint);
}
