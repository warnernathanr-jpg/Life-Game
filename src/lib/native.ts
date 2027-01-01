// The iPhone app (mobile/, a Capacitor shell around the live site) adds native reminders, haptics and a screen that stays on
// while focusing. It marks itself in the user agent, so both the server and the browser can tell. Everything here does
// nothing in a normal browser, and the plugins are only downloaded inside the app.
import { planReminders } from "@/lib/native-reminders";
import { isNativeUserAgent } from "@/lib/native-ua";
import { reminderMessage } from "@/lib/reminders";

export function isNativeApp(): boolean {
  return typeof navigator !== "undefined" && isNativeUserAgent(navigator.userAgent);
}

/** Takes the launch picture away once a page is showing (it also goes by itself after a few seconds). */
export async function hideSplash() {
  if (!isNativeApp()) return;
  const { SplashScreen } = await import("@capacitor/splash-screen");
  await SplashScreen.hide().catch(() => {});
}

// Haptics ----------------------------------------------------------------------------------------------------------

export type Haptic = "tap" | "thud" | "success";

/** A small vibration under the finger. Never throws and never waits. */
export function haptic(kind: Haptic) {
  if (!isNativeApp()) return;
  void import("@capacitor/haptics")
    .then(async ({ Haptics, ImpactStyle, NotificationType }) => {
      if (kind === "success") await Haptics.notification({ type: NotificationType.Success });
      else await Haptics.impact({ style: kind === "thud" ? ImpactStyle.Medium : ImpactStyle.Light });
    })
    .catch(() => {});
}

/** Keep the screen on (focus timer). Returns the function that lets it sleep again. */
export function keepScreenOn(): () => void {
  if (!isNativeApp()) return () => {};
  const plugin = import("@capacitor-community/keep-awake");
  const on = plugin.then(({ KeepAwake }) => KeepAwake.keepAwake()).catch(() => {});
  return () => void on.then(() => plugin).then(({ KeepAwake }) => KeepAwake.allowSleep()).catch(() => {});
}

// Daily reminders --------------------------------------------------------------------------------------------------
// Scheduled on the phone itself, so they need no push server. The app plans them again whenever it's open and something
// changes (a task checked off, a new time, reminders switched off).

const OFF_KEY = "lifecity.native-reminders";
const IDS = Array.from({ length: 8 }, (_, i) => 100 + i);
/** Fired on window when reminders were switched on or off on this phone. */
export const REMINDERS_CHANGED = "lifecity:native-reminders";

function switchedOff() {
  try {
    return localStorage.getItem(OFF_KEY) === "off";
  } catch {
    return false;
  }
}
function setSwitchedOff(off: boolean) {
  try {
    if (off) localStorage.setItem(OFF_KEY, "off");
    else localStorage.removeItem(OFF_KEY);
  } catch {}
  window.dispatchEvent(new Event(REMINDERS_CHANGED));
}

export type NativeReminderState = "on" | "off" | "blocked" | "ask";

/** Does this phone get reminders? "ask" = iOS hasn't asked the player yet. */
export async function nativeReminderState(): Promise<NativeReminderState> {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const { display } = await LocalNotifications.checkPermissions();
  if (display === "denied") return "blocked";
  if (display !== "granted") return "ask";
  return switchedOff() ? "off" : "on";
}

/** Ask iOS for permission if needed and turn reminders on here. */
export async function turnOnNativeReminders(): Promise<boolean> {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const { display } = await LocalNotifications.requestPermissions();
  if (display !== "granted") return false;
  setSwitchedOff(false);
  return true;
}

export async function turnOffNativeReminders() {
  setSwitchedOff(true);
  await clearNativeReminders();
}

export async function clearNativeReminders() {
  if (!isNativeApp()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await LocalNotifications.cancel({ notifications: IDS.map((id) => ({ id })) });
}

export type ReminderPlan = { on: boolean; hour: number; doneToday: boolean; nextBonus: number; cityName: string | null };

// One at a time, so an older plan can't land after a newer one.
let queue: Promise<void> = Promise.resolve();

/** Replace the planned reminders with a fresh set. */
export function scheduleNativeReminders(plan: ReminderPlan): Promise<void> {
  queue = queue.then(async () => {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await clearNativeReminders();
    if (!plan.on || (await nativeReminderState()) !== "on") return;
    await LocalNotifications.schedule({
      notifications: planReminders(new Date(), plan.hour, plan.doneToday).map((at, i) => ({
        id: IDS[i],
        ...reminderMessage(plan.nextBonus, plan.cityName, Math.random()),
        schedule: { at },
      })),
    });
  }).catch(() => {});
  return queue;
}

/** Calls back when the player opens the app by tapping a reminder. Returns the function that stops listening. */
export function onNativeReminderTap(callback: () => void): () => void {
  const handle = import("@capacitor/local-notifications").then(({ LocalNotifications }) =>
    LocalNotifications.addListener("localNotificationActionPerformed", callback),
  );
  handle.catch(() => {});
  return () => void handle.then((h) => h.remove()).catch(() => {});
}
