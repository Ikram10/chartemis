"use server";

/**
 * Saving the day journal and the Progress rules (4D-i). Each action checks the user, rebuilds its
 * input field by field, and calls the 0022 function, which checks the day, the rev and the values
 * again; a refusal comes back in plain words.
 */
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import type { RuleId } from "@/lib/progress/view";

export type JournalResult = { readonly ok: true; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isRev = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 1e9;
const scale = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10 ? v : undefined);
/** The line for tomorrow (0033): one line of at most 280 characters; blank is none. */
const line = (v: unknown): string | null | undefined => {
  if (v === null) return null;
  if (typeof v !== "string" || /[\r\n\u2028\u2029\u0085]/.test(v)) return undefined;
  const t = v.trim();
  return !t ? null : [...t].length <= 280 ? t : undefined;
};
const text = (v: unknown): string | null | undefined => (v === null ? null : typeof v === "string" && v.length <= 20_000 ? v : undefined);

const fail = (error: { code?: string; message?: string } | null): JournalResult => {
  const r = refused(error ?? {});
  return { ok: false, message: r.message, conflict: error?.code === "40001" };
};

const refresh = () => {
  for (const path of ["/today", "/today/close", "/progress", "/progress/edit", "/"]) revalidatePath(path);
};

/** A queued Notebook retry may arrive after a different user signs in. */
export async function saveNotebookDay(owner: string, day: unknown, rev: unknown, input: unknown): Promise<JournalResult> {
  const user = await requireUser("/notebook");
  if (owner !== user.id) return { ok: false, message: "Your signed-in account changed. Reload the page." };
  return saveDailyEntry(day, rev, input);
}

/** Save a day's plan, mood, sleep, confidence, note and (optionally) its line for tomorrow. The plan's first-saved time is kept by 0022 (Q72). */
export async function saveDailyEntry(day: unknown, rev: unknown, input: unknown): Promise<JournalResult> {
  await requireUser("/today");
  const o = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
  if (typeof day !== "string" || !DAY.test(day) || !isRev(rev) || !o) return { ok: false, message: UNREADABLE };
  const doc = { plan: text(o.plan), mood: scale(o.mood), sleep: scale(o.sleep), confidence: scale(o.confidence), note: text(o.note), ...(Object.hasOwn(o, "tomorrow") ? { tomorrow: line(o.tomorrow) } : {}) };
  if ("tomorrow" in doc && doc.tomorrow === undefined) return { ok: false, message: "The line for tomorrow is one line of at most 280 characters." };
  if (Object.values(doc).some((v) => v === undefined)) return { ok: false, message: "Mood, sleep and confidence are whole numbers from 1 to 10; a plan or note is at most 20,000 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_daily_entry", { p_day: day, p: doc as unknown as Json, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}

/** Close the day, or reopen it. */
export async function setDayClosed(day: unknown, closed: unknown, rev: unknown): Promise<JournalResult> {
  await requireUser("/today");
  if (typeof day !== "string" || !DAY.test(day) || typeof closed !== "boolean" || !isRev(rev)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_day_closed", { p_day: day, p_closed: closed, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}

const KEY: Readonly<Record<RuleId, string>> = {
  "journal-by": "journal-by",
  "playbook-match": "playbook-match",
  "stop-loss-match": "stop-loss-match",
  "max-loss-trade": "max-loss-per-trade",
  "max-loss-day": "max-loss-per-day",
  "day-closed": "day-closed",
};

/** Turn one Progress rule on or off; Journal by also takes its time. */
export async function saveProgressRule(id: unknown, enabled: unknown, limit: unknown, rev: unknown): Promise<JournalResult> {
  await requireUser("/progress/edit");
  if (typeof id !== "string" || !Object.hasOwn(KEY, id) || typeof enabled !== "boolean" || !isRev(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const key = KEY[id as RuleId];
  if (key === "journal-by" ? typeof limit !== "string" || !TIME.test(limit) : limit !== null) return { ok: false, message: "Journal by needs a time as HH:MM." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_progress_rule", { p_key: key, p_enabled: enabled, // Generated types mark every function argument non-null; 0022 takes null for the rules with no time.
    p_limit_time: limit as string, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}
