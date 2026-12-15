import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { track } from "@/lib/track";

// Events from the browser (src/lib/analytics.ts sends them with navigator.sendBeacon). Always answers 204: the page
// never waits on it, and bad input is simply dropped.
const id = z.string().uuid().nullable().catch(null);
const body = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
  props: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean(), z.null()])).catch({}),
  anonId: id,
  sessionId: id,
  path: z.string().max(200).nullable().catch(null),
});

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 4000) return new Response(null, { status: 204 });
    const parsed = body.safeParse(JSON.parse(text));
    if (parsed.success) {
      const { name, props, anonId, sessionId, path } = parsed.data;
      const supabase = await createClient();
      track(supabase, name, Object.fromEntries(Object.entries(props).slice(0, 12)), { anonId, sessionId, path });
    }
  } catch {
    // ignored
  }
  return new Response(null, { status: 204 });
}
