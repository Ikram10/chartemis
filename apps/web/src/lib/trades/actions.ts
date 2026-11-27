"use server";

/**
 * The trade writes (Phase 4B). Each action takes unknown input from the browser, checks the user,
 * rebuilds the form field by field, works the trade out again through core (`deriveTradeForm`,
 * `tradePayload`, `tradeProblems`) on the user's own accounts, instruments, models and settings, and
 * calls one 0018 function. A refusal comes back in plain words.
 */
import { checkExcursionFills, tradePayload, tradeProblems } from "@chartemis/core";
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

export type SaveExcursionResult = { readonly ok: true; readonly rev: number } | { readonly ok: false; readonly message: string };

const price = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e9 ? v : undefined);

/**
 * Set or clear a trade's MAE and MFE (0020). The input is rebuilt here; the trade and its fills are
 * read again, and Q6 on every fill (Q128, Q129) is checked with core before 0020 checks it too.
 */
export async function saveExcursion(id: unknown, rev: unknown, value: unknown): Promise<SaveExcursionResult> {
  if (!isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  await requireUser(`/trades/${id}`);
  const v = value === null ? null : value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  const mae = v === null ? null : price(v?.mae);
  const mfe = v === null ? null : price(v?.mfe);
  if (v === undefined || mae === undefined || mfe === undefined || (mae === null) !== (mfe === null)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  if (mae !== null && mfe !== null) {
    const [t, legs] = await Promise.all([
      supabase.from("trades").select("direction").eq("id", id).maybeSingle(),
      supabase.from("trade_legs").select("side, price").eq("trade_id", id),
    ]);
    if (t.error || legs.error) return { ok: false, message: "Your trade couldn't be read just now. Try again." };
    if (!t.data) return { ok: false, message: "This trade was removed in another tab or window. Reload the page." };
    const direction = t.data.direction === "short" ? "short" : "long";
    const opening = direction === "long" ? "buy" : "sell";
    const entries = (legs.data ?? []).filter((l) => l.side === opening).map((l) => l.price);
    const exits = (legs.data ?? []).filter((l) => l.side !== opening).map((l) => l.price);
    if (!entries.length || !exits.length) return { ok: false, message: "This trade has no fills to check MAE and MFE against." };
    if (!checkExcursionFills({ direction, entries, exits, mae, mfe }).ok) return { ok: false, message: "MAE and MFE must reach every fill. Check them against the fills." };
  }
  // 0020 takes null for a clear; the generated types don't say a numeric argument may be null.
  const { data, error } = await supabase.rpc("set_trade_excursion", { p_id: id, p_mae: mae as number, p_mfe: mfe as number, p_rev: rev });
  if (error || typeof data !== "number") return { ok: false, message: refused(error ?? {}).message };
  revalidatePath(`/trades/${id}`);
  return { ok: true, rev: data };
}
