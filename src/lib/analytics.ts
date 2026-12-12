// Browser side of the event tracking: a visitor id kept in this browser (joins visits before sign-up with the account),
// a session id that renews after 30 minutes without activity, and track(), which sends an event without waiting.

const ANON_KEY = "lifecity.aid";
const SESSION_KEY = "lifecity.sid";
const IDLE_MS = 30 * 60 * 1000;

function uuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

/** This browser's visitor id (made on first use). */
export function anonId(): string {
  let id = read(ANON_KEY);
  if (!id) {
    id = uuid();
    write(ANON_KEY, id);
  }
  return id;
}

/** The current session id, and whether this call started a new session. Each call counts as activity. */
export function session(): { id: string; isNew: boolean } {
  const now = Date.now();
  const [id, at] = (read(SESSION_KEY) ?? "").split("|");
  if (id && now - Number(at) < IDLE_MS) {
    write(SESSION_KEY, `${id}|${now}`);
    return { id, isNew: false };
  }
  const fresh = uuid();
  write(SESSION_KEY, `${fresh}|${now}`);
  return { id: fresh, isNew: true };
}

export type TrackProps = Record<string, string | number | boolean | null>;

/** Send an event; never throws and never blocks. */
export function track(name: string, props: TrackProps = {}) {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify({ name, props, anonId: anonId(), sessionId: session().id, path: location.pathname });
    const blob = new Blob([payload], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/t", blob)) {
      void fetch("/api/t", { method: "POST", body: payload, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
    }
  } catch {}
}

/** Once per session for a given key (e.g. a Getting started step shown). */
export function trackOnce(key: string, name: string, props: TrackProps = {}) {
  try {
    const k = `lifecity.once:${session().id}:${key}`;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, "1");
  } catch {}
  track(name, props);
}
