// Web push: the public half of the VAPID key pair (safe to ship to browsers). The private half lives only in the
// server's VAPID_PRIVATE_KEY environment variable (Vercel, sensitive), used by /api/reminders to send.
export const VAPID_PUBLIC_KEY = "BOf594PO2CU0dx0XNc0ZoIGjVeQGsR-6aNtSFsc8uYtCKbG_9PgXukds2SFj6PjQliRg3S5AdH0SxW6FkaBjxAk";

/** VAPID public key as the bytes PushManager.subscribe() wants. */
export function vapidKeyBytes(): Uint8Array<ArrayBuffer> {
  const b64 = VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
