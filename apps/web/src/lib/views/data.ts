import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { SavedView, ViewScreen } from "./types";

/** Your saved views on one screen, by name; an empty list on a failed read (the header never fails). */
export const loadSavedViews = cache(async (screen: ViewScreen): Promise<SavedView[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("saved_views").select("id, name, query").eq("screen", screen).order("name").limit(50);
  return error || !data ? [] : data;
});
