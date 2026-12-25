import "server-only";
import { dateKeyIn, DEFAULT_BREAKEVEN_R, type NoteDoc } from "@chartemis/core";
import { cache } from "react";
import { assertAllowedUser, requireUser } from "@/lib/auth/user";
import { NOTE_TEMPLATE_OFFERS } from "@/lib/models/templates";
import { loadTradingSettings } from "@/lib/settings/data";
import { rangeLabel } from "@/lib/backtest/view";
import { createClient } from "@/lib/supabase/server";
import { journalAccounts } from "@/lib/journal/data";
import { loadTrades, loadTradesByIds, withSpecs } from "@/lib/trades/data";
import { readAll } from "@/lib/trades/ledger";
import type { TradeListRow } from "@/lib/trades/mapping";

/**
 * The Notebook on your own data (4E-i). Folders, templates and your notes are rows (0024); the four
 * built-in folders are added on first use (Q14 pattern: a read, the write only when one is missing,
 * after the sign-in check). Trade Notes lists your trades (the selected accounts, newest 500), each
 * with its note once written. Daily Journal and Sessions Recap read the day journal (0022): nothing
 * is copied (Ikram, 28 Nov). Note bodies are read one at a time, for the open note only.
 */

export type FolderKind = "trade" | "day" | "recap" | "free" | "backtest" | "custom";

export interface NoteFolder {
  readonly id: string;
  readonly name: string;
  readonly kind: FolderKind;
  readonly sort: number;
  readonly defaultTemplateId: string | null;
  readonly rev: number;
}

export interface NoteTemplate {
  readonly id: string;
  readonly name: string;
  readonly kind: "day" | "note";
  readonly body: string;
  readonly templateKey: string | null;
  readonly rev: number;
}

export interface NoteSummary {
  readonly id: string;
  readonly folderId: string;
  readonly tradeId: string | null;
  /** A backtest session's note (0027): it lives in Backtesting, one per session. */
  readonly sessionId: string | null;
  readonly title: string;
  /** The first 2,000 characters of the text a reader sees (the list's preview and search). */
  readonly text: string;
  readonly favorite: boolean;
  readonly trashedAt: string | null;
  readonly updatedAt: string;
  readonly rev: number;
}

export interface JournalDaySummary {
  readonly day: string;
  readonly hasPlan: boolean;
  readonly closed: boolean;
  readonly planPreview?: string;
  readonly recapPreview?: string;
}

export interface NotebookData {
  /** Null until trading settings are saved: the day journal needs your zone. */
  readonly timeZone: string | null;
  readonly today: string | null;
  readonly folders: readonly NoteFolder[];
  readonly templates: readonly NoteTemplate[];
  readonly notes: readonly NoteSummary[];
  /** More than the newest NOTES_READ notes exist: older ones aren't listed. */
  readonly notesCapped: boolean;
  readonly trades: readonly TradeListRow[];
  readonly tradesCapped: boolean;
  /**
   * The trades of notes whose trade isn't in `trades`: a backtest trade's note (V1.2 P0-1, decision 3:
   * it stays under All notes, never in Trade Notes) or one past the 500-trade cap. Not listed in Trade Notes.
   */
  readonly noteTrades: readonly TradeListRow[];
  /**
   * The trades behind each journal day's summary (its row figure and strip): live trades on the same
   * accounts as Today and Progress (active, not backtest; Q145, Q152), whatever the header selects,
   * closed in the last year.
   */
  readonly dayTrades: readonly DayTrade[];
  /** The breakeven band those accounts share, else ±0.1R. */
  readonly dayBreakevenR: number;
  /** Account id → currency, for money in the trade strip. */
  readonly currencies: Readonly<Record<string, string>>;
  readonly days: readonly JournalDaySummary[];
  /** The London/NY FX templates you haven't added yet, offered in one click. */
  readonly offers: typeof NOTE_TEMPLATE_OFFERS;
  /**
   * Your weekly reviews (0035, audit P1-2), newest first: the "Weekly reviews" folder lists them and
   * opens each on its own page (nothing copied into notes). Empty on a failed read.
   */
  readonly weeklyReviews: readonly { readonly week: string; readonly text: string; readonly href: string }[] | null;
}

export type DayTrade = Pick<TradeListRow, "id" | "accountId" | "closedAt" | "r" | "rStatus" | "result" | "tradeType">;

const R_STATUS = ["ok", "no-stop", "invalid-stop", "no-pip-value", "missed"] as const;
const RESULT = ["win", "breakeven", "loss"] as const;

/** Live trades on these accounts closed in the last year, for the journal days' summaries (paged past 1000 rows). */
async function readDayTrades(supabase: Client, accountIds: readonly string[]): Promise<DayTrade[]> {
  if (!accountIds.length) return [];
  const since = new Date(Date.now() - (DAYS_READ + 2) * 86_400_000).toISOString();
  const rows = await readAll((f, t) =>
    supabase
      .from("trades")
      .select("id, account_id, closed_at, r, r_status, result")
      .in("account_id", [...accountIds])
      .is("archived_at", null)
      .eq("trade_type", "live")
      .gte("closed_at", since)
      .order("closed_at")
      .order("id")
      .range(f, t),
  );
  if (!rows) throw new Error("Could not read your trades");
  return rows.map((r) => ({
    id: r.id,
    accountId: r.account_id,
    closedAt: r.closed_at,
    r: r.r,
    rStatus: R_STATUS.find((s) => s === r.r_status) ?? "no-stop",
    result: RESULT.find((s) => s === r.result) ?? null,
    tradeType: "live",
  }));
}

export const NOTES_READ = 500;
/** Day journal entries listed: the last year. */
const DAYS_READ = 366;

type Client = Awaited<ReturnType<typeof createClient>>;

const kindOf = (k: string): FolderKind => (["trade", "day", "recap", "free", "backtest", "custom"] as const).find((x) => x === k) ?? "custom";

async function readFolders(supabase: Client) {
  return supabase.from("note_folders").select("id, name, kind, sort, default_template_id, rev").order("sort").order("name");
}

export const loadNotebook = cache(async (pathname: string): Promise<NotebookData> => {
  await requireUser(pathname);
  const supabase = await createClient();
  let folders = await readFolders(supabase);
  // Five built-in folders since 0027 (Backtesting); ensure_notebook adds only the missing ones.
  if (!folders.error && (folders.data ?? []).filter((f) => f.kind !== "custom").length < 5) {
    await assertAllowedUser();
    const seeded = await supabase.rpc("ensure_notebook");
    if (seeded.error) throw new Error("Could not set up your Notebook");
    folders = await readFolders(await createClient({ fresh: true }));
  }
  if (folders.error || !folders.data) throw new Error("Could not read your Notebook");
  const [saved, templates, notes, days, trades, dayAccounts, weekly] = await Promise.all([
    loadTradingSettings(pathname),
    supabase.from("templates").select("id, name, kind, body, template_key, rev").order("name"),
    supabase
      .from("notes")
      .select("id, folder_id, trade_id, backtest_session_id, title, search_text, favorite, trashed_at, updated_at, rev")
      .order("updated_at", { ascending: false })
      .order("id")
      .limit(NOTES_READ + 1),
    supabase.from("daily_entries").select("day, plan, note, tomorrow, closed_at").order("day", { ascending: false }).limit(DAYS_READ),
    loadTrades(pathname),
    journalAccounts(),
    supabase.from("weekly_reviews").select("week_start, keep_line, stop_line, try_line, watch_rule_id, updated_at").order("week_start", { ascending: false }).limit(260),
  ]);
  const timeZone = saved.settings?.timeZone ?? null;
  if (templates.error || notes.error || days.error || !templates.data || !notes.data || !days.data) throw new Error("Could not read your Notebook");
  const owned = new Set(templates.data.map((t) => t.template_key).filter(Boolean));
  const listed = new Set(trades.trades.map((t) => t.id));
  const [dayTrades, noteTrades] = await Promise.all([
    readDayTrades(supabase, dayAccounts.map((a) => a.id)),
    loadTradesByIds(notes.data.slice(0, NOTES_READ).flatMap((n) => (n.trade_id && !listed.has(n.trade_id) ? [n.trade_id] : []))),
  ]);
  return {
    timeZone,
    today: timeZone ? dateKeyIn(new Date(), timeZone) : null,
    folders: folders.data.map((f) => ({ id: f.id, name: f.name, kind: kindOf(f.kind), sort: f.sort, defaultTemplateId: f.default_template_id, rev: f.rev })),
    templates: templates.data.map((t) => ({ id: t.id, name: t.name, kind: t.kind === "day" ? "day" : "note", body: t.body, templateKey: t.template_key, rev: t.rev })),
    notes: notes.data.slice(0, NOTES_READ).map((n) => ({
      id: n.id,
      folderId: n.folder_id,
      tradeId: n.trade_id,
      sessionId: n.backtest_session_id,
      title: n.title,
      text: n.search_text ?? "",
      favorite: n.favorite,
      trashedAt: n.trashed_at,
      updatedAt: n.updated_at,
      rev: n.rev,
    })),
    notesCapped: notes.data.length > NOTES_READ,
    trades: trades.trades,
    tradesCapped: trades.capped,
    noteTrades: withSpecs(noteTrades, saved.instruments),
    dayTrades,
    dayBreakevenR: (() => {
      const bands = new Set(dayAccounts.map((a) => a.breakevenR));
      return bands.size === 1 ? [...bands][0]! : DEFAULT_BREAKEVEN_R;
    })(),
    currencies: Object.fromEntries(trades.accounts.map((a) => [a.id, a.currency])),
    days: days.data.map((d) => ({
      day: d.day,
      hasPlan: !!d.plan?.trim(),
      closed: d.closed_at !== null,
      planPreview: d.plan?.replace(/\s+/g, " ").trim().slice(0, 200) ?? "",
      recapPreview: [d.note, d.tomorrow].filter(Boolean).join(" · ").replace(/\s+/g, " ").trim().slice(0, 200),
    })),
    offers: NOTE_TEMPLATE_OFFERS.filter((o) => !owned.has(o.key)),
    // A review left with no line and no rule (its rule went with its model) is no review.
    weeklyReviews: weekly.error || !weekly.data
      ? null
      : weekly.data
          .filter((w) => w.keep_line || w.stop_line || w.try_line || w.watch_rule_id)
          .map((w) => ({ week: w.week_start, text: [w.keep_line && `Keep: ${w.keep_line}`, w.stop_line && `Stop: ${w.stop_line}`, w.try_line && `Try: ${w.try_line}`].filter(Boolean).join(" · "), href: `/review/${w.week_start}` })),
  };
});

export interface OpenNote {
  readonly id: string;
  readonly folderId: string;
  readonly tradeId: string | null;
  readonly sessionId: string | null;
  /** A session note's context: "SLQ · 5–30 Jan 2026" (its model and market range). */
  readonly sessionMeta?: string | null;
  readonly title: string;
  readonly body: NoteDoc;
  readonly favorite: boolean;
  readonly trashedAt: string | null;
  readonly rev: number;
}

const toOpen = (n: { id: string; folder_id: string; trade_id: string | null; backtest_session_id: string | null; title: string; body: unknown; favorite: boolean; trashed_at: string | null; rev: number }): OpenNote => ({
  id: n.id,
  folderId: n.folder_id,
  tradeId: n.trade_id,
  sessionId: n.backtest_session_id,
  title: n.title,
  body: n.body as NoteDoc,
  favorite: n.favorite,
  trashedAt: n.trashed_at,
  rev: n.rev,
});

const NOTE_COLUMNS = "id, folder_id, trade_id, backtest_session_id, title, body, favorite, trashed_at, rev";

/** One note with its body; null when there is none (or it isn't yours: RLS). */
export async function loadNote(id: string): Promise<OpenNote | null> {
  await requireUser("/notebook");
  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").select(NOTE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not read the note");
  if (!data) return null;
  const note = toOpen(data);
  return note.sessionId ? { ...note, sessionMeta: await sessionMetaOf(supabase, note.sessionId) } : note;
}

/** A session's model and market range for its note's header; null when it can't be read (the note still opens). */
async function sessionMetaOf(supabase: Awaited<ReturnType<typeof createClient>>, sessionId: string): Promise<string | null> {
  const { data: s } = await supabase.from("backtest_sessions").select("model_id, range_from, range_to").eq("id", sessionId).maybeSingle();
  if (!s) return null;
  const { data: m } = await supabase.from("models").select("name").eq("id", s.model_id).maybeSingle();
  return [m?.name, rangeLabel(s.range_from, s.range_to)].filter(Boolean).join(" · ");
}

/** A trade's note with its body; null until one is written. */
export async function loadTradeNoteRow(tradeId: string): Promise<OpenNote | null> {
  await requireUser("/notebook");
  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").select(NOTE_COLUMNS).eq("trade_id", tradeId).maybeSingle();
  if (error) throw new Error("Could not read the note");
  return data ? toOpen(data) : null;
}

export interface TradeNoteContext {
  readonly note: OpenNote | null;
  readonly folderId: string;
  readonly templates: readonly NoteTemplate[];
  readonly defaultTemplateId: string | null;
}

/** What the trade page's Notes tab needs: the note, Trade Notes' id and default, your note templates. */
export const loadTradeNote = cache(async (pathname: string, tradeId: string): Promise<TradeNoteContext> => {
  await requireUser(pathname);
  const supabase = await createClient();
  // A light read (not the whole Notebook): Trade Notes, your note templates and this trade's note.
  let folder = await supabase.from("note_folders").select("id, default_template_id").eq("kind", "trade").maybeSingle();
  if (!folder.error && !folder.data) {
    await assertAllowedUser();
    const seeded = await supabase.rpc("ensure_notebook");
    if (seeded.error) throw new Error("Could not set up your Notebook");
    folder = await (await createClient({ fresh: true })).from("note_folders").select("id, default_template_id").eq("kind", "trade").maybeSingle();
  }
  if (folder.error || !folder.data) throw new Error("Could not read your Notebook");
  const [templates, note] = await Promise.all([supabase.from("templates").select("id, name, kind, body, template_key, rev").eq("kind", "note").order("name"), loadTradeNoteRow(tradeId)]);
  if (templates.error || !templates.data) throw new Error("Could not read your templates");
  return {
    note,
    folderId: folder.data.id,
    templates: templates.data.map((t) => ({ id: t.id, name: t.name, kind: "note" as const, body: t.body, templateKey: t.template_key, rev: t.rev })),
    defaultTemplateId: folder.data.default_template_id,
  };
});

/**
 * The template Today's plan offers (4E-i): your Daily Journal default, else your first day template;
 * null with none. Ikram's memo is offered only as a template you add (non-negotiable 1).
 */
export async function loadDayPlanTemplate(pathname: string): Promise<{ name: string; body: string } | null> {
  await requireUser(pathname);
  const supabase = await createClient();
  const [folder, templates] = await Promise.all([
    supabase.from("note_folders").select("default_template_id").eq("kind", "day").maybeSingle(),
    supabase.from("templates").select("id, name, body").eq("kind", "day").order("name"),
  ]);
  if (folder.error || templates.error || !templates.data) return null;
  const pick = templates.data.find((t) => t.id === folder.data?.default_template_id) ?? templates.data[0];
  return pick ? { name: pick.name, body: pick.body } : null;
}

export interface JournalDayFull {
  readonly day: string;
  readonly plan: string | null;
  readonly planFirstSavedAt: string | null;
  readonly mood: number | null;
  readonly sleep: number | null;
  readonly confidence: number | null;
  readonly note: string | null;
  readonly tomorrow: string | null;
  readonly closedAt: string | null;
  readonly rev: number;
}

/** One day's journal entry; a day with no entry yet reads as empty (rev 0). */
export async function loadJournalDay(day: string): Promise<JournalDayFull> {
  await requireUser("/notebook");
  const supabase = await createClient();
  const { data, error } = await supabase.from("daily_entries").select("day, plan, plan_first_saved_at, mood, sleep, confidence, note, tomorrow, closed_at, rev").eq("day", day).maybeSingle();
  if (error) throw new Error("Could not read your journal");
  return data
    ? { day, plan: data.plan, planFirstSavedAt: data.plan_first_saved_at, mood: data.mood, sleep: data.sleep, confidence: data.confidence, note: data.note, tomorrow: data.tomorrow, closedAt: data.closed_at, rev: data.rev }
    : { day, plan: null, planFirstSavedAt: null, mood: null, sleep: null, confidence: null, note: null, tomorrow: null, closedAt: null, rev: 0 };
}
