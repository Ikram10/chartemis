"use server";

/**
 * The cTrader import (Phase 4B-ii). The browser sends the file's text; the server reads it with core
 * (`previewImport`, `importPayload`) on the user's own account, instruments and time zone, and only
 * then calls 0018's `import_trades` / `undo_import`. Nothing the browser says about the trades is
 * trusted: Import parses the file again, and typed initial stops are checked with core `validateStop`.
 */
import { ecbRateFor, importPayload, LINE_BREAK, NOTIONAL_BALANCE, parseExport, pipValueCurrency, pipValueFor, previewImport, validateStop, zonedWallTimeToUtc, type EcbDay, type ImportTrade, type Instrument } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/auth/user";
import { loadAccount, loadAccountTypes } from "@/lib/accounts/data";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { ratesOf } from "@/lib/backtest/rates";
import { ecbDaysFor } from "@/lib/fx/ecb";
import { balanceBefore, type EquityEvent } from "@/lib/grading/equity";
import { loadTradingSettings } from "@/lib/settings/data";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/trades/input";
import { readAll } from "@/lib/trades/ledger";
import { importedStopCheck, noRWinners, type ImportedStopCheck } from "@/lib/trades/moved-stop-rows";
import { MAX_FILE_CHARS, MAX_POSITIONS, type ImportPreviewView, type ImportResult, type PreviewResult, type PreviewTrade, type UndoResult } from "./shared";

const PATH = "/import";

interface Context {
  readonly accountId: string;
  readonly accountTypeId: string;
  readonly currency: string;
  readonly baseBalance: number;
  readonly timeZone: string;
  readonly settings: NonNullable<Awaited<ReturnType<typeof loadTradingSettings>>["settings"]>;
  readonly instruments: readonly (Instrument & { readonly id: string })[];
  readonly keys: ReadonlySet<string>;
  /** Positions already in the account, with what a merge must keep. */
  readonly existing: ReadonlyMap<string, { readonly keepStop: boolean; readonly stop: number | null; readonly target: number | null }>;
}

const READ_FAILED = "Your trades couldn't be read just now. Try again.";

/** A failed read says that, never "that file couldn't be read": the file is only blamed for its own problems. */
async function contextFor(accountId: unknown, text: string): Promise<Context | string> {
  try {
    return await readContext(accountId, text);
  } catch (e) {
    unstable_rethrow(e);
    return e instanceof FileProblem ? unreadable(e.cause) : READ_FAILED;
  }
}

class FileProblem extends Error {}

async function readContext(accountId: unknown, text: string): Promise<Context | string> {
  if (!isUuid(accountId)) return UNREADABLE;
  const [account, saved] = await Promise.all([loadAccount(accountId), loadTradingSettings(PATH)]);
  if (!account || account.status !== "active") return "Pick one of your active accounts.";
  if (!saved.settings) return "Set your time zone and sessions first (Settings → Sessions & windows), so the file's times are shown in your time.";
  // Archived pairs too: a new close of a trade on one still joins it (0018 keeps an archived instrument on its trade).
  const instruments = saved.instruments;
  // Only the file's positions matter: a de-dupe key starts with its Position ID.
  let rows;
  try {
    rows = parseExport(text, { userZone: saved.settings.timeZone, instruments }).rows;
  } catch (cause) {
    throw new FileProblem("file", { cause });
  }
  const ids = [...new Set(rows.map((r) => r.positionId))];
  const supabase = await createClient();
  const keys = new Set<string>();
  const existing = new Map<string, { keepStop: boolean; stop: number | null; target: number | null }>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const trades = await supabase.from("trades").select("id, position_id, hand_edited, stop, stop_source, target").eq("account_id", accountId).in("position_id", chunk).order("id");
    if (trades.error || !trades.data) return READ_FAILED;
    const tradeIds = trades.data.map((r) => r.id);
    // A graded trade keeps the stop and target it was graded on, as a hand-set stop (0021, Q135).
    const graded = new Set<string>();
    if (tradeIds.length) {
      const reviews = await supabase.from("trade_reviews").select("trade_id").in("trade_id", tradeIds);
      if (reviews.error || !reviews.data) return READ_FAILED;
      for (const r of reviews.data) graded.add(r.trade_id);
    }
    for (const r of trades.data) if (r.position_id) existing.set(r.position_id, { keepStop: r.hand_edited || r.stop_source === "typed" || graded.has(r.id), stop: r.stop, target: r.target });
    // A position's closes are at most a few dozen, so 200 positions stay well under PostgREST's 1000 rows; paged anyway.
    for (let from = 0; tradeIds.length; from += 1000) {
      const legs = await supabase.from("trade_legs").select("dedupe_key").in("trade_id", tradeIds).not("dedupe_key", "is", null).order("id").range(from, from + 999);
      if (legs.error || !legs.data) return READ_FAILED;
      for (const r of legs.data) if (r.dedupe_key) keys.add(r.dedupe_key);
      if (legs.data.length < 1000) break;
    }
  }
  return {
    accountId,
    accountTypeId: account.typeId,
    currency: account.currency,
    baseBalance: account.baseBalance,
    timeZone: saved.settings.timeZone,
    settings: saved.settings,
    instruments,
    keys,
    existing,
  };
}

/** A file that can't be read at all names its own problem (a missing column); anything else is generic. */
const unreadable = (e: unknown) =>
  e instanceof Error && /^Missing columns|^The file is empty/.test(e.message) ? `${e.message}. Export your history from cTrader as CSV.` : "That file couldn't be read as a cTrader history export.";

/** Our own refusals in plain words, without the settings pages' "Reload" suffix (nothing on this page is stale). */
function importRefusal(error: { code?: string; message?: string }): string {
  const m = (error.message ?? "").trim();
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m)) return m.endsWith(".") ? m : `${m}.`;
  return refused(error).message;
}

function readText(text: unknown): string | null {
  return typeof text === "string" && text.length > 0 && text.length <= MAX_FILE_CHARS ? text : null;
}

function previewFor(text: string, ctx: Context) {
  return previewImport(text, ctx.keys, { userZone: ctx.timeZone, instruments: ctx.instruments });
}

/**
 * The file stops that look moved (premium plan D4), by position: a question on the preview, never a
 * change. Risk is measured on the realised balance before each position opened, as grading measures it:
 * the account's closed trades, payouts and resets, and this file's own positions. With no balance (the
 * read failed) or no pip value in the account's currency, only a stop under one step is asked about.
 * A stop you set is never asked about, nor a backtest account's (its stops aren't confirmed here).
 */
async function movedStopsIn(trades: readonly ImportTrade[], ctx: Context): Promise<ReadonlyMap<string, ImportedStopCheck>> {
  const out = new Map<string, ImportedStopCheck>();
  const asked = trades.filter((t) => t.stop.kind === "given" && !ctx.existing.get(t.positionId)?.keepStop);
  if (!asked.length || backtestTypeIds(await loadAccountTypes()).has(ctx.accountTypeId)) return out;
  const events = await balanceEvents(trades, ctx);
  for (const t of asked) {
    const instrument = ctx.instruments.find((i) => i.symbol === t.symbol);
    if (!instrument || t.stop.kind !== "given") continue;
    const check = importedStopCheck(
      {
        direction: t.direction,
        entry: t.entry,
        stop: t.stop.stop,
        lots: t.lots,
        pipSize: instrument.pipSize,
        pipValuePerLot: pipValueFor(instrument, ctx.currency, t.entry),
        gross: t.gross,
        // As importPayload: the file signs a charge negative.
        commission: t.closes.reduce((a, c) => a + Math.max(0, -c.commission), 0),
        swap: t.closes.reduce((a, c) => a - c.swap, 0),
        balanceBefore: events ? balanceBefore(ctx.baseBalance, events, t.openAt.getTime()) : null,
      },
      ctx.settings.risk,
    );
    if (check) out.set(t.positionId, check);
  }
  return out;
}

/** The account's balance events with this file's positions counted once, on their new net; null when unread. */
async function balanceEvents(trades: readonly ImportTrade[], ctx: Context): Promise<EquityEvent[] | null> {
  const supabase = await createClient();
  const [closed, txs] = await Promise.all([
    readAll((f, t) => supabase.from("trades").select("id, position_id, closed_at, net").eq("account_id", ctx.accountId).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("id").range(f, t)),
    readAll((f, t) => supabase.from("prop_transactions").select("id, kind, amount, occurred_on").eq("account_id", ctx.accountId).order("id").range(f, t)),
  ]);
  if (!closed || !txs) return null;
  const inFile = new Set(trades.map((t) => t.positionId));
  return [
    ...closed.flatMap((x) => (x.closed_at && x.net !== null && !(x.position_id && inFile.has(x.position_id)) ? [{ at: Date.parse(x.closed_at), kind: "trade" as const, amount: x.net }] : [])),
    ...trades.map((t) => ({ at: Math.max(...t.closes.map((c) => c.closeAt.getTime())), kind: "trade" as const, amount: t.net })),
    ...txs.map((x): EquityEvent => {
      const [y, m, d] = x.occurred_on.split("-").map(Number) as [number, number, number];
      return { at: zonedWallTimeToUtc(y, m, d, 0, 0, ctx.timeZone).getTime(), kind: x.kind === "payout" || x.kind === "reset" ? x.kind : "fee", amount: x.amount };
    }),
  ];
}

const view = (t: ImportTrade, ctx: Context, moved: ReadonlyMap<string, ImportedStopCheck>, newCloses?: number): PreviewTrade => ({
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
  ...(ctx.existing.get(t.positionId)?.keepStop ? { keptStop: true } : {}),
  ...(newCloses !== undefined ? { currentStop: ctx.existing.get(t.positionId)?.stop ?? null } : {}),
  ...(moved.has(t.positionId) ? { moved: moved.get(t.positionId)! } : {}),
});

/** What importing this file into this account would do. Reads only. */
export async function previewImportFile(text: unknown, accountId: unknown): Promise<PreviewResult> {
  await requireUser(PATH);
  const file = readText(text);
  if (!file) return { ok: false, message: "Choose a cTrader history export (a .csv file under 900 KB)." };
  const ctx = await contextFor(accountId, file);
  if (typeof ctx === "string") return { ok: false, message: ctx };
  let p;
  try {
    p = previewFor(file, ctx);
  } catch (e) {
    // Only a file that can't be read at all throws (a missing column names itself).
    return { ok: false, message: unreadable(e) };
  }
  if (p.fresh.length + p.additions.length > MAX_POSITIONS) return { ok: false, message: `This file has more than ${MAX_POSITIONS} new positions. Export a shorter date range and import it in parts.` };
  const moved = await movedStopsIn([...p.fresh, ...p.additions.map((a) => a.trade)], ctx);
  const preview: ImportPreviewView = {
    accountId: ctx.accountId,
    currency: ctx.currency,
    fresh: p.fresh.map((t) => view(t, ctx, moved)),
    additions: p.additions.map((a) => view(a.trade, ctx, moved, a.newCloses)),
    duplicates: p.duplicates.length,
    problems: p.problems.map((x) => ({ line: x.line, positionId: x.positionId, message: x.message })),
    blocked: p.blocked,
    netMismatches: p.netMismatches.length,
  };
  return { ok: true, preview };
}

/** Import the file: the new positions, and the new closes of positions already in the journal. */
export async function importFile(text: unknown, accountId: unknown, fileName: unknown, stops: unknown, sessionId: unknown = null): Promise<ImportResult> {
  await requireUser(PATH);
  const file = readText(text);
  const name = typeof fileName === "string" ? fileName.trim().slice(0, 200) : "";
  if ((sessionId !== null && !isUuid(sessionId)) || !file || !name || LINE_BREAK.test(name) || !stops || typeof stops !== "object" || Array.isArray(stops)) return { ok: false, message: UNREADABLE };
  const typed = stops as Record<string, unknown>;
  if (Object.keys(typed).length > MAX_POSITIONS) return { ok: false, message: UNREADABLE };
  const ctx = await contextFor(accountId, file);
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
  // A trade holds at most 50 fills (an entry and 49 closes).
  const long = trades.find((t) => t.closes.length > 49);
  if (long) return { ok: false, message: `Position ${long.positionId} has ${long.closes.length} closes; at most 49 can be imported on one trade.` };
  // Q199 and Q190 (Ikram, 9 Dec 2026): an import into a session costs a foreign pip value on the
  // session's rates (0034 compares them under its lock) and stores the session balance each position
  // opened on: its starting balance plus the net of the session's trades closed before, this file's
  // positions included (a position this file changes counts with its new net).
  let session: { readonly rates: Record<string, number>; readonly events: EquityEvent[] } | null = null;
  if (sessionId) {
    const supabase = await createClient();
    const [s, others] = await Promise.all([
      supabase.from("backtest_sessions").select("account_id, fx_rates").eq("id", sessionId).maybeSingle(),
      supabase.from("trades").select("position_id, closed_at, net").eq("backtest_session_id", sessionId).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("id").limit(5001),
    ]);
    if (s.error || others.error || !others.data) return { ok: false, message: READ_FAILED };
    if (!s.data || s.data.account_id !== ctx.accountId) return { ok: false, message: "This session belongs to another account." };
    if (others.data.length > 5000) return { ok: false, message: "This session has more than 5,000 trades; start a new session to import more." };
    const inFile = new Set(trades.map((t) => t.positionId));
    const events: EquityEvent[] = others.data.flatMap((x) => (x.closed_at && x.net !== null && !(x.position_id && inFile.has(x.position_id)) ? [{ at: new Date(x.closed_at).getTime(), kind: "trade" as const, amount: x.net }] : []));
    session = { rates: ratesOf(s.data.fx_rates), events };
  }
  // Q115 (reopened, 0039): on a live account, a position on an instrument valued in another currency
  // converts at the ECB reference rate of the last day before it opened, stored on the trade. The
  // ECB's days are read once for the whole file. The ECB unreachable: the file waits. A currency it
  // doesn't publish (or a gap over a week): the position imports with no R, keeping the file's P&L.
  const accountCurrency = ctx.currency.toUpperCase();
  const foreign = (t: ImportTrade) => {
    const i = ctx.instruments.find((x) => x.symbol === t.symbol);
    return i ? pipValueCurrency(i) !== accountCurrency : false;
  };
  const needEcb = !session && trades.some(foreign);
  const ecbDays: EcbDay[] = needEcb ? await ecbDaysFor(trades.filter(foreign).map((t) => t.openAt)) : [];
  // An outage never imports these positions with no R: a merge would wipe the R a trade already has.
  if (needEcb && !ecbDays.length) return { ok: false, message: "The ECB's exchange rates couldn't be read just now, and this file has trades valued in another currency. Try again in a moment." };
  const payloads = [];
  // Positions whose stop was typed, or kept with Keep file stop, in the preview: confirmed by the trader (0037).
  const typedStops: { position_id: string; stop: number }[] = [];
  for (const t of trades) {
    const instrument = ctx.instruments.find((i) => i.symbol === t.symbol);
    if (!instrument) return { ok: false, message: UNREADABLE };
    const kept = ctx.existing.get(t.positionId);
    let stop: number | null;
    let target = t.target;
    if (kept?.keepStop) {
      // A stop set by hand in Chartemis, or one the trade was graded on, is kept on a merge (0018/0021 refuse otherwise).
      stop = kept.stop;
      target = kept.target;
    } else if (t.stop.kind === "given") {
      // Left alone the file's stop is saved unconfirmed; one typed (or the file's own, kept) is yours (D4).
      const v = Object.hasOwn(typed, t.positionId) ? typed[t.positionId] : undefined;
      if (v === null || v === undefined || v === "") stop = t.stop.stop;
      else if (typeof v === "number" && Number.isFinite(v) && v > 0 && validateStop(t.direction, t.entry, v).ok) {
        stop = v;
        typedStops.push({ position_id: t.positionId, stop: v });
      } else return { ok: false, message: `Position ${t.positionId}: the initial stop must be on the loss side of the entry.` };
    } else if (t.stop.kind === "needs-initial") {
      const v = Object.hasOwn(typed, t.positionId) ? typed[t.positionId] : undefined;
      // A trade already in keeps the initial stop it has (typed on an earlier import) unless a new one is typed.
      if ((v === null || v === undefined || v === "") && kept?.stop != null) stop = kept.stop;
      else if (v === null || v === undefined || v === "") stop = null;
      else if (typeof v === "number" && Number.isFinite(v) && v > 0 && validateStop(t.direction, t.entry, v).ok) {
        stop = v;
        typedStops.push({ position_id: t.positionId, stop: v });
      }
      else return { ok: false, message: `Position ${t.positionId}: the initial stop must be on the loss side of the entry.` };
    } else stop = null;
    const from = pipValueCurrency(instrument);
    const fx = session ? null : ecbRateFor(ecbDays, from, accountCurrency, t.openAt);
    // A missing cross can leave a new unsupported currency unpriced, but must never erase an existing result.
    if (!session && kept && from !== accountCurrency && !fx) {
      return { ok: false, message: `Position ${t.positionId}: no ECB rate was available to update this trade. Nothing was imported.` };
    }
    payloads.push(importPayload({ id: crypto.randomUUID(), accountId: ctx.accountId, accountCurrency: ctx.currency, instrument, settings: ctx.settings, trade: t, stop, target, session: session ? { rates: session.rates, sizedBalance: null } : null, fx }));
  }
  if (session) {
    const ev = session.events;
    // A merged position counts with its whole net: 0018 refuses a file that doesn't list every close already in.
    for (const p of payloads) if (p.net !== null && p.legs.length) ev.push({ at: Math.max(...p.legs.map((l) => Date.parse(l.at))), kind: "trade", amount: p.net });
    payloads.forEach((p, i) => {
      const b = balanceBefore(ctx.baseBalance, ev, trades[i]!.openAt.getTime());
      payloads[i] = { ...p, sizedBalance: Math.round((b >= 0.01 ? b : NOTIONAL_BALANCE) * 100) / 100 };
    });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_trades", {
    // A backtest account's import names its session (Q181); 0027 refuses one without, and one on another account.
    p_import: { accountId: ctx.accountId, fileName: name, blocked: p.blocked.length, trades: payloads, ...(sessionId ? { backtestSessionId: sessionId } : {}) } as unknown as Json,
  });
  if (error || typeof data !== "string") return { ok: false, message: importRefusal(error ?? {}) };
  // A stop typed in the preview is the trader's own (0037): mark it confirmed. A failure here leaves it
  // unconfirmed, which the trade page shows with Confirm, so the import still stands.
  if (!session && typedStops.length) {
    const confirmed = await supabase.rpc("confirm_trade_stops", { p_stops: typedStops, p_import: data });
    if (confirmed.error) console.error("import: typed stops left unconfirmed", confirmed.error.code);
  }
  const { data: row } = await supabase.from("imports").select("trades_added, closes_added, skipped").eq("id", data).maybeSingle();
  revalidatePath("/trades");
  revalidatePath("/settings/import-history");
  revalidatePath("/");
  if (sessionId) revalidatePath("/backtest", "layout");
  return { ok: true, importId: data, added: row?.trades_added ?? 0, closesAdded: row?.closes_added ?? 0, skipped: row?.skipped ?? 0, noRWinners: noRWinners(payloads) };
}

/** Undo the newest import (0018 refuses any other, or one with a trade changed by hand since). */
export async function undoImport(importId: unknown): Promise<UndoResult> {
  await requireUser("/settings/import-history");
  if (!isUuid(importId)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_import", { p_import_id: importId });
  if (error) return { ok: false, message: importRefusal(error) };
  revalidatePath("/trades");
  revalidatePath("/settings/import-history");
  revalidatePath("/");
  // An import into a backtest session: its pages read the trades too.
  revalidatePath("/backtest", "layout");
  return { ok: true };
}
