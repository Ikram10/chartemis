/**
 * Data for the Trade page lab screens (design-direction §2.4): the fixture month's trades plus
 * the 12 Oct data-integrity trade from fixtures.md. Everything is derived from prices, lots and
 * costs through packages/core, the same way the month is built; nothing here is a new rule.
 */

import {
  checkExcursion,
  computeR,
  deriveSession,
  deriveWindow,
  isBreakeven,
  TZ_UK,
  zonedWallTimeToUtc,
  type ExcursionIssue,
  type RResult,
} from "@chartemis/core";
import type { StarGrade } from "@/components/star-rating";
import type { Amount } from "@/lib/view-mode";
import { passMarkOf, sectionGrades, type FixtureAutoFail } from "./fixture-review";
import { FIXTURE_TRADES, MODEL_VERSION_ID, type FixtureModel, type FixturePair, type FixtureTrade } from "./fixtures";
import { gradesFor } from "./system-data";
import { LAB_PIP_SIZE, LAB_SETTINGS, labPipValue } from "./trading-settings";

const PIP = LAB_PIP_SIZE;

/** The Model tag value of each fixture model, as fixtures.md's "Tags" table writes it. */
export const MODEL_ID: Readonly<Record<FixtureModel, string>> = { SLQ: "slq", "Traditional SMC": "smc", "SMC 2.0": "smc 2.0" };

/** One tag on a fixture trade, by the fixture screens' category ids (`lab/fixture-tags.ts`). */
export interface TradeTag {
  readonly category: string;
  readonly value: string;
}

/** fixtures.md "Tags" table, one row per trade (approved by Ikram, 17–18 Nov 2026). */
interface TagRow {
  readonly context?: readonly string[];
  readonly trend?: string;
  readonly poi?: string;
  readonly pd?: string;
  readonly news: string;
  readonly mistakes?: readonly string[];
}

export const FIXTURE_TAGS: Record<string, TagRow> = {
  "2 Nov": { context: ["counter trend"], news: "no news", mistakes: ["pre-target exit"] },
  "3 Nov": { context: ["pro trend"], news: "no news", mistakes: ["market chased"] },
  "5 Nov": { trend: "confirmed reversal", poi: "strong", pd: "discount", news: "no news" },
  "6 Nov": { trend: "trending", poi: "strong", pd: "discount", news: "no news" },
  "9 Nov": { context: ["counter trend", "pd swept"], news: "no news" },
  "11 Nov": { context: ["pro trend"], news: "no news", mistakes: ["premature breakeven"] },
  "12 Nov": { trend: "trending", poi: "strong", pd: "premium", news: "no news", mistakes: ["entry can be refined"] },
  "13 Nov": { trend: "trending", poi: "strong", pd: "premium", news: "no news" },
  "16 Nov": { context: ["counter trend"], news: "no news", mistakes: ["no dxy confirmation"] },
  "17 Nov": { trend: "trending", poi: "strong", pd: "discount", news: "no news" },
  "18 Nov": { trend: "trending", poi: "strong", pd: "discount", news: "no news" },
  "19 Nov": { context: ["pro trend"], news: "no news" },
  // 12 Oct (Ikram, 18 Nov 2026): SLQ, pro trend, no pd swept. News from his TradeZella tags.
  "12 Oct": { context: ["pro trend"], news: "no news" },
};

export interface Execution {
  readonly time: string;
  readonly side: "Buy" | "Sell";
  readonly price: number;
  readonly lots: number;
  /** Realised gross P&L of a closing fill; null for the opening fill. */
  readonly gross: number | null;
  readonly label: string;
}

/** A point of the running P&L that is known from the fills alone. */
export interface RunningPoint {
  readonly time: string;
  readonly label: string;
  /** Open plus realised P&L at this moment, net of the round-turn commission. */
  readonly usd: number;
  /** Gross pips at this moment, lot-weighted. */
  readonly pips: number;
}

export interface TradePageData {
  readonly slug: string;
  readonly day: string;
  readonly dateLabel: string;
  readonly pair: FixturePair;
  readonly direction: "Long" | "Short";
  readonly model: FixtureModel;
  readonly setup: string;
  readonly window: string;
  readonly session: string | null;
  readonly openTime: string;
  readonly closeTime: string;
  readonly entry: number;
  readonly avgExit: number;
  /** The stop and target fields as stored on the trade (the one source of truth, §3). */
  readonly stopField: number | null;
  readonly targetField: number;
  readonly lots: number;
  readonly pipValuePerLot: number;
  readonly gross: number;
  readonly commission: number;
  readonly swap: number;
  readonly net: number;
  /** Account balance before the trade; null for the 12 Oct trade, which is outside the fixture account. */
  readonly balanceBefore: number | null;
  /** Gross pips, lot-weighted. */
  readonly pips: number;
  readonly rResult: RResult;
  /** Planned reward in stop distances, gross; null without a usable stop. */
  readonly plannedR: number | null;
  readonly executions: readonly Execution[];
  readonly running: readonly RunningPoint[];
  /** MAE and MFE as prices, when known. The fixture month has none until price data (Phase 4). */
  readonly excursion: { readonly mae: number; readonly mfe: number; readonly issues: readonly ExcursionIssue[] } | null;
  readonly grades: readonly StarGrade[] | null;
  /** The model's pass mark, for the verdict (templates: 4 of 5 sections). */
  readonly passMark: number | null;
  readonly autoFail: FixtureAutoFail | null;
  /** The model version the review was graded on; null when unreviewed (reviews keep their version). */
  readonly versionId: string | null;
  readonly ruleBreak: boolean;
  readonly tags: readonly TradeTag[];
  /** Levels the review note gives that differ from the trade fields. Shown, never copied. */
  readonly noteLevels?: { readonly stop: number; readonly target: number };
  /** Not part of the fixture month (the 12 Oct trade). */
  readonly outsideMonth: boolean;
}

const cents = (n: number) => Math.round(n * 100) / 100;
const pairKey = (pair: FixturePair) => (pair === "EUR/USD" ? "EURUSD" : "USDCAD");
const pipValueOf = (pair: FixturePair, entry: number) => labPipValue(pairKey(pair), pair === "USD/CAD" ? entry : undefined);

export const slugOf = (day: string) => day.toLowerCase().replace(" ", "-");

function dateLabel(year: number, month: number, day: number) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

function tagsFor(day: string, model: FixtureModel, setup: string, window: string, session: string | null): TradeTag[] {
  const row = FIXTURE_TAGS[day];
  if (!row) throw new Error(`${day}: no tag row`);
  const tags: TradeTag[] = [{ category: "model", value: MODEL_ID[model] }, { category: "setups", value: setup }];
  for (const value of row.context ?? []) tags.push({ category: "setups", value });
  if (row.trend) tags.push({ category: "trend", value: row.trend });
  if (row.poi) tags.push({ category: "poi", value: row.poi });
  if (row.pd) tags.push({ category: "premiumDiscount", value: row.pd });
  tags.push({ category: "executionWindow", value: window });
  if (session) tags.push({ category: "session", value: session });
  tags.push({ category: "news", value: row.news });
  for (const value of row.mistakes ?? []) tags.push({ category: "mistakes", value });
  return tags;
}

/** Fills → running points: at each fill the price is known, so the whole position can be valued. */
function runningFrom(entry: number, direction: "Long" | "Short", lots: number, pipValue: number, commission: number, open: string, exits: readonly { price: number; lots: number; time: string; label: string }[]): RunningPoint[] {
  const sign = direction === "Long" ? 1 : -1;
  const points: RunningPoint[] = [{ time: open, label: "Entry", usd: -commission, pips: 0 }];
  let realisedUsd = 0;
  let realisedPipLots = 0;
  let remaining = lots;
  for (const e of exits) {
    const move = (sign * (e.price - entry)) / PIP;
    realisedUsd += move * e.lots * pipValue;
    realisedPipLots += move * e.lots;
    remaining = cents(remaining - e.lots);
    // The lots still open are valued at this fill's price.
    const openUsd = move * remaining * pipValue;
    points.push({
      time: e.time,
      label: e.label,
      usd: cents(realisedUsd + openUsd - commission),
      pips: (realisedPipLots + move * remaining) / lots,
    });
  }
  return points;
}

function fromFixture(t: FixtureTrade): TradePageData {
  const [d] = t.day.split(" ");
  const day = Number(d);
  const pipValue = pipValueOf(t.pair, t.entry);
  const sign = t.direction === "Long" ? 1 : -1;
  const exitSide = t.direction === "Long" ? "Sell" : "Buy";
  const [h, m] = t.time.split(":").map(Number) as [number, number];
  const session = deriveSession(zonedWallTimeToUtc(2026, 11, day, h, m, TZ_UK), LAB_SETTINGS);
  const rResult = computeR({
    direction: t.direction === "Long" ? "long" : "short",
    entry: t.entry,
    stop: t.stop,
    lots: t.lots,
    pipSize: PIP,
    pipValuePerLot: pipValue,
    grossPnl: t.gross,
    commission: t.commission,
    swap: 0,
  });
  const exits = t.exits.map((e) => ({ price: e.price, lots: e.lots, time: e.time, label: e.kind }));
  return {
    slug: slugOf(t.day),
    day: t.day,
    dateLabel: dateLabel(2026, 11, day),
    pair: t.pair,
    direction: t.direction,
    model: t.model,
    setup: t.setup,
    window: t.window,
    session,
    openTime: t.time,
    closeTime: t.closedAt,
    entry: t.entry,
    avgExit: t.exits.reduce((s, e) => s + e.price * e.lots, 0) / t.lots,
    stopField: t.stop,
    targetField: t.target,
    lots: t.lots,
    pipValuePerLot: pipValue,
    gross: t.gross,
    commission: t.commission,
    swap: 0,
    net: t.net,
    balanceBefore: cents(t.balanceAfter - t.net),
    pips: t.pips,
    rResult,
    plannedR: Math.abs(t.target - t.entry) / Math.abs(t.entry - t.stop),
    executions: [
      { time: t.time, side: t.direction === "Long" ? "Buy" : "Sell", price: t.entry, lots: t.lots, gross: null, label: "Entry" },
      ...t.exits.map((e) => ({
        time: e.time,
        side: exitSide,
        price: e.price,
        lots: e.lots,
        gross: cents(((sign * (e.price - t.entry)) / PIP) * e.lots * pipValue),
        label: e.kind,
      })),
    ] as Execution[],
    running: runningFrom(t.entry, t.direction, t.lots, pipValue, t.commission, t.time, exits),
    excursion: null,
    grades: gradesFor(t),
    passMark: passMarkOf(t.model),
    autoFail: t.autoFail,
    versionId: t.versionId,
    ruleBreak: t.ruleBreak,
    tags: tagsFor(t.day, t.model, t.setup, t.window, session),
    outsideMonth: false,
  };
}

/**
 * fixtures.md "Data-integrity fixture": Ikram's 12 Oct 2026 trade as TradeZella stored it.
 * Ikram, 18 Nov 2026: the model is SLQ (`slq frankfurt sweep asia`, `pro trend`, no `pd swept`),
 * and TradeZella's times were two hours ahead, so the UK times are 07:17:05 → 07:30:44.
 * The stop field equals entry, so it is rejected and R is not shown (a No stop flag instead);
 * MFE 1.1195 is below the exit, so MAE / MFE get a data-quality flag.
 */
function oct12(): TradePageData {
  const entry = 1.12016;
  const exit = 1.12086;
  const lots = 16;
  const pipValue = pipValueOf("EUR/USD", entry);
  const commission = 80;
  const gross = cents(((exit - entry) / PIP) * lots * pipValue);
  const net = cents(gross - commission);
  const stopField = 1.12016;
  const excursion = checkExcursion({ direction: "long", entry, exit, mae: 1.1189, mfe: 1.1195 });
  const session = deriveSession(zonedWallTimeToUtc(2026, 10, 12, 7, 17, TZ_UK), LAB_SETTINGS);
  const window = deriveWindow(zonedWallTimeToUtc(2026, 10, 12, 7, 17, TZ_UK), LAB_SETTINGS)!;
  return {
    slug: "12-oct",
    day: "12 Oct",
    dateLabel: dateLabel(2026, 10, 12),
    pair: "EUR/USD",
    direction: "Long",
    model: "SLQ",
    setup: "slq frankfurt sweep asia",
    window,
    session,
    openTime: "07:17:05",
    closeTime: "07:30:44",
    entry,
    avgExit: exit,
    stopField,
    targetField: 1.12118,
    lots,
    pipValuePerLot: pipValue,
    gross,
    commission,
    swap: 0,
    net,
    balanceBefore: null,
    pips: (exit - entry) / PIP,
    rResult: computeR({ direction: "long", entry, stop: stopField, lots, pipSize: PIP, pipValuePerLot: pipValue, grossPnl: gross, commission, swap: 0 }),
    plannedR: null,
    executions: [
      { time: "07:17:05", side: "Buy", price: entry, lots, gross: null, label: "Entry" },
      { time: "07:30:44", side: "Sell", price: exit, lots, gross, label: "Exit" },
    ],
    running: runningFrom(entry, "Long", lots, pipValue, commission, "07:17:05", [{ price: exit, lots, time: "07:30:44", label: "Exit" }]),
    excursion: { mae: 1.1189, mfe: 1.1195, issues: excursion.ok ? [] : excursion.issues },
    grades: sectionGrades([]),
    passMark: passMarkOf("SLQ"),
    autoFail: null,
    versionId: MODEL_VERSION_ID.SLQ,
    ruleBreak: false,
    tags: tagsFor("12 Oct", "SLQ", "slq frankfurt sweep asia", window, session),
    noteLevels: { stop: 1.11979, target: 1.1209 },
    outsideMonth: true,
  };
}

/** Prev / next order: the 12 Oct trade, then the fixture month. */
export const TRADE_PAGES: readonly TradePageData[] = [oct12(), ...FIXTURE_TRADES.map(fromFixture)];

export function tradePage(slug: string): TradePageData | undefined {
  return TRADE_PAGES.find((t) => t.slug === slug);
}

/** A trade's result in each view-mode unit; null R when the trade has no usable stop. */
export function amountsOf(t: TradePageData): Amount & { readonly hasR: boolean } {
  const ok = t.rResult.kind === "ok";
  return { r: ok ? (t.rResult as Extract<RResult, { kind: "ok" }>).r : 0, usd: t.net, pips: t.pips, hasR: ok };
}

/** Trade risk in $ when the stop is usable. */
export const riskOf = (t: TradePageData) => (t.rResult.kind === "ok" ? t.rResult.risk : null);

/** Net ROI in % of the balance before the trade. */
export const netRoiPct = (t: TradePageData) => (t.balanceBefore === null ? null : (t.net / t.balanceBefore) * 100);

export const isBe = (t: TradePageData) => t.rResult.kind === "ok" && isBreakeven(t.rResult.r);
