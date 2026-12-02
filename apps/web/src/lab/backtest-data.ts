/**
 * Phase 6A lab data: a sample SLQ backtest (`docs/design/fixtures.md` "Backtest"), with no database.
 *
 * - Model: the SLQ template. **Version 1** = the template; on 18 Nov one sample rewording ("No early
 *   exit.") keeps its cohort (Q177); on 20 Nov one sample edit archives "Limit order." and starts a
 *   new one (version 2, the model's current rules). Both are labelled "Sample" on screen.
 * - Backtest: session "SLQ London · Jan 2026" (20 trades, graded 10–19 Nov on version 1) and
 *   session "SLQ London · Mar 2026" (12 rule-following trades graded 23 Nov–1 Dec on version 2,
 *   2 discretionary, 1 not graded yet).
 * - Live: 5 trades (2–6 Nov) graded on version 1, and 12 (16 Nov–1 Dec) graded on version 2.
 *
 * Every trade's R is net of costs, as typed in fixtures.md; the figures go through the 6A core
 * (`cohorts`, `sequenceCurve`, `adherenceDrift`) and core `reportStats`, and `backtest-data.test.ts`
 * checks them against fixtures.md.
 */

import {
  adherenceDrift,
  cohorts,
  currentCohort,
  deriveEntry,
  MODEL_TEMPLATES,
  quickEntryForm,
  reportStats,
  ruleHash,
  sequenceCurve,
  snapshotOf,
  templateInstrument,
  TRADING_TEMPLATE_LONDON_NY,
  type Cohort,
  type DriftRow,
  type GradeSnapshot,
  type QuickEntryRow,
  type RuleResults,
  type SequenceCurve,
  type StatTrade,
  type TradingModel,
} from "@chartemis/core";
import { disciplineOf } from "@/lib/grading/figures";
import { tagValue } from "./grading-lab";

// ---------------------------------------------------------------- the model and its two rule sets

const SLQ = MODEL_TEMPLATES.find((m) => m.key === "slq")! as TradingModel;

const withRule = (model: TradingModel, ruleId: string, change: (r: TradingModel["groups"][number]["rules"][number]) => TradingModel["groups"][number]["rules"][number]): TradingModel => ({
  ...model,
  groups: model.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.id === ruleId ? change(r) : r)) })),
});

/** The rule the sample edit archives on 20 Nov. */
export const ARCHIVED_RULE_ID = "slq.s4.limit-order";
/** The rule the sample rewording changes on 18 Nov (its id stays, so its history does too, Q-D). */
export const REWORDED_RULE_ID = "slq.s5.no-early-exit";
export const REWORDED_TEXT = "No early exit: the trade runs to its target or its stop.";

/** Version 1: the template as it was set up. */
export const RULES_V1: TradingModel = SLQ;
/** Version 1, reworded on 18 Nov: the same structure, so the same cohort. */
export const RULES_V1_REWORDED: TradingModel = withRule(SLQ, REWORDED_RULE_ID, (r) => ({ ...r, text: REWORDED_TEXT }));
/** Version 2 (current): "Limit order." archived on 20 Nov. */
export const RULES_V2: TradingModel = withRule(RULES_V1_REWORDED, ARCHIVED_RULE_ID, (r) => ({ ...r, archived: true }));
/** The model's rules now, for the drift's "no longer in the model" mark (Q-D). */
export const CURRENT_RULE_IDS: ReadonlySet<string> = new Set(RULES_V2.groups.filter((g) => !g.archived).flatMap((g) => g.rules.filter((r) => !r.archived).map((r) => r.id)));

// ---------------------------------------------------------------- trades

export type BtSide = "backtest" | "live";
export type BtSessionId = "jan" | "mar";

export interface BtTrade {
  readonly id: string;
  readonly side: BtSide;
  readonly session: BtSessionId | null;
  /** Its number within its session (backtest) or its set (live), from 1. */
  readonly n: number;
  readonly symbol: string;
  readonly direction: "long" | "short";
  /** ISO instants: for a backtest trade, the replayed market times. */
  readonly openedAt: string;
  readonly closedAt: string;
  /** Net R after costs. */
  readonly r: number;
  readonly snapshot: GradeSnapshot | null;
}

interface Spec {
  readonly prefix: string;
  readonly side: BtSide;
  readonly session: BtSessionId | null;
  readonly rs: readonly number[];
  /** Trade number → the rules it missed. */
  readonly misses?: Readonly<Record<number, readonly string[]>>;
  /** Trade number → the rule set it was graded on (default `model`). */
  readonly modelOf?: (n: number) => TradingModel;
  readonly model: TradingModel;
  readonly discretionary?: readonly number[];
  readonly ungraded?: readonly number[];
  /** First market day (UTC, a weekday) and first grading day. */
  readonly marketFrom: string;
  readonly gradedFrom: string;
  readonly symbolOf?: (n: number) => string;
}

const DAY = 86_400_000;
/** The n-th weekday from `from` (n = 1 is `from` itself). */
function weekday(from: string, n: number): Date {
  let d = new Date(`${from}T00:00:00Z`);
  for (let left = n - 1; left > 0; ) {
    d = new Date(d.getTime() + DAY);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) left--;
  }
  return d;
}

const outcomeOf = (r: number) => (r > 0.1 ? "winner" : r < -0.1 ? "loser" : "breakeven");

function build(spec: Spec): BtTrade[] {
  return spec.rs.map((r, i) => {
    const n = i + 1;
    const day = weekday(spec.marketFrom, n);
    // London open: 08:15 to 10:40 market time (UTC in Jan–Mar and Nov).
    const openedAt = new Date(day.getTime() + (8 * 60 + 15) * 60_000).toISOString();
    const closedAt = new Date(day.getTime() + (10 * 60 + 40) * 60_000).toISOString();
    const model = spec.modelOf?.(n) ?? spec.model;
    const missed = new Set(spec.misses?.[n] ?? []);
    const results: RuleResults = Object.fromEntries(model.groups.flatMap((g) => g.rules.filter((x) => x.kind !== "info").map((x) => [x.id, missed.has(x.id) ? "missed" : "met"])));
    const graded = !spec.ungraded?.includes(n);
    // Backtest: graded on the study days; live: the evening of the close, never before gradedFrom.
    const studied = weekday(spec.gradedFrom, spec.side === "backtest" ? Math.ceil(n / 2) : 1).getTime() + (18 * 60 + n) * 60_000;
    const gradedAt = new Date(spec.side === "backtest" ? studied : Math.max(studied, new Date(closedAt).getTime() + 8 * 3_600_000)).toISOString();
    return {
      id: `${spec.prefix}-${String(n).padStart(2, "0")}`,
      side: spec.side,
      session: spec.session,
      n,
      symbol: spec.symbolOf?.(n) ?? "EUR/USD",
      direction: n % 3 === 0 ? "short" : "long",
      openedAt,
      closedAt,
      r,
      snapshot: graded
        ? snapshotOf({
            model,
            results,
            outcome: outcomeOf(r),
            discretionary: spec.discretionary?.includes(n) ?? false,
            gradedAt,
            riskCapPct: spec.discretionary?.includes(n) ? 0.5 : 1,
            riskPct: spec.discretionary?.includes(n) ? 0.5 : 1,
            r,
            tagValue,
          })
        : null,
    };
  });
}

const W = "slq.s1.window";
const EXIT = REWORDED_RULE_ID;
const DXY = "slq.s2.dxy-confirmed";
const FVG = "slq.s3.entry-fvg-ob";

/** Session "SLQ London · Jan 2026": 20 trades on version 1 (the last 6 graded after the rewording). */
export const SESSION_JAN: readonly BtTrade[] = build({
  prefix: "bt-a",
  side: "backtest",
  session: "jan",
  rs: [2.0, -1.05, 2.4, -1.05, 0.05, 3.1, -1.05, -1.05, 2.0, 1.5, -1.05, 0.0, 2.6, -1.05, -1.05, 1.8, -1.05, 2.2, -0.5, 1.2],
  misses: { 7: [ARCHIVED_RULE_ID], 11: [ARCHIVED_RULE_ID], 19: [EXIT] },
  model: RULES_V1,
  modelOf: (n) => (n > 14 ? RULES_V1_REWORDED : RULES_V1),
  marketFrom: "2026-01-05",
  gradedFrom: "2026-11-10",
});

/** Session "SLQ London · Mar 2026": 12 rule-following trades on version 2, 2 discretionary, 1 not graded yet. */
export const SESSION_MAR: readonly BtTrade[] = build({
  prefix: "bt-b",
  side: "backtest",
  session: "mar",
  rs: [1.9, -1.05, -1.05, 2.5, 0.08, -1.05, 3.0, -1.05, 1.4, -1.05, 2.1, -0.6, 1.2, -1.05, 0.9],
  misses: { 2: [FVG], 6: [FVG], 12: [EXIT] },
  model: RULES_V2,
  discretionary: [13, 14],
  ungraded: [15],
  marketFrom: "2026-03-02",
  gradedFrom: "2026-11-23",
});

/** Live trades on version 1 (5), then on version 2 (12). */
export const LIVE_V1: readonly BtTrade[] = build({
  prefix: "live-a",
  side: "live",
  session: null,
  rs: [2.1, -1.05, 1.7, -1.05, 0.06],
  misses: { 2: [ARCHIVED_RULE_ID] },
  model: RULES_V1,
  marketFrom: "2026-11-02",
  gradedFrom: "2026-11-02",
});
export const LIVE_V2: readonly BtTrade[] = build({
  prefix: "live-b",
  side: "live",
  session: null,
  rs: [1.8, -1.05, -1.05, -1.05, 2.2, 0.04, -1.05, 1.6, -1.05, 2.4, -1.05, -0.7],
  misses: { 2: [W], 3: [EXIT], 4: [W], 6: [EXIT], 7: [DXY], 8: [EXIT], 11: [FVG], 12: [EXIT] },
  model: RULES_V2,
  marketFrom: "2026-11-16",
  gradedFrom: "2026-11-20",
});

export const BACKTEST_TRADES: readonly BtTrade[] = [...SESSION_JAN, ...SESSION_MAR];
export const LIVE_TRADES: readonly BtTrade[] = [...LIVE_V1, ...LIVE_V2];

export const HASH_V1 = ruleHash(SESSION_JAN[0]!.snapshot!);
export const HASH_V2 = ruleHash(SESSION_MAR[0]!.snapshot!);

// ---------------------------------------------------------------- figures

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
export const dateLabel = (iso: string) => DATE.format(new Date(iso));

/** A trade as core stats read it: R only (a backtest balance is notional), $100 risk for the shape. */
const statOf = (t: BtTrade, frictionR = 0): StatTrade => ({
  r: t.r - frictionR,
  risk: 100,
  net: (t.r - frictionR) * 100,
  gross: (t.r - frictionR) * 100,
  commission: 0,
  swap: 0,
  lots: 0.5,
  pips: 0,
  direction: t.direction,
  openedAt: new Date(t.openedAt),
  closedAt: new Date(t.closedAt),
});

export interface BtFigures {
  readonly trades: number;
  readonly netR: number;
  readonly expectancyR: number | null;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly avgWinR: number | null;
  readonly avgLossR: number | null;
  readonly maxDrawdownR: number;
  readonly discipline: number | null;
}

/** A set's figures in R, after an optional friction per trade (Q178). */
export function figuresOf(trades: readonly BtTrade[], frictionR = 0): BtFigures {
  const ordered = [...trades].sort((a, b) => a.openedAt.localeCompare(b.openedAt) || a.id.localeCompare(b.id));
  const s = reportStats(ordered.map((t) => statOf(t, frictionR)));
  const curve = sequenceCurve(ordered.map((t) => ({ id: t.id, openedAt: t.openedAt, closedAt: t.closedAt, r: t.r })), frictionR);
  const graded = trades.flatMap((t) => (t.snapshot ? [{ snapshot: t.snapshot }] : []));
  return {
    trades: s.trades,
    netR: s.net.r,
    expectancyR: s.expectancyR,
    winRatePct: s.winRatePct,
    profitFactor: s.profitFactor,
    wins: s.wins,
    breakevens: s.breakevens,
    losses: s.losses,
    avgWinR: s.avgWin?.r ?? null,
    avgLossR: s.avgLoss?.r ?? null,
    maxDrawdownR: curve.maxDrawdownR,
    discipline: disciplineOf(graded).score,
  };
}

const ruleFollowing = (t: BtTrade) => t.snapshot !== null && !t.snapshot.discretionary;

// ---------------------------------------------------------------- /lab/backtest

export interface BtSessionRow {
  readonly id: BtSessionId;
  readonly name: string;
  readonly model: string;
  readonly account: string;
  readonly studiedOn: string;
  readonly range: string;
  readonly trades: number;
  readonly toGrade: number;
  readonly discretionary: number;
  readonly goal: number;
  /** Over the session's rule-following graded trades. */
  readonly figures: BtFigures;
}

export const BT_ACCOUNT = "Backtest · SLQ";

export const BT_SESSIONS: readonly BtSessionRow[] = [
  { id: "mar", name: "SLQ London · Mar 2026", studiedOn: "23 Nov–1 Dec 2026", range: "2–20 Mar 2026", goal: 30, trades: SESSION_MAR },
  { id: "jan", name: "SLQ London · Jan 2026", studiedOn: "10–19 Nov 2026", range: "5–30 Jan 2026", goal: 20, trades: SESSION_JAN },
].map((s) => ({
  id: s.id as BtSessionId,
  name: s.name,
  model: "SLQ",
  account: BT_ACCOUNT,
  studiedOn: s.studiedOn,
  range: s.range,
  trades: s.trades.length,
  toGrade: s.trades.filter((t) => !t.snapshot).length,
  discretionary: s.trades.filter((t) => t.snapshot?.discretionary).length,
  goal: s.goal,
  figures: figuresOf(s.trades.filter(ruleFollowing)),
}));

export interface BtCohortCard {
  readonly key: string;
  readonly hash: string;
  readonly label: string;
  /** The day the first trade in it was graded. */
  readonly since: string;
  readonly current: boolean;
  readonly figures: BtFigures;
  /** The change that started this cohort, in words (sample). */
  readonly note: string;
}

const BT_COHORTS = cohorts(BACKTEST_TRADES);
const LIVE_COHORTS = cohorts(LIVE_TRADES);

const cohortLabel = (c: Cohort<BtTrade>) => `Rules as of ${dateLabel(c.firstGradedAt)} · ${c.trades.length} trades`;

export const BT_COHORT_CARDS: readonly BtCohortCard[] = BT_COHORTS.cohorts.map((c) => ({
  key: c.key,
  hash: c.hash,
  label: cohortLabel(c),
  since: dateLabel(c.firstGradedAt),
  current: currentCohort(BT_COHORTS, "slq")?.key === c.key,
  figures: figuresOf(c.trades),
  note: c.hash === HASH_V2 ? "After the sample edit of 20 Nov: “Limit order.” archived." : "The first rule set, including the sample rewording of 18 Nov (a rewording keeps the set).",
}));

export const BT_DISCRETIONARY = { trades: BT_COHORTS.discretionary.length, netR: BT_COHORTS.discretionary.reduce((a, t) => a + t.r, 0) };
export const BT_NOT_GRADED = BT_COHORTS.notGraded.length;

// ---------------------------------------------------------------- /lab/backtest/session

export const WORKBENCH_SESSION = BT_SESSIONS[0]!;
export const WORKBENCH_TRADES: readonly BtTrade[] = SESSION_MAR;

/** The entry row's starting values: the replay clock carries on from the last trade's market date. */
export const WORKBENCH_ROW: QuickEntryRow = {
  openTime: "2026-03-23T08:20",
  closeTime: "2026-03-23T10:05",
  direction: "long",
  entry: 1.0862,
  stop: 1.0848,
  target: 1.089,
  exit: 1.089,
};
export const WORKBENCH_SESSION_SIZING = { riskPct: 1, commissionPerLot: 5 } as const;
export const WORKBENCH_BALANCE = 100_000;

/** The entry row's preview, through core quick entry and `deriveEntry` (R after costs). */
/** The workbench's instrument and settings: the London/NY FX template (lab only). */
export const WORKBENCH_INSTRUMENT = templateInstrument("EURUSD");
export const WORKBENCH_SETTINGS = TRADING_TEMPLATE_LONDON_NY;

export function workbenchPreview(row: QuickEntryRow, balance: number | null = WORKBENCH_BALANCE) {
  const q = quickEntryForm(row, WORKBENCH_SESSION_SIZING, { instrument: templateInstrument("EURUSD"), accountCurrency: "USD", balance });
  const derived = q.form ? deriveEntry(q.form, { accountCurrency: "USD", settings: TRADING_TEMPLATE_LONDON_NY }) : null;
  return { ...q, derived };
}

// ---------------------------------------------------------------- /lab/backtest/compare

export type BacktestPick = "current" | "earlier";
export type LivePick = "same" | "all";

export interface ComparePoint {
  readonly n: number;
  readonly backtest: number | null;
  readonly backtestRaw: number | null;
  readonly live: number | null;
  readonly backtestDd: number | null;
  readonly liveDd: number | null;
}

export interface CompareView {
  readonly backtestLabel: string;
  readonly liveLabel: string;
  readonly frictionR: number;
  /** Set when the URL asked for friction outside 0–1R, so the page says what it used instead. */
  readonly frictionNote: string | null;
  readonly backtest: BtFigures;
  readonly live: BtFigures;
  readonly points: readonly ComparePoint[];
  readonly backtestCurve: SequenceCurve;
  readonly liveCurve: SequenceCurve;
  readonly drift: readonly DriftRow[];
  readonly smallSample: boolean;
  readonly cohortOptions: readonly { value: BacktestPick; label: string }[];
}

const seq = (ts: readonly BtTrade[]) => ts.map((t) => ({ id: t.id, openedAt: t.openedAt, closedAt: t.closedAt, r: t.r }));

/** Reads the URL's choices: `bt` (current | earlier), `live` (same | all) and `friction` (R per trade, ≥ 0). */
export function compareView(params: { bt?: string; live?: string; friction?: string }): CompareView {
  const pick: BacktestPick = params.bt === "earlier" ? "earlier" : "current";
  const livePick: LivePick = params.live === "all" ? "all" : "same";
  const f = Number(params.friction ?? 0);
  const frictionR = Number.isFinite(f) && f >= 0 && f <= 1 ? f : 0;

  const current = currentCohort(BT_COHORTS, "slq")!;
  const cohort = pick === "current" ? current : BT_COHORTS.cohorts.find((c) => c.key !== current.key)!;
  const liveSame = LIVE_COHORTS.cohorts.find((c) => c.hash === cohort.hash)?.trades ?? [];
  const liveAll = LIVE_COHORTS.cohorts.flatMap((c) => c.trades);
  const live = livePick === "same" ? liveSame : liveAll;
  const backtest = cohort.trades;

  const bCurve = sequenceCurve(seq(backtest), frictionR);
  const bRaw = sequenceCurve(seq(backtest));
  const lCurve = sequenceCurve(seq(live));
  const n = Math.max(bCurve.points.length, lCurve.points.length);
  const points: ComparePoint[] = [{ n: 0, backtest: 0, backtestRaw: 0, live: 0, backtestDd: 0, liveDd: 0 }];
  for (let i = 0; i < n; i++)
    points.push({
      n: i + 1,
      backtest: bCurve.points[i]?.cumR ?? null,
      backtestRaw: bRaw.points[i]?.cumR ?? null,
      live: lCurve.points[i]?.cumR ?? null,
      backtestDd: bCurve.points[i]?.drawdownR ?? null,
      liveDd: lCurve.points[i]?.drawdownR ?? null,
    });

  return {
    backtestLabel: `Backtest · ${cohortLabel(cohort)}`,
    liveLabel: livePick === "same" ? `Live · same rules · ${live.length} trades` : `Live · all trades on SLQ · ${live.length} trades`,
    frictionR,
    frictionNote: params.friction !== undefined && frictionR !== f ? `Friction ${params.friction} is outside 0–1R per trade, so 0R is used.` : null,
    backtest: figuresOf(backtest, frictionR),
    live: figuresOf(live),
    points,
    backtestCurve: bCurve,
    liveCurve: lCurve,
    drift: adherenceDrift(
      live.flatMap((t) => (t.snapshot ? [{ snapshot: t.snapshot }] : [])),
      backtest.flatMap((t) => (t.snapshot ? [{ snapshot: t.snapshot }] : [])),
      CURRENT_RULE_IDS,
    ),
    smallSample: backtest.length < 30 || live.length < 30,
    cohortOptions: BT_COHORTS.cohorts.map((c) => ({ value: c.key === current.key ? "current" : "earlier", label: `${cohortLabel(c)}${c.key === current.key ? " · current" : ""}` })),
  };
}
