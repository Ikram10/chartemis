"use server";

/**
 * The trade writes (Phase 4B). Each action takes unknown input from the browser, checks the user,
 * rebuilds the form field by field, works the trade out again through core (`deriveTradeForm`,
 * `tradePayload`, `tradeProblems`) on the user's own accounts, instruments, models and settings, and
 * calls one 0018 function. A refusal comes back in plain words.
 */
import { tradePayload, tradeProblems } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { deriveTradeForm, entryFormOf } from "@/components/entry/entry-context";
import type { SaveTradeResult } from "@/components/entry/add-trade";
import { requireUser } from "@/lib/auth/user";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { loadEntryContext } from "./data";
import { isUuid, parseTradeForm } from "./input";

/** Save a new typed trade. `id` is made once per form in the browser, so a retry saves it once. */
export async function saveTrade(form: unknown, id: unknown): Promise<SaveTradeResult> {
  await requireUser("/add-trade");
  const parsed = parseTradeForm(form);
  if (!parsed || !isUuid(id) || !parsed.accountId || !parsed.pair) return { ok: false, message: UNREADABLE };
  const ctx = await loadEntryContext("/add-trade");
  if (!ctx.hasSettings) return { ok: false, message: "Set your time zone and sessions first (Settings → Sessions & windows), so your times are read right." };
  // The form may name only what the user has: their active accounts, instruments and models.
  if (!ctx.accounts.some((a) => a.id === parsed.accountId) || !ctx.instruments.some((i) => i.id === parsed.pair) || (parsed.model !== null && !ctx.models.some((m) => m.id === parsed.model))) {
    return { ok: false, message: "That account, pair or model is no longer available. Reload the page." };
  }
  const derived = deriveTradeForm(parsed, ctx);
  if (derived.missing.length) return { ok: false, message: `Still needed: ${derived.missing.join(" · ")}.` };
  const payload = tradePayload({
    id,
    accountId: parsed.accountId,
    instrumentId: parsed.pair,
    modelId: parsed.model,
    discretionary: parsed.discretionary ?? false,
    tradeType: "live",
    form: entryFormOf(parsed, ctx),
    derived,
    timeZone: ctx.settings.timeZone,
  });
  const problem = tradeProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_trade", { p_trade: payload as unknown as Json, p_rev: 0 });
  if (error || typeof data !== "number") return { ok: false, message: refused(error ?? {}).message };
  revalidatePath("/trades");
  revalidatePath("/");
  return { ok: true, href: "/trades" };
}
