/**
 * The live Notebook (4E-i) on the fixture month, for the lab: the shapes `loadNotebook` returns,
 * with the fixture trades as Trade Notes. Your own notes and the trade note's text are labelled
 * samples (no journal text is invented as Ikram's); past days carry no plan, as the fixtures hold
 * none, and 19 Nov holds the Pre-Market Bias Memo, unfilled (fixtures.md). Nothing is saved.
 */
import { MEMO_TEMPLATE, NOTE_TEMPLATE_LIBRARY, templateToDoc, type NoteDoc } from "@chartemis/core";
import type { JournalDayFull, NotebookData, NoteFolder, NoteTemplate, OpenNote } from "@/lib/notebook/data";
import type { TradeListRow } from "@/lib/trades/mapping";
import { FTMO_ACCOUNT } from "./settings-data";
import { LAB_LIST_ROWS, LAB_LIST_SLUG } from "./app-shell-trades-list";
import { labLiveTrade } from "./app-shell-trade";
import { FIXTURE_TRADES } from "./fixtures";

export const LAB_NOTEBOOK_VIEWS = ["trade", "trade-empty", "note", "trash", "day", "recap", "session", "templates", "weekly"] as const;
export type LabNotebookView = (typeof LAB_NOTEBOOK_VIEWS)[number];

const id = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, "0")}`;

export const LAB_NB_FOLDERS: readonly NoteFolder[] = [
  { id: id(1), name: "Trade Notes", kind: "trade", sort: 1, defaultTemplateId: id(22), rev: 1 },
  { id: id(2), name: "Daily Journal", kind: "day", sort: 2, defaultTemplateId: id(21), rev: 1 },
  { id: id(3), name: "Sessions Recap", kind: "recap", sort: 3, defaultTemplateId: null, rev: 1 },
  { id: id(4), name: "My notes", kind: "free", sort: 4, defaultTemplateId: null, rev: 1 },
  { id: id(6), name: "Backtesting", kind: "backtest", sort: 5, defaultTemplateId: null, rev: 1 },
  { id: id(5), name: "Ideas", kind: "custom", sort: 6, defaultTemplateId: null, rev: 1 },
];

/** The sample backtest session a session note belongs to (`/lab/app-shell/backtest/mar`). */
export const LAB_SESSION_ID = id(41);

export const LAB_NB_TEMPLATES: readonly NoteTemplate[] = NOTE_TEMPLATE_LIBRARY.filter((t) => t.key !== "full-review").map((t, i) => ({
  id: id(21 + i),
  name: t.name,
  kind: t.kind,
  body: t.body,
  templateKey: t.key,
  rev: 1,
}));

const para = (...lines: string[]): NoteDoc => ({ type: "doc", content: lines.map((l) => (l ? { type: "paragraph", content: [{ type: "text", text: l }] } : { type: "paragraph" })) });

/** 16 Nov: the trade note with sample text (the review itself is the stored grade, shown on Strategy). */
export const LAB_TRADE_16 = LAB_LIST_ROWS[FIXTURE_TRADES.findIndex((t) => t.day.startsWith("16 "))]!;
export const LAB_TRADE_19 = LAB_LIST_ROWS[FIXTURE_TRADES.findIndex((t) => t.day.startsWith("19 "))]!;
/** 17 Nov: textbook A+ trade in the fixture month. */
export const LAB_TRADE_17 = LAB_LIST_ROWS[FIXTURE_TRADES.findIndex((t) => t.day.startsWith("17 "))]!;
/** First breakeven trade in the fixture month (within ±0.1R). */
export const LAB_TRADE_BE = LAB_LIST_ROWS.find((t) => t.result === "breakeven") ?? LAB_TRADE_16;

/** S3A fixture edge states derived from existing fixture rows (no invented maths or rules). */
export const LAB_TRADE_MISSED = { ...LAB_TRADE_19, id: id(91), tradeType: "missed" as const, net: null, r: null, rStatus: "missed" as const, result: null, lots: null, pips: null, rating: null, graded: false };
export const LAB_TRADE_NO_R = { ...LAB_TRADE_16, id: id(92), r: null, rStatus: "no-stop" as const, result: null, rating: null, graded: false };
export const LAB_TRADE_DISCRETIONARY = { ...LAB_TRADE_16, id: id(93), discretionary: true };
export const LAB_TRADE_SAMPLE = { ...LAB_TRADE_16, id: id(94), tradeType: "sample" as const, r: null, rStatus: "ok" as const, result: null, rating: null, graded: false };

export const LAB_TRADE_LONG = { ...LAB_TRADE_16, id: id(95) };

export const LAB_LONG_TRADE_BODY: NoteDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Pre-session context and structure" }] },
    { type: "paragraph", content: [{ type: "text", text: "Lab sample long document for testing 74ch prose readability, sticky formatting toolbar clearance under PageHeader and TopBar, heading hierarchy (H2 20/28 and H3 17/24), and clean wrapping of long unspaced links such as https://www.tradingview.com/chart/EURUSD/sample-long-unspaced-reference-url-for-overflow-verification-2026-11-16." }] },
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Execution window notes" }] },
    { type: "bulletList", content: [
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "London open sweep formed clean displacement above Asian session highs." }] }] },
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Entry triggered after two-minute delay; review rule breakdown in expanded trade summary." }] }] },
    ] },
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Execution is graded separately from outcome — keep notes factual and concise." }] }] },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Post-trade reflection" }] },
    ...Array.from({ length: 8 }, (_, i) => ({
      type: "paragraph" as const,
      content: [{ type: "text" as const, text: `Sample paragraph ${i + 1}: Reviewing fill timing, stop placement and session discipline across the trade lifecycle so scrolling through a multi-section review keeps the sticky toolbar clear of the active header.` }],
    })),
  ],
};

const SAMPLE_TRADE_BODY: NoteDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Sample note" }] },
    { type: "paragraph", content: [{ type: "text", text: "Lab sample text: your own words about the trade go here, beside its figures and grade." }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "What went to plan" }] }] }, { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "What to change next time" }] }] }] },
  ],
};

export const LAB_NB_NOTES: readonly OpenNote[] = [
  { id: id(31), folderId: id(1), tradeId: LAB_TRADE_16.id, sessionId: null, title: "", body: SAMPLE_TRADE_BODY, favorite: true, trashedAt: null, rev: 3 },
  { id: id(32), folderId: id(5), tradeId: null, sessionId: null, title: "Sample: ideas to test", body: para("Lab sample text: a note of your own, in a folder you made.", "", "Notes here aren't tied to a trade or a day."), favorite: false, trashedAt: null, rev: 2 },
  { id: id(33), folderId: id(4), tradeId: null, sessionId: null, title: "Sample: an old draft", body: para("Lab sample text in the trash."), favorite: false, trashedAt: "2026-11-18T17:00:00Z", rev: 4 },
  { id: id(34), folderId: id(6), tradeId: null, sessionId: LAB_SESSION_ID, sessionMeta: "SLQ · 2–20 Mar 2026", title: "SLQ London · Mar 2026", body: para("Lab sample text: what this replay is testing, and what you notice as you go.", "", "One note per session, in Backtesting."), favorite: false, trashedAt: null, rev: 2 },
];

/**
 * R1: Unique, independent note identities for special-state trade fixture views (`?state=aplus`,
 * `missed`, `breakeven`, `long`) so mutating any variant never affects 16 Nov's note (`id(31)`).
 */
export const LAB_VARIANT_TRADE_NOTES: Readonly<Record<"aplus" | "missed" | "breakeven" | "long", OpenNote>> = {
  aplus: { id: id(35), folderId: id(1), tradeId: LAB_TRADE_17.id, sessionId: null, title: "", body: SAMPLE_TRADE_BODY, favorite: false, trashedAt: null, rev: 1 },
  missed: { id: id(36), folderId: id(1), tradeId: LAB_TRADE_MISSED.id, sessionId: null, title: "", body: SAMPLE_TRADE_BODY, favorite: false, trashedAt: null, rev: 1 },
  breakeven: { id: id(37), folderId: id(1), tradeId: LAB_TRADE_BE.id, sessionId: null, title: "", body: SAMPLE_TRADE_BODY, favorite: false, trashedAt: null, rev: 1 },
  long: { id: id(38), folderId: id(1), tradeId: LAB_TRADE_LONG.id, sessionId: null, title: "", body: LAB_LONG_TRADE_BODY, favorite: false, trashedAt: null, rev: 1 },
};

const plainText = (d: NoteDoc) => (d.content ?? []).map((b) => (b.content ?? []).map((c) => c.text ?? (c.content ?? []).map((x) => (x.content ?? []).map((y) => y.text ?? "").join("")).join(" ")).join("")).join("\n");

const PAST_DAYS = [...new Set(FIXTURE_TRADES.map((t) => Number(t.day.split(" ")[0])))].filter((d) => d < 19).sort((a, b) => b - a);
const iso = (dom: number) => `2026-11-${String(dom).padStart(2, "0")}`;

export const LAB_NOTEBOOK: NotebookData = {
  timeZone: "Europe/London",
  today: "2026-11-19",
  folders: LAB_NB_FOLDERS,
  templates: LAB_NB_TEMPLATES,
  notes: LAB_NB_NOTES.map((n, i) => ({ id: n.id, folderId: n.folderId, tradeId: n.tradeId, sessionId: n.sessionId, title: n.title, text: plainText(n.body), favorite: n.favorite, trashedAt: n.trashedAt, updatedAt: `2026-11-1${8 - i}T18:00:00Z`, rev: n.rev })),
  notesCapped: false,
  trades: LAB_LIST_ROWS,
  tradesCapped: false,
  noteTrades: [],
  dayTrades: LAB_LIST_ROWS,
  dayBreakevenR: FTMO_ACCOUNT.breakevenR,
  currencies: { [FTMO_ACCOUNT.id]: FTMO_ACCOUNT.currency },
  days: [{ day: "2026-11-19", hasPlan: true, closed: false }, ...PAST_DAYS.map((d) => ({ day: iso(d), hasPlan: false, closed: true }))],
  offers: NOTE_TEMPLATE_LIBRARY.filter((t) => t.key === "full-review").map(({ key, name, kind, body }) => ({ key, name, kind, body })),
  // The lab's two sample weekly reviews (lab/review-data.ts), opened on the lab review page.
  weeklyReviews: ["2026-11-09", "2026-11-02"].map((week) => ({
    week,
    text: "Keep: Sample review: closing every trading day in the journal. · Stop: Sample review: taking an entry before the rule to watch is met. · Try: Sample review: checking the rule to watch before every entry.",
    href: `/lab/review/${week}`,
  })),
};

/** 19 Nov: the plan first saved at 07:12, the memo unfilled; open. 18 Nov: closed, nothing recorded. */
export const LAB_DAY_19: JournalDayFull = { day: "2026-11-19", plan: MEMO_TEMPLATE.body, planFirstSavedAt: "2026-11-19T07:12:00Z", mood: null, sleep: null, confidence: null, note: null, tomorrow: null, closedAt: null, rev: 2 };
export const LAB_DAY_18: JournalDayFull = { day: "2026-11-18", plan: null, planFirstSavedAt: null, mood: null, sleep: null, confidence: null, note: null, tomorrow: null, closedAt: "2026-11-18T17:30:00Z", rev: 1 };

export const labTemplateDoc = (key: string) => templateToDoc(NOTE_TEMPLATE_LIBRARY.find((t) => t.key === key)!.body);

/**
 * Authoritative fixture trade-detail slug lookup (R1): reuses `LAB_LIST_SLUG` and verifies a
 * matching `labLiveTrade` exists so no trade ever silently falls back to an unrelated trade.
 */
export function labTradeSlugOf(tradeId: string): string | null {
  const slug = LAB_LIST_SLUG.get(tradeId);
  return slug && labLiveTrade(slug) ? slug : null;
}

/**
 * Deterministic, opt-in synthetic large-folder fixture builder for S3B N-3 benchmarking (1,000 or 20,000 trades).
 * Never invoked by regular Notebook previews or unrelated lab routes.
 * Reuses existing fixture shapes and does not invent trading rules or present artificial aggregates as real results.
 */
export function buildLargeLabNotebook(count: 1000 | 20000): NotebookData {
  const baseRows = LAB_LIST_ROWS;
  const trades: TradeListRow[] = [...baseRows];
  const extraCount = Math.max(0, count - baseRows.length);
  const startMs = Date.parse("2026-10-31T15:00:00Z");
  const syntheticNotes: NotebookData["notes"][number][] = [...LAB_NOTEBOOK.notes];

  // Distinctive late entry indices for search and beyond-initial-100 selection tests.
  const lateTarget = count === 20000 ? 19500 : 950;

  for (let i = 0; i < extraCount; i++) {
    const seq = baseRows.length + i + 1;
    const template = baseRows[i % baseRows.length]!;
    const syntheticId = `00000000-0000-4000-b000-${String(seq).padStart(12, "0")}`;
    const openedMs = startMs - (i + 1) * 3_600_000;
    const closedMs = openedMs + 1_800_000;
    const row: TradeListRow = {
      ...template,
      id: syntheticId,
      openedAt: new Date(openedMs).toISOString(),
      closedAt: new Date(closedMs).toISOString(),
      // F6: Benchmark-only synthetic trades have no detailed grade fixture; keep navigation
      // and document presentation internally consistent as ungraded (never fabricate a grade).
      graded: false,
      rating: null,
    };
    trades.push(row);

    if (seq === lateTarget || seq === 250) {
      syntheticNotes.push({
        id: `00000000-0000-4000-c000-${String(seq).padStart(12, "0")}`,
        folderId: LAB_NB_FOLDERS[0]!.id,
        tradeId: syntheticId,
        sessionId: null,
        title: "",
        text: `Synthetic fixture entry #${seq} · benchmark needle`,
        favorite: false,
        trashedAt: null,
        updatedAt: new Date(closedMs).toISOString(),
        rev: 1,
      });
    }
  }

  return {
    ...LAB_NOTEBOOK,
    trades,
    tradesCapped: count === 20000,
    notes: syntheticNotes,
  };
}
