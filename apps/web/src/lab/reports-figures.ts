/**
 * The Reports figures on the fixture month (Phase 5C): the same `reportsFigures` and
 * `tagReportFigures` the live pages run, on the fixture trades in the core analytics shape and their
 * fills. Nothing is read.
 */
import { reportsFigures, tagReportFigures, type ReportsFigures, type RepTagReport } from "@/lib/reports/figures";
import { modelsReport, type ModelReportLine } from "@/lib/reports/models";
import { fixtureTagDescription } from "./fixture-tags";
import { STARTING_BALANCE } from "./fixtures";
import { gradedTrades, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { dayStats, labTradeOf, realisedTradeOf, TAG_CATEGORIES } from "./reports-data";
import { MODEL_ID } from "./trade-page-data";
import { TRADE_ROWS } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";

const LAB_TRADES = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
/** The fixture's own balance before each trade (the ledger's role on the live page). */
const balanceBefore = new Map(LAB_TRADES.map((t) => [t.closedAt.getTime(), t.row.fixture.balanceAfter - t.row.fixture.net]));

export const LAB_REPORTS: ReportsFigures = reportsFigures({
  trades: LAB_TRADES,
  fills: new Map(LAB_TRADES.map((t) => [t.id, realisedTradeOf(t.row)])),
  openingBalance: STARTING_BALANCE,
  dayStartBalance: (firstClose) => balanceBefore.get(firstClose.getTime()) ?? null,
  dailyStopPct: LAB_SETTINGS.risk.dailyStopPct,
  loggedDays: dayStats().loggedDays,
  breakevenR: 0.1,
});

/** The base for % on the lab (the FTMO account's starting balance). */
export const LAB_START_BALANCE = STARTING_BALANCE;

const MODEL_NAME = new Map(Object.entries(MODEL_ID).map(([name, id]) => [id, name]));

/** A tag report on the fixture month; undefined for an unknown category. */
export function labTagReport(categoryId: string): RepTagReport | undefined {
  const category = TAG_CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return undefined;
  return tagReportFigures(
    LAB_TRADES,
    { id: category.id, label: category.label, mistakes: category.id === "mistakes", labelOf: category.id === "model" ? (v) => MODEL_NAME.get(v) ?? v : undefined },
    0.1,
  );
}

/* ------------------------------------------------------------ Models report ------------------------------------------------------------ */


/** The Models report on the fixture month: each fixture model's trades and its graded snapshots. */
export const LAB_MODELS_REPORT: readonly ModelReportLine[] = modelsReport(
  (Object.keys(TEMPLATE_OF_FIXTURE) as (keyof typeof TEMPLATE_OF_FIXTURE)[]).map((name) => ({
    id: TEMPLATE_OF_FIXTURE[name],
    name,
    trades: LAB_TRADES.filter((t) => t.model === name),
    graded: gradedTrades(TEMPLATE_OF_FIXTURE[name]),
  })),
  0.1,
);

/** Every fixture tag's description, by `category:value`, for the tag report's chips. */
export const LAB_TAG_DESCRIPTIONS: Readonly<Record<string, string>> = Object.fromEntries(
  TAG_CATEGORIES.flatMap((c) =>
    [...new Set(LAB_TRADES.flatMap((t) => t.tags.filter((x) => x.category === c.id).map((x) => x.value)))].flatMap((v) => {
      const d = fixtureTagDescription(c.id, v);
      return d ? [[`${c.id}:${v}`, d] as const] : [];
    }),
  ),
);
