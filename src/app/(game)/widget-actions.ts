"use server";

import { requireUser } from "@/lib/auth";

/** A new key for this phone's home screen widgets (see supabase/migrations/20270102000000_widgets.sql). */
export async function createWidgetToken(): Promise<string | null> {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("create_widget_token");
  return data ?? null;
}
