import "server-only";
import { after } from "next/server";
import type { createClient } from "@/lib/supabase/server";

// First-party event tracking (public.events, see migration 20261212000000_events.sql). Events are logged after the
// response is sent, and a failure is ignored: tracking must never slow down or break the game.

export type EventProps = Record<string, string | number | boolean | null>;
type Client = Awaited<ReturnType<typeof createClient>>;

/** Log an event as the signed-in player (or the visitor, for the few events allowed before sign-up). */
export function track(supabase: Client, name: string, props: EventProps = {}, ids: { anonId?: string | null; sessionId?: string | null; path?: string | null } = {}) {
  after(async () => {
    try {
      await supabase.rpc("track_event", {
        p_name: name,
        p_props: props,
        p_anon_id: ids.anonId ?? null,
        p_session_id: ids.sessionId ?? null,
        p_path: ids.path ?? null,
      });
    } catch {
      // ignored
    }
  });
}
