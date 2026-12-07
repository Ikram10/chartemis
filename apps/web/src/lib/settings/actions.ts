"use server";

/**
 * The trading settings writes (3R-ii-a-3). Each action takes unknown input from the browser, checks
 * the user, rebuilds the input field by field, runs core's checks, calls one 0016 function, and
 * maps a refusal to plain words. A settings save refreshes the signed-in layout, so the top bar's
 * session moon follows a Sessions change; the store keeps its own state (`useState`), so the refresh
 * never resets an edit in progress.
 */
import { instrumentIssues, settingsIssues, settingsPayload, type TradingSettings } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import type { SaveResult } from "@/components/trading-settings/store";
import { requireUser } from "@/lib/auth/user";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE, type Refusal } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { parseInstrumentRows, parseRev, parseSettings } from "./input";
import { instrumentFromRow } from "./mapping";

const unreadable = (): Refusal => ({ ok: false, conflict: true, message: UNREADABLE });
/** The page saves only while core's checks pass, so a problem here means the page is out of date: stop and reload, as a database refusal does. */
const problem = (message: string): Refusal => ({ ok: false, conflict: true, message: `${message} Reload to see what's saved.` });
/** Instruments are never deleted, so the whole list, archived ones included, has a ceiling. */
const MAX_INSTRUMENT_ROWS = 500;

export async function saveTradingSettings(settings: unknown, rev: unknown): Promise<SaveResult> {
  await requireUser("/settings/risk");
  const parsed: TradingSettings | null = parseSettings(settings);
  const r = parseRev(rev);
  if (!parsed || r === null) return unreadable();
  const issue = settingsIssues(parsed)[0];
  if (issue) return problem(issue.message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_trading_settings", { p_settings: settingsPayload(parsed) as unknown as Json, p_rev: r });
  if (error || typeof data !== "number") return refused(error ?? {});
  revalidatePath("/", "layout");
  return { ok: true, rev: data };
}

export async function saveInstruments(rows: unknown, rev: unknown): Promise<SaveResult> {
  await requireUser("/settings/instruments");
  const parsed = parseInstrumentRows(rows);
  const r = parseRev(rev);
  if (!parsed || r === null) return unreadable();
  if (parsed.length > MAX_INSTRUMENT_ROWS) return problem(`At most ${MAX_INSTRUMENT_ROWS} instruments, archived ones included.`);
  const issue = instrumentIssues(parsed.filter((i) => !i.archived))[0];
  if (issue) return problem(issue.message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_instruments", { p_rows: parsed as unknown as Json, p_rev: r });
  return error || typeof data !== "number" ? refused(error ?? {}) : { ok: true, rev: data };
}

export type AddInstrumentResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/**
 * One new instrument, added to your saved list from the backtest workbench (V1.2 P1). The list is
 * read again here, so archived instruments and the list's rev are always the saved ones; the new row
 * is checked with the whole list (core `instrumentIssues`), as Settings → Instruments checks it.
 */
export async function addInstrument(row: unknown): Promise<AddInstrumentResult> {
  await requireUser("/backtest");
  const parsed = parseInstrumentRows([row]);
  const added = parsed?.[0];
  if (!added || added.archived) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const [list, settings] = await Promise.all([
    supabase.from("instruments").select("*").order("sort").order("id").limit(MAX_INSTRUMENT_ROWS + 1),
    supabase.from("trading_settings").select("instruments_rev").maybeSingle(),
  ]);
  if (list.error || !list.data || settings.error) return { ok: false, message: "Your instruments couldn't be read just now. Try again." };
  const saved = list.data.map(instrumentFromRow);
  if (saved.length >= MAX_INSTRUMENT_ROWS) return { ok: false, message: `At most ${MAX_INSTRUMENT_ROWS} instruments, archived ones included.` };
  // A retry of an add that went through is fine; any other clash of ids is not an add.
  const same = saved.find((i) => i.id === added.id);
  if (same) return same.symbol === added.symbol ? { ok: true } : { ok: false, message: UNREADABLE };
  const rows = [...saved, added];
  const issue = instrumentIssues(rows.filter((i) => !i.archived))[0];
  if (issue) return { ok: false, message: issue.message };
  const { data, error } = await supabase.rpc("save_instruments", { p_rows: rows as unknown as Json, p_rev: settings.data?.instruments_rev ?? 0 });
  if (error || typeof data !== "number") {
    const r = refused(error ?? {});
    return { ok: false, message: r.conflict ? "Your instrument list changed just now. Press Add again." : r.message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
