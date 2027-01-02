// The iPhone app's home screen widgets (mobile/ios/App/Widgets). The website hands them a widget key and a picture of the city
// through the app's LifeCityWidgets plugin; the widgets then fetch what they show from /api/widget themselves. Everything
// here does nothing outside the app, or in an app version without widgets.
import { createWidgetToken } from "@/app/(game)/widget-actions";
import { isNativeApp } from "@/lib/native";

type WidgetsPlugin = {
  /** Whose key the widgets have, if any. */
  status(): Promise<{ userId?: string }>;
  connect(options: { userId: string; token: string }): Promise<void>;
  /** Forgets everything and returns the key that was in use. */
  disconnect(): Promise<{ token?: string }>;
  reload(): Promise<void>;
  setCityPicture(options: { jpeg: string }): Promise<void>;
};

let plugin: Promise<{ api: WidgetsPlugin | null }> | null = null;
function widgets() {
  // Wrapped in an object: a Capacitor plugin answers to any method name, `then` included, so a promise can't hold it directly.
  plugin ??= isNativeApp()
    ? import("@capacitor/core").then(({ Capacitor, registerPlugin }) => ({
        api: Capacitor.isPluginAvailable("LifeCityWidgets") ? registerPlugin<WidgetsPlugin>("LifeCityWidgets") : null,
      }))
    : Promise.resolve({ api: null });
  return plugin;
}

// One at a time, so signing out can't cross with connecting.
let queue: Promise<void> = Promise.resolve();
const inTurn = (job: (api: WidgetsPlugin) => Promise<void>) =>
  (queue = queue.then(async () => {
    const { api } = await widgets();
    if (api) await job(api);
  }).catch(() => {}));

async function forget(api: WidgetsPlugin) {
  const { token } = await api.disconnect();
  if (token) await fetch("/api/widget", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
}

/** Give the widgets this player's key if they don't have it yet, and have them show the latest. */
export const syncWidgets = (userId: string) =>
  inTurn(async (api) => {
    const current = (await api.status()).userId;
    if (current === userId) return api.reload();
    if (current) await forget(api);
    const token = await createWidgetToken();
    if (token) await api.connect({ userId, token });
  });

/** Signed out: empty the widgets and drop their key. */
export const disconnectWidgets = () =>
  inTurn(async (api) => {
    if ((await api.status()).userId) await forget(api);
  });

/** The picture on the city widget (base64 JPEG, no data: prefix). */
export const setWidgetCityPicture = (jpeg: string) => inTurn((api) => api.setCityPicture({ jpeg }));
