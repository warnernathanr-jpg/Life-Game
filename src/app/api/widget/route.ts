import { createClient as createSupabase } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { widgetView } from "@/lib/widget";

// For the iPhone app's home screen widgets, which have no sign-in cookie: `Authorization: Bearer <widget key>` from
// create_widget_token(). GET = what to show, POST {taskId, slot?} = check off a task and get the new state, DELETE = forget the
// key. 401 means the key is no longer good, so the widget asks the player to open the app.

const body = z.object({ taskId: z.string().uuid(), slot: z.enum(["morning", "afternoon", "night"]).nullish() });
const noStore = { "Cache-Control": "no-store" };

const tokenOf = (request: Request) => /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
const client = () => createSupabase<Database>(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
const fail = (error: string, status: number) => Response.json({ error }, { status, headers: noStore });

async function state(supabase: ReturnType<typeof client>, token: string) {
  const { data, error } = await supabase.rpc("widget_state", { p_token: token });
  if (error?.message === "bad_token") return fail("bad_token", 401);
  if (error || !data) return fail("unavailable", 503);
  return Response.json(widgetView(data), { headers: noStore });
}

export async function GET(request: Request) {
  const token = tokenOf(request);
  return token ? state(client(), token) : fail("bad_token", 401);
}

export async function POST(request: Request) {
  const token = tokenOf(request);
  if (!token) return fail("bad_token", 401);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", 400);
  const { taskId, slot } = parsed.data;
  const supabase = client();
  const { error } = await supabase.rpc("widget_complete", { p_token: token, p_task_id: taskId, ...(slot ? { p_slot: slot } : {}) });
  // Already done, deleted or no longer on today (the widget was showing something old): the fresh state puts it right.
  if (error && !["already_done", "task_not_found", "task_archived", "not_scheduled_today", "pick_a_time"].includes(error.message)) {
    return error.message === "bad_token" ? fail("bad_token", 401) : fail("unavailable", 503);
  }
  return state(supabase, token);
}

export async function DELETE(request: Request) {
  const token = tokenOf(request);
  if (token) await client().rpc("drop_widget_token", { p_token: token });
  return new Response(null, { status: 204 });
}
