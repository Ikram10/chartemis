import { adherenceDrift, cohorts, currentCohort, meanDiffRange, processTally, sequenceCurve, type Cohort, type DriftRow, type ProcessCell, type ProcessOutcome, type Range, type SequenceCurve } from "@chartemis/core";
import { letterOfSnapshot } from "@/lib/grading/view";
import { figuresOf, RANGE_MIN_TRADES, type BacktestTrade, type BtFigures } from "./figures";
import { gapBreakdown, type GapBreakdown } from "./gap";

/**
 * Live vs Backtest (Phase 6C-ii), shared by the lab and the app. Pure; no database.
 *
 * - Pick a model. The backtest side is one of its rule sets (cohorts by `rule_hash`, Q177): the
 *   **active** set (present rules, Q193) by default, else the newest graded.
 * - The live side is the model's live trades on the same rule set by default (Q180), or every live
 *   trade on the model, or any one of its live rule sets.
 * - Curves by trade number (guardrail 2), the backtest line after friction in R per trade (Q178), with
 *   the raw line kept; adherence drift per rule, Δ = live − backtest, retired rules marked (Q-D).
 *
 * Callers pass only rule-following trades' sides: discretionary, missed and sample trades are left
 * out by `cohorts` (Q186, Q140) or before. The URL is `?model=&cohort=&live=&friction=`.
 */

export interface ComparePoint {
  readonly n: number;
  readonly backtest: number | null;
  readonly backtestRaw: number | null;
  readonly live: number | null;
  readonly backtestDd: number | null;
  readonly liveDd: number | null;
}

export interface CompareOption {
  readonly value: string;
  readonly label: string;
}

export interface CompareView {
  /** The model compared; null with no rule-following graded backtest trade at all. */
  readonly modelId: string | null;
  readonly modelName: string;
  /** The backtest set's hash and the live side's value ("same", "all" or a hash), as the selects show them. */
  readonly cohortValue: string;
  readonly liveValue: string;
  readonly backtestLabel: string;
  readonly liveLabel: string;
  readonly frictionR: number;
  /** Set when the URL asked for friction outside 0–1R, so the page says what it used instead. */
  readonly frictionNote: string | null;
  /** Set when the URL named a model or rule set that isn't here: the page says which it shows instead. */
  readonly missingNote: string | null;
  readonly backtest: BtFigures;
  readonly live: BtFigures;
  readonly points: readonly ComparePoint[];
  readonly backtestCurve: SequenceCurve;
  readonly liveCurve: SequenceCurve;
  /**
   * Net R over the first N trades with R on each side (N = the smaller count), live − backtest: a
   * difference of totals over unequal counts would mostly measure the counts (ux-reviewer, 4 Dec).
   */
  readonly firstN: { readonly n: number; readonly deltaR: number } | null;
  readonly drift: readonly DriftRow[];
  /** Each side's graded trades as process vs outcome (Ikram, 11 Dec 2026). */
  readonly process: { readonly live: ProcessSide; readonly backtest: ProcessSide };
  /** Why live expectancy differs from the backtest's, step by step (audit P1-1); null with no R on a side. */
  readonly gap: GapBreakdown | null;
  /**
   * The likely range of live − backtest expectancy (audit P1-4; core `meanDiffRange`, 95%), backtest
   * after friction; null under 10 trades with R on either side, as the Stats tab's ranges.
   */
  readonly gapRange: Range | null;
  readonly smallSample: boolean;
  readonly modelOptions: readonly CompareOption[];
  readonly cohortOptions: readonly CompareOption[];
  readonly liveOptions: readonly CompareOption[];
}

export interface ProcessSide {
  readonly cells: Readonly<Record<ProcessOutcome, ProcessCell>>;
  /** Graded trades with R, not discretionary. */
  readonly graded: number;
  /** Kept their rules, % of `graded`; null with none graded. */
  readonly withinPct: number | null;
  /** Broke a rule and won, % of `graded` (profit the rules didn't earn); null with none graded. */
  readonly luckyPct: number | null;
}

/** A side's process vs outcome from each trade's stored grade (non-negotiable 3) and its result. */
export function processSide(trades: readonly BacktestTrade[]): ProcessSide {
  const { cells } = processTally(
    trades.map((t) => ({ letter: t.snapshot && !t.snapshot.discretionary ? letterOfSnapshot(t.snapshot, !!t.aPlus, t.r === null) : null, r: t.r, breakevenR: t.breakevenR })),
    0.1,
  );
  const graded = Object.values(cells).reduce((n, c) => n + c.trades, 0);
  const kept = cells["earned-win"].trades + cells["good-loss"].trades + cells["kept-breakeven"].trades;
  return { cells, graded, withinPct: graded ? (kept / graded) * 100 : null, luckyPct: graded ? (cells["lucky-win"].trades / graded) * 100 : null };
}

export interface CompareInput {
  /** Backtest trades in sessions; trades with no session (Q181) are left out, as on /backtest. */
  readonly backtest: readonly BacktestTrade[];
  readonly live: readonly BacktestTrade[];
  readonly models: readonly { readonly id: string; readonly name: string }[];
  /** Each model's present-rules hash (Q193); absent = unknown, the newest set stands in. */
  readonly presentHashes: ReadonlyMap<string, string>;
  /** Each model's present rule ids, for the drift's "no longer in the model" (Q-D); absent = none marked. */
  readonly presentRuleIds: ReadonlyMap<string, ReadonlySet<string>>;
  readonly timeZone: string;
}

export interface CompareParams {
  readonly model?: string;
  readonly cohort?: string;
  readonly live?: string;
  readonly friction?: string;
}

/** Fewer than this many trades on a side: "Small sample: differences may be noise." */
export const COMPARE_MIN_TRADES = 30;

type C = Cohort<BacktestTrade>;
const seq = (ts: readonly BacktestTrade[]) => ts.map((t) => ({ id: t.id, openedAt: t.openedAt, closedAt: t.closedAt, r: t.r }));
const tradesN = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
const snapshotsOf = (ts: readonly BacktestTrade[]) => ts.flatMap((t) => (t.snapshot ? [{ snapshot: t.snapshot }] : []));

export function compareView(input: CompareInput, params: CompareParams): CompareView {
  const bt = cohorts(input.backtest.filter((t) => t.session !== null));
  const lv = cohorts(input.live);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: input.timeZone });
  const at = (iso: string) => day.format(new Date(iso));
  const nameOf = (modelId: string) => input.models.find((m) => m.id === modelId)?.name ?? bt.cohorts.find((c) => c.modelId === modelId)?.trades[0]?.snapshot?.model.name ?? "Model";
  const activeOf = (all: typeof bt, modelId: string): C | null => {
    const hash = input.presentHashes.get(modelId);
    return hash === undefined ? currentCohort(all, modelId) : (all.cohorts.find((c) => c.modelId === modelId && c.hash === hash) ?? currentCohort(all, modelId));
  };
  const isPresent = (c: C) => input.presentHashes.get(c.modelId) === c.hash;
  /**
   * One name per rule set on every side and screen (ux-reviewer, 4 Dec): "Present rules", else the
   * day it was first graded in a backtest (as on /backtest), else in live trades.
   */
  const setName = (modelId: string, hash: string) => {
    if (input.presentHashes.get(modelId) === hash) return "Present rules";
    const first = bt.cohorts.find((c) => c.modelId === modelId && c.hash === hash) ?? lv.cohorts.find((c) => c.modelId === modelId && c.hash === hash);
    return first ? `Rules as of ${at(first.firstGradedAt)}` : "Rules";
  };
  const setLabel = (c: C) => `${setName(c.modelId, c.hash)} · ${tradesN(c.trades.length)}`;

  // Models with a backtest rule set, in the order first graded; the default is the one graded most recently.
  const firstOf = new Map<string, number>();
  for (const c of bt.cohorts) firstOf.set(c.modelId, Math.min(firstOf.get(c.modelId) ?? Infinity, Date.parse(c.firstGradedAt)));
  const modelIds = [...firstOf.keys()].sort((a, b) => firstOf.get(a)! - firstOf.get(b)! || a.localeCompare(b));
  const lead = bt.cohorts.reduce<C | null>((b, c) => (!b || Date.parse(c.lastGradedAt) > Date.parse(b.lastGradedAt) ? c : b), null)?.modelId ?? null;
  const modelOk = params.model !== undefined && modelIds.includes(params.model);
  // A link with a rule set and no model (an old bookmark) finds the set's model by its hash.
  const byHash = params.model === undefined && params.cohort ? bt.cohorts.find((c) => c.hash === params.cohort)?.modelId : undefined;
  const modelId = modelOk ? params.model! : (byHash ?? lead);

  const ownSets = modelId ? bt.cohorts.filter((c) => c.modelId === modelId).sort((a, b) => Date.parse(b.firstGradedAt) - Date.parse(a.firstGradedAt)) : [];
  const asked = modelId ? ownSets.find((c) => c.hash === params.cohort) : undefined;
  const cohort = asked ?? (modelId ? activeOf(bt, modelId) : null);
  // Q193: the present rules are known but nothing is graded on them in a backtest yet.
  const presentUnbacked = Boolean(modelId && !asked && cohort && input.presentHashes.has(modelId) && !isPresent(cohort));

  const liveSets = modelId ? lv.cohorts.filter((c) => c.modelId === modelId).sort((a, b) => Date.parse(b.firstGradedAt) - Date.parse(a.firstGradedAt)) : [];
  const liveAsked = params.live === "all" ? "all" : liveSets.find((c) => c.hash === params.live)?.hash;
  const liveValue = liveAsked ?? "same";
  const live: readonly BacktestTrade[] =
    liveValue === "all" ? liveSets.flatMap((c) => c.trades) : liveValue === "same" ? (liveSets.find((c) => c.hash === cohort?.hash)?.trades ?? []) : liveSets.find((c) => c.hash === liveValue)!.trades;

  const missing: string[] = [];
  if (params.model !== undefined && !modelOk) missing.push(lead ? `That model has no graded backtest trades, so ${nameOf(lead)} is shown.` : "That model has no graded backtest trades.");
  else if (params.cohort !== undefined && !asked && cohort) missing.push(`That rule set isn't in your backtests; showing ${setName(cohort.modelId, cohort.hash).toLowerCase().replace(/^rules as of/, "the rules as of")}.`);
  if (presentUnbacked) missing.push(`No backtest trades graded on your present ${nameOf(modelId!)} rules yet, so the newest set graded is shown.`);
  if (params.live !== undefined && params.live !== "same" && !liveAsked) missing.push("That live rule set isn't here, so live trades on the same rules are shown.");

  const f = Number(params.friction ?? 0);
  const frictionR = Number.isFinite(f) && f >= 0 && f <= 1 ? f : 0;
  const backtest = cohort?.trades ?? [];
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

  const name = modelId ? nameOf(modelId) : "Model";
  // Rules of an unknown model: every rule graded counts as present, so none is marked retired.
  const present = (modelId && input.presentRuleIds.get(modelId)) || new Set([...backtest, ...live].flatMap((t) => t.snapshot?.groups.flatMap((g) => g.rules.map((r) => r.id)) ?? []));
  const drift = adherenceDrift(snapshotsOf(live), snapshotsOf(backtest), present);
  const liveFigures = figuresOf(live);
  return {
    modelId,
    modelName: name,
    cohortValue: cohort?.hash ?? "",
    liveValue,
    backtestLabel: cohort ? `Backtest · ${setLabel(cohort)}` : "Backtest · no rule set graded yet",
    liveLabel:
      liveValue === "all"
        ? `Live · all trades on ${name} · ${tradesN(live.length)}`
        : liveValue === "same"
          ? `Live · same rules · ${tradesN(live.length)}`
          : `Live · ${setName(modelId!, liveValue)} · ${tradesN(live.length)}`,
    frictionR,
    frictionNote: params.friction !== undefined && frictionR !== f ? `Friction ${params.friction} is outside 0–1R per trade, so 0R is used.` : null,
    missingNote: missing.length ? missing.join(" ") : null,
    backtest: figuresOf(backtest, frictionR),
    live: liveFigures,
    points,
    backtestCurve: bCurve,
    liveCurve: lCurve,
    firstN: firstN(lCurve, bCurve),
    drift,
    process: { live: processSide(live), backtest: processSide(backtest) },
    gapRange: gapRangeOf(live, backtest, frictionR),
    gap: gapBreakdown({ backtest, backtestRawR: figuresOf(backtest).expectancyR, liveR: liveFigures.expectancyR, frictionR, drift }),
    // Only trades with an R feed the figures, so only they count toward the sample.
    smallSample: bCurve.withR < COMPARE_MIN_TRADES || lCurve.withR < COMPARE_MIN_TRADES,
    modelOptions: modelIds.map((id) => ({ value: id, label: nameOf(id) })),
    cohortOptions: ownSets.map((c) => ({ value: c.hash, label: setLabel(c) })),
    liveOptions: [
      { value: "same", label: "Live trades on the same rules" },
      { value: "all", label: `All live trades on ${name}` },
      // The live set on the backtest side's rules is "same", so it isn't listed twice.
      ...liveSets.filter((c) => c.hash !== cohort?.hash).map((c) => ({ value: c.hash, label: `Live · ${setName(c.modelId, c.hash)} · ${tradesN(c.trades.length)}` })),
    ],
  };
}

function firstN(live: SequenceCurve, backtest: SequenceCurve): { n: number; deltaR: number } | null {
  const n = Math.min(live.points.length, backtest.points.length);
  return n ? { n, deltaR: live.points[n - 1]!.cumR - backtest.points[n - 1]!.cumR } : null;
}

/** Live − backtest expectancy, likely range (audit P1-4): from RANGE_MIN_TRADES trades with R a side. */
function gapRangeOf(live: readonly BacktestTrade[], backtest: readonly BacktestTrade[], frictionR: number): Range | null {
  const l = live.flatMap((t) => (t.r === null ? [] : [t.r]));
  const b = backtest.flatMap((t) => (t.r === null ? [] : [t.r - frictionR]));
  return l.length < RANGE_MIN_TRADES || b.length < RANGE_MIN_TRADES ? null : meanDiffRange(l, b);
}
