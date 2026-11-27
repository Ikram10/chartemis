"use server";

/**
 * The cTrader import (Phase 4B-ii). The browser sends the file's text; the server reads it with core
 * (`previewImport`, `importPayload`) on the user's own account, instruments and time zone, and only
 * then calls 0018's `import_trades` / `undo_import`. Nothing the browser says about the trades is
 * trusted: Import parses the file again, and typed initial stops are checked with core `validateStop`.
 */
import { importPayload, LINE_BREAK, previewImport, validateStop, type ImportTrade, type Instrument } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import { loadAccount } from "@/lib/accounts/data";
import { loadTradingSettings } from "@/lib/settings/data";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/trades/input";
import { MAX_FILE_CHARS, MAX_POSITIONS, type ImportPreviewView, type ImportResult, type PreviewResult, type PreviewTrade, type UndoResult } from "./shared";

const PATH = "/import";

interface Context {
  readonly accountId: string;
  readonly currency: string;
  readonly timeZone: string;
  readonly settings: NonNullable<Awaited<ReturnType<typeof loadTradingSettings>>["settings"]>;
  readonly instruments: readonly (Instrument & { readonly id: string })[];
  readonly keys: ReadonlySet<string>;
  /** Positions already in the account, with what a merge must keep. */
  readonly existing: ReadonlyMap<string, { readonly handEdited: boolean; readonly stop: number | null; readonly target: number | null }>;
}

async function contextFor(accountId: unknown): Promise<Context | string> {
  if (!isUuid(accountId)) return UNREADABLE;
  const [account, saved] = await Promise.all([loadAccount(accountId), loadTradingSettings(PATH)]);
  if (!account || account.status !== "active") return "Pick one of your active accounts.";
  if (!saved.settings) return "Set your time zone and sessions first (Settings → Sessions & windows), so the file's times are shown in your time.";
  const supabase = await createClient();
  // Every close already in the account, for close-by-close de-dupe (read in pages; PostgREST stops at 1000).
  const keys = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("trade_legs").select("dedupe_key").eq("account_id", accountId).not("dedupe_key", "is", null).range(from, from + 999);
    if (error || !data) throw new Error("Could not read your imported trades");
    for (const r of data) if (r.dedupe_key) keys.add(r.dedupe_key);
    if (data.length < 1000) break;
  }
  const existing = new Map<string, { handEdited: boolean; stop: number | null; target: number | null }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("trades").select("position_id, hand_edited, stop, target").eq("account_id", accountId).not("position_id", "is", null).range(from, from + 999);
    if (error || !data) throw new Error("Could not read your imported trades");
    for (const r of data) if (r.position_id) existing.set(r.position_id, { handEdited: r.hand_edited, stop: r.stop, target: r.target });
    if (data.length < 1000) break;
  }
  return {
    accountId,
    currency: account.currency,
    timeZone: saved.settings.timeZone,
    settings: saved.settings,
    instruments: saved.instruments.filter((i) => !i.archived),
    keys,
    existing,
  };
}

function readText(text: unknown): string | null {
  return typeof text === "string" && text.length > 0 && text.length <= MAX_FILE_CHARS ? text : null;
}

function previewFor(text: string, ctx: Context) {
  return previewImport(text, ctx.keys, { userZone: ctx.timeZone, instruments: ctx.instruments });
}

const view = (t: ImportTrade, ctx: Context, newCloses?: number): PreviewTrade => ({
  positionId: t.positionId,
  symbol: t.symbol,
  direction: t.direction,
  openWall: t.openWall,
  entry: t.entry,
  lots: t.lots,
  closes: t.closes.length,
  net: t.net,
  stop: t.stop,
  ...(newCloses === undefined ? {} : { newCloses }),
  ...(ctx.existing.get(t.positionId)?.handEdited ? { keptStop: true } : {}),
});

/** What importing this file into this account would do. Reads only. */
export async function previewImportFile(text: unknown, accountId: unknown): Promise<PreviewResult> {
  await requireUser(PATH);
  const file = readText(text);
  if (!file) return { ok: false, message: "Choose a cTrader history export (a .csv file under 2 MB)." };
  const ctx = await contextFor(accountId);
  if (typeof ctx === "string") return { ok: false, message: ctx };
  let p;
  try {
    p = previewFor(file, ctx);
  } catch (e) {
    // Only a file that can't be read at all throws (a missing column names itself).
    return { ok: false, message: e instanceof Error && /^Missing columns|^The file is empty/.test(e.message) ? `${e.message}. Export your history from cTrader as CSV.` : "That file couldn't be read as a cTrader history export." };
  }
  if (p.fresh.length + p.additions.length > MAX_POSITIONS) return { ok: false, message: `This file has more than ${MAX_POSITIONS} new positions. Export a shorter date range and import it in parts.` };
  const preview: ImportPreviewView = {
    accountId: ctx.accountId,
    currency: ctx.currency,
    fresh: p.fresh.map((t) => view(t, ctx)),
    additions: p.additions.map((a) => view(a.trade, ctx, a.newCloses)),
    duplicates: p.duplicates.length,
    held: p.held.length,
    problems: p.problems.map((x) => ({ line: x.line, positionId: x.positionId, message: x.message })),
    blocked: p.blocked,
    netMismatches: p.netMismatches.length,
  };
  return { ok: true, preview };
}

/** Import the file: the new positions, and the new closes of positions already in the journal. */
export async function importFile(text: unknown, accountId: unknown, fileName: unknown, stops: unknown): Promise<ImportResult> {
  await requireUser(PATH);
  const file = readText(text);
  const name = typeof fileName === "string" ? fileName.trim().slice(0, 200) : "";
  if (!file || !name || LINE_BREAK.test(name) || !stops || typeof stops !== "object" || Array.isArray(stops)) return { ok: false, message: UNREADABLE };
  const typed = stops as Record<string, unknown>;
  const ctx = await contextFor(accountId);
  if (typeof ctx === "string") return { ok: false, message: ctx };
  let p;
  try {
    p = previewFor(file, ctx);
  } catch {
    return { ok: false, message: "That file couldn't be read as a cTrader history export." };
  }
  const trades = [...p.fresh, ...p.additions.map((a) => a.trade)];
  if (!trades.length) return { ok: false, message: "Nothing new in this file: every close is already in the journal." };
  if (trades.length > MAX_POSITIONS) return { ok: false, message: `This file has more than ${MAX_POSITIONS} new positions. Import it in parts.` };
  const payloads = [];
  for (const t of trades) {
    const instrument = ctx.instruments.find((i) => i.symbol === t.symbol);
    if (!instrument) return { ok: false, message: UNREADABLE };
    const kept = ctx.existing.get(t.positionId);
    let stop: number | null;
    let target = t.target;
    if (kept?.handEdited) {
      // A stop set by hand in Chartemis is kept on a merge (0018 refuses otherwise).
      stop = kept.stop;
      target = kept.target;
    } else if (t.stop.kind === "given") {
      stop = t.stop.stop;
    } else if (t.stop.kind === "needs-initial") {
      const v = typed[t.positionId];
      if (v === null || v === undefined || v === "") stop = null;
      else if (typeof v === "number" && Number.isFinite(v) && v > 0 && validateStop(t.direction, t.entry, v).ok) stop = v;
      else return { ok: false, message: `Position ${t.positionId}: the initial stop must be on the loss side of the entry.` };
    } else stop = null;
    payloads.push(importPayload({ id: crypto.randomUUID(), accountId: ctx.accountId, accountCurrency: ctx.currency, instrument, settings: ctx.settings, trade: t, stop, target }));
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_trades", {
    p_import: { accountId: ctx.accountId, fileName: name, blocked: p.blocked.length, trades: payloads } as unknown as Json,
  });
  if (error || typeof data !== "string") return { ok: false, message: refused(error ?? {}).message };
  const { data: row } = await supabase.from("imports").select("trades_added, closes_added, skipped").eq("id", data).maybeSingle();
  revalidatePath("/trades");
  revalidatePath("/settings/import-history");
  revalidatePath("/");
  return { ok: true, importId: data, added: row?.trades_added ?? 0, closesAdded: row?.closes_added ?? 0, skipped: row?.skipped ?? 0 };
}

/** Undo the newest import (0018 refuses any other, or one with a trade changed by hand since). */
export async function undoImport(importId: unknown): Promise<UndoResult> {
  await requireUser("/settings/import-history");
  if (!isUuid(importId)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_import", { p_import_id: importId });
  if (error) return { ok: false, message: refused(error).message };
  revalidatePath("/trades");
  revalidatePath("/settings/import-history");
  revalidatePath("/");
  return { ok: true };
}
