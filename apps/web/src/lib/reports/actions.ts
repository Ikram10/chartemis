"use server";

/**
 * Marking a recap as opened (5D-ii, 0026). Called from the recap page once it has drawn in the
 * browser, never during a render, so a link prefetch can't mark a recap you haven't seen. The input
 * is rebuilt from the id; 0026 checks the kind, the start day and that the recap is due.
 */
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { parseRecapId } from "./recaps";

export async function markRecapViewed(id: unknown): Promise<{ readonly ok: boolean }> {
  await requireUser("/reports/recaps");
  const parsed = typeof id === "string" ? parseRecapId(id) : null;
  if (!parsed) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_recap_viewed", { p_kind: parsed.kind, p_period_start: parsed.from });
  if (error) return { ok: false };
  revalidatePath("/reports/recaps");
  return { ok: true };
}
