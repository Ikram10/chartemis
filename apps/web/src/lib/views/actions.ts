"use server";

import { requireUser } from "@/lib/auth/user";
import { GENERIC } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import type { ViewDeleteResult, ViewSaveResult, ViewScreen } from "./types";

const SCREENS = new Set<ViewScreen>(["dashboard", "trades", "reports"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Any line break, Unicode's included (NEL, LS, PS by code), as 0029 refuses them. */
const BREAKS = new RegExp(`[\\r\\n\\v\\f${String.fromCharCode(0x85, 0x2028, 0x2029)}]`);
const UNREADABLE = "That view couldn't be read. Reload the page.";
/** 0029's own refusals (23514, messages we wrote) pass through; anything else is generic. */
function message(error: { code?: string; message?: string }): string {
  const m = (error.message ?? "").trim();
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m)) return m;
  if (error.code === "28000") return "Your session has ended. Sign in again, then try once more.";
  return GENERIC;
}

/** Save a view (0029), or replace the one with that name on this screen. The input is rebuilt here. */
export async function saveView(screen: unknown, name: unknown, query: unknown): Promise<ViewSaveResult> {
  await requireUser("/");
  if (typeof screen !== "string" || !SCREENS.has(screen as ViewScreen) || typeof name !== "string" || typeof query !== "string") return { ok: false, message: UNREADABLE };
  const n = name.trim();
  if (!n || n.length > 60 || BREAKS.test(n)) return { ok: false, message: "Give the view a name of 1 to 60 characters." };
  // Only a query string: what the page reads from its URL anyway, parsed there as any URL is.
  const q = query.replace(/^\?/, "");
  if (q.length > 2000 || BREAKS.test(q)) return { ok: false, message: "These filters are too long to save." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_saved_view", { p_screen: screen, p_name: n, p_query: q });
  if (error || typeof data !== "string") return { ok: false, message: message(error ?? {}) };
  return { ok: true, view: { id: data, name: n, query: q } };
}

export async function deleteView(id: unknown): Promise<ViewDeleteResult> {
  await requireUser("/");
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_saved_view", { p_id: id });
  return error ? { ok: false, message: message(error) } : { ok: true };
}
