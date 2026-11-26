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
