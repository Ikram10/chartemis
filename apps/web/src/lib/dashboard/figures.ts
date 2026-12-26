/**
 * The Dashboard's figures (Phase 5B, design-direction §2.2), pure so the lab (fixture month) and the
 * app (the analytics dataset) share them. Built once from the trades the URL selects; the client
 * turns each amount into the unit of the view mode.
 *
 * - R is net and nullable: a trade with no R adds nothing to an R sum and never counts as 0R
 *   (non-negotiable 2). Scatter plots show only trades with an R, and say how many.
 * - Money figures need one currency (Q93): with `startBalance` null there is no balance, no
 *   drawdown % and no money-based Health axis (those axes are left out, never 0).
 * - % is net ÷ the base balance (Q30, Ikram 29 Nov 2026); drawdown % is (peak − current) ÷ peak.
 */
import {
  consistencyPct,
  healthScore,
  maxDrawdown,
  realisedPath,
  recoveryFactor,
  reportStats,
  tradeDays,
  tradeResult,
  type AnalyticsTrade,
  type DrawdownPoint,
  type HealthAxisKey,
  type RealisedTrade,
  type TradeResult,
} from "@chartemis/core";
import type { GradeSnapshot } from "@chartemis/core";
import { processTally, type LetterGrade, type ProcessCell, type ProcessOutcome } from "@chartemis/core";
import { disciplineOf, sectionIn } from "@/lib/grading/figures";

/** What Discipline reads of a stored grade: whether it was discretionary, its model and its sections as graded. */
export interface DisciplineItem {
  readonly snapshot: Pick<GradeSnapshot, "discretionary" | "groups"> & { readonly model: Pick<GradeSnapshot["model"], "id"> };
}

/** A figure in every unit; R is null when no trade in it has an R. */
export interface DashAmount {
  readonly r: number | null;
  readonly money: number;
  readonly pips: number;
}

export interface DashTradePoint extends DashAmount {
  readonly id: string;
  /** "5 Nov". */
  readonly label: string;
  readonly result: TradeResult | null;
}

export interface DashDay extends DashAmount {
  readonly key: string;
  readonly label: string;
  readonly trades: number;
  readonly result: TradeResult | null;
}

export interface DashScatterPoint {
  readonly label: string;
  /** Open time as hours since midnight in the user's zone. */
  readonly hour: number;
  readonly minutes: number;
  readonly r: number;
  readonly money: number;
  readonly pips: number;
}

export interface DashRecent extends DashTradePoint {
  readonly symbol: string;
  /** "5 Nov 09:42", the close in the user's zone. */
  readonly closed: string;
  /** Stored grade class: within the rules (A+ with the laurel) or ✕ a rule break; null if ungraded or discretionary. */
  readonly letter: LetterGrade | null;
  /** Rules kept as graded ("9/10" or "5/5" sections), from the stored snapshot. */
  readonly score: { readonly passed: number; readonly total: number } | null;
  readonly discretionary: boolean;
  readonly graded: boolean;
}

export interface HealthAxisView {
  readonly key: HealthAxisKey;
  readonly label: string;
  readonly weight: number;
  /** The metric's value (PF 3.54, 42%…); null with no data. */
  readonly value: number | null;
  /** 0–100; null with no data (left out of the score). */
  readonly score: number | null;
}

export interface HealthView {
  readonly score: number | null;
  readonly axes: readonly HealthAxisView[];
  /** Trades with an R: under 10 the score is greyed. */
  readonly withR: number;
}

export interface DisciplineView {
  readonly score: number | null;
  /** Graded trades that count (rule-following; discretionary ones are shown apart, Q140). */
  readonly graded: number;
  /** Graded discretionary trades, left out of the score. */
  readonly discretionary: number;
  /** One axis per graded section, when every counted trade shares the same sections; else null. A section never decided is null, never 0. */
  readonly axes: readonly { readonly label: string; readonly name: string; readonly value: number | null }[] | null;
}

export interface CalendarMonth {
  readonly year: number;
  /** 1–12. */
  readonly month: number;
  readonly days: Readonly<Record<number, DashAmount & { readonly trades: number; readonly journaled: boolean }>>;
  /** Journaled days with no trades also show their mark. */
  readonly net: DashAmount;
  readonly tradingDays: number;
  /** Winning days ÷ trading days with a result in R (Decision D2 / P1-5); null if no days with R. */
  readonly dayWinPct: number | null;
}

export interface DashboardFigures {
  readonly trades: number;
  readonly withR: number;
  /** Each trade in close order (the cumulative line and the drawdown are summed from it per unit). */
  readonly series: readonly DashTradePoint[];
  readonly daily: readonly DashDay[];
  /** Balance after each trade, from the base balance; null with mixed currencies (Q93). */
  readonly balance: { readonly start: number; readonly points: readonly { readonly label: string; readonly balance: number }[] } | null;
  /**
   * The drawdown chart in % at each trade's close: (balance − peak) ÷ peak on the trades' results only,
   * so a payout (Q86) never reads as a fall; it restarts at a reset inside the period. Null with no money base.
   */
  readonly drawdownPct: readonly { readonly label: string; readonly drawdown: number }[] | null;
  /** The deepest realised fall: R, money, % of peak; null with mixed currencies or no fall. */
  readonly maxDrawdown: { readonly r: number | null; readonly money: number; readonly pct: number; readonly from: string; readonly trough: string } | null;
  readonly scatter: readonly DashScatterPoint[];
  readonly recent: readonly DashRecent[];
  readonly health: HealthView;
  readonly discipline: DisciplineView;
  /** Trades in the period whose saved review is A+ (audit P2-4); counted from the stored flag, never worked out again. */
  readonly aPlus?: number;
  /** Graded trades by process vs outcome (Ikram, 11 Dec 2026), each with its net R; discretionary trades counted apart. */
  readonly process?: { readonly cells: Readonly<Record<ProcessOutcome, ProcessCell>>; readonly discretionary: number };
}

export interface DashboardInput {
  /** The selected trades in close order. */
  readonly trades: readonly AnalyticsTrade[];
  /** Their stored grades (snapshots), for Discipline. */
  readonly graded: readonly DisciplineItem[];
  /** The selected accounts' base balances added together, the base for % (Q30); null when their currencies differ (Q93). */
  readonly startBalance: number | null;
  /**
   * The balance just before the set's first trade (the ledger's, so a date range that starts later
   * starts from the real balance, not the base); the balance line, drawdown % and recovery factor
   * run from it. Defaults to `startBalance`.
   */
  readonly openingBalance?: number | null;
  /**
   * The ledger's balance just after an instant (5B-ii): the balance line's points, so payouts and
   * resets inside the period show as they happened (Q81). Without it the line is the opening
   * balance plus each trade's net.
   */
  readonly balanceAt?: (at: Date) => number;
  /**
   * A reset inside the period (Q81: the account starts again at its base; the peak restarts): the
   * drawdown and Health's drawdown and recovery axes run from it, on the trades closed after it,
   * from `opening` (the ledger's balance then). A payout needs nothing here: it lowers the balance
   * and the peak alike (Q86), so it is never a drawdown.
   */
  readonly drawdownFrom?: { readonly at: Date; readonly opening: number } | null;
  /**
   * Each trade's fills, for the realised drawdown fill by fill (feature-parity "Drawdown": half the
   * commission at entry, each exit as it closes; Ikram 29 Nov 2026). A trade missing here counts
   * whole at its close.
   */
  readonly fills?: ReadonlyMap<string, RealisedTrade & { readonly at?: readonly string[] }>;
  /** The band the selected accounts share for a day's result, else ±0.1R. */
  readonly breakevenR: number;
  readonly timeZone: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
/** "2026-11-05" → "5 Nov". */
export const dayLabel = (key: string) => `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]}`;

const clockIn = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);

export const HEALTH_LABELS: Readonly<Record<HealthAxisKey, string>> = {
  winRate: "Win rate",
  profitFactor: "Profit factor",
  avgWinLoss: "Avg win / avg loss",
  recoveryFactor: "Recovery factor",
  maxDrawdown: "Max drawdown",
  consistency: "Consistency",
};

/** The radar's order (as the lab placeholder had it): win rate, PF, avg win/loss, recovery, drawdown, consistency. */
const HEALTH_ORDER: readonly HealthAxisKey[] = ["winRate", "profitFactor", "avgWinLoss", "recoveryFactor", "maxDrawdown", "consistency"];

/** A section's short corner label: the part before " & " ("Liquidity & DXY" → "Liquidity"); its full name is the tooltip (V1.1 P1-1, no numerals). */
export const sectionLabel = (title: string) => cut(title.split(" & ")[0]!.trim());
const cut = (text: string) => (text.length > 14 ? `${text.slice(0, 13)}…` : text);

/** Short labels for a set of sections; two that would read the same ("Entry & Trigger", "Entry & Risk") keep their full titles, cut to fit. */
export function sectionLabels(titles: readonly string[]): string[] {
  const short = titles.map(sectionLabel);
  return short.map((l, i) => (short.filter((x) => x === l).length > 1 ? cut(titles[i]!) : l));
}

/** Discipline (Q139 pooled, Q140 discretionary left out) and, when the sections line up, a radar per section. */
export function disciplineView(graded: readonly DisciplineItem[]): DisciplineView {
  const { score } = disciplineOf(graded);
  const kept = graded.filter((g) => !g.snapshot.discretionary);
  const n = kept.length;
  const discretionary = graded.length - n;
  if (!kept.length) return { score, graded: n, discretionary, axes: null };
  // One radar only when every graded trade has the same graded sections, by title and order (the
  // London/NY FX templates share their five); otherwise the axes wouldn't mean one thing.
  const sectionsOf = (g: DisciplineItem) => g.snapshot.groups.filter((x) => x.graded);
  const sections = sectionsOf(kept[0]!);
  const shape = sections.map((s) => s.title).join("\u0000");
  if (!sections.length || kept.some((g) => sectionsOf(g).map((s) => s.title).join("\u0000") !== shape)) return { score, graded: n, discretionary, axes: null };
  const labels = sectionLabels(sections.map((s) => s.title));
  const axes = sections.map((s, i) => {
    let passed = 0;
    let decided = 0;
    for (const g of kept) {
      const st = sectionIn(g.snapshot, sectionsOf(g)[i]!.id);
      if (st === "passed") passed++;
      if (st === "passed" || st === "failed") decided++;
    }
    return { label: labels[i]!, name: s.title, value: decided ? (passed / decided) * 100 : null };
  });
  return { score, graded: n, discretionary, axes };
}

/**
 * The realised path as drawdown points, in time order across trades (rules-auditor, 29 Nov: fills of
 * overlapping trades interleave): one per fill when the trade's fills and their times are known, else
 * one at its close. Money moves fill by fill, and so does R: each fill's share is its money ÷ the
 * trade's risk (the shares sum to the trade's net R), so a fall after a partial exit at a new peak has
 * a negative R depth (rules-auditor, 30 Nov). A trade with no R adds null at every fill.
 */
export function realisedPoints(trades: readonly AnalyticsTrade[], fills?: DashboardInput["fills"]): DrawdownPoint[] {
  const events: { t: number; seq: number; point: DrawdownPoint }[] = [];
  let seq = 0;
  for (const t of trades) {
    const f = fills?.get(t.id);
    if (!f || !f.fills.length) {
      events.push({ t: t.closedAt.getTime(), seq: seq++, point: { label: t.id, amount: { r: t.r, money: t.net, pips: t.pips } } });
      continue;
    }
    const path = realisedPath([f]);
    let prev = 0;
    let rSoFar = 0;
    path.forEach((cum, i) => {
      const last = i === path.length - 1;
      // The path ends at gross − commission; the stored net also takes swap, so the last fill closes the gap.
      const money = last ? t.net - prev : cum - prev;
      prev = last ? t.net : cum;
      // A fill with no time (the lab's fixtures) is placed at the trade's close, in trade order.
      const at = f.at?.[i] ? Date.parse(f.at[i]!) : Number.NaN;
      // Net ÷ R is the trade's risk after costs, so each fill's R share is its money ÷ that; the shares sum to t.r.
      const risk = t.r !== null && t.r !== 0 ? t.net / t.r : t.risk;
      const r = t.r === null ? null : last ? t.r - rSoFar : risk ? money / risk : 0;
      if (r !== null) rSoFar += r;
      events.push({ t: Number.isFinite(at) ? at : t.closedAt.getTime(), seq: seq++, point: { label: t.id, amount: { r, money, pips: last ? t.pips : 0 } } });
    });
  }
  return events.sort((a, b) => a.t - b.t || a.seq - b.seq).map((e) => e.point);
}

/**
 * The deepest realised fall over the trades, from the opening balance; after a reset inside the
 * period, over the trades closed after it from the ledger's balance then (Q81). Null with no money
 * base (mixed currencies, an unread ledger) or no trades to measure.
 */
function drawdownOf(trades: readonly AnalyticsTrade[], opening: number | null, fills: DashboardInput["fills"], from: DashboardInput["drawdownFrom"]) {
  const base = from ? from.opening : opening;
  const list = from ? trades.filter((t) => t.closedAt.getTime() >= from.at.getTime()) : trades;
  if (base === null || !(base > 0) || !list.length) return null;
  return maxDrawdown(realisedPoints(list, fills), base);
}

/** The Health score (feature-parity "Health score", Q9/Q12/Q153), with each axis's value and score. */
export function healthView(
  trades: readonly AnalyticsTrade[],
  startBalance: number | null,
  breakevenR: number,
  fills?: DashboardInput["fills"],
  drawdownFrom?: DashboardInput["drawdownFrom"],
): HealthView {
  const stats = reportStats(trades, breakevenR);
  const dd = drawdownOf(trades, startBalance, fills, drawdownFrom);
  // After a reset the fall is measured on the trades since it, so the recovery factor's net is too (Q81).
  const netSince = (drawdownFrom ? trades.filter((t) => t.closedAt.getTime() >= drawdownFrom.at.getTime()) : trades).reduce((a, t) => a + t.net, 0);
  const days = tradeDays(trades, breakevenR);
  const h = healthScore({
    profitFactor: stats.profitFactor,
    avgWinLoss: stats.avgWinLossRatio,
    // No fall at all is a real 0%, scored 100; with no balance (mixed currencies) the axis is left out.
    maxDrawdownPct: dd ? dd.maxPct : null,
    winRatePct: stats.winRatePct,
    // A profit with no fall at all is the best case and scores 100 (Ikram, 29 Nov 2026); a loss with no fall has no ratio.
    recoveryFactor: dd ? (dd.max.money === 0 ? (stats.net.money > 0 ? Number.POSITIVE_INFINITY : null) : recoveryFactor(netSince, dd)) : null,
    consistencyPct: startBalance !== null ? consistencyPct(days.map((d) => d.net.money)) : null,
  });
  const byKey = new Map(h.axes.map((a) => [a.key, a]));
  return {
    score: h.score,
    withR: stats.withR,
    axes: HEALTH_ORDER.map((key) => {
      const a = byKey.get(key)!;
      return { key, label: HEALTH_LABELS[key], weight: a.weight, value: a.value, score: a.score };
    }),
  };
}

/** Each trade with an R by its open time and its duration (Reports → Day & time; UI upgrade PR 2 moved it off the Dashboard). */
export function scatterOf(trades: readonly AnalyticsTrade[]): DashScatterPoint[] {
  return trades.flatMap((t): DashScatterPoint[] =>
    t.r === null ? [] : [{ label: dayLabel(t.day), hour: t.opened.hour + t.opened.minute / 60, minutes: (t.closedAt.getTime() - t.openedAt.getTime()) / 60_000, r: t.r, money: t.net, pips: t.pips }],
  );
}

export function dashboardFigures({ trades, graded, startBalance, openingBalance = startBalance, balanceAt, drawdownFrom = null, fills, breakevenR, timeZone }: DashboardInput): DashboardFigures {
  // Money figures need one currency: with none for %, there's none for the balance either (Q93).
  const opening = startBalance === null ? null : openingBalance;
  const withR = trades.filter((t) => t.r !== null).length;
  const point = (t: AnalyticsTrade): DashTradePoint => ({
    id: t.id,
    label: dayLabel(t.day),
    r: t.r,
    money: t.net,
    pips: t.pips,
    result: tradeResult(t.r, t.breakevenR ?? breakevenR),
  });
  const series = trades.map(point);
  const daily = tradeDays(trades, breakevenR).map(
    (d): DashDay => ({ key: d.day, label: dayLabel(d.day), r: d.withR ? d.net.r : null, money: d.net.money, pips: d.net.pips, trades: d.trades.length, result: d.result }),
  );

  let balance: DashboardFigures["balance"] = null;
  let drawdown: DashboardFigures["maxDrawdown"] = null;
  let drawdownPct: { label: string; drawdown: number }[] | null = null;
  if (opening !== null && opening > 0) {
    let running = opening;
    // The ledger's balance after each close when given (payouts and resets in place), else opening + net.
    balance = {
      start: opening,
      points: [{ label: "Start", balance: opening }, ...trades.map((t, i) => ({ label: series[i]!.label, balance: balanceAt ? balanceAt(t.closedAt) : (running += t.net) }))],
    };
    drawdownPct = [];
    let level = opening;
    let peak = opening;
    let restarted = false;
    drawdownPct.push({ label: "Start", drawdown: 0 });
    for (const [i, t] of trades.entries()) {
      if (drawdownFrom && !restarted && t.closedAt.getTime() >= drawdownFrom.at.getTime()) {
        level = drawdownFrom.opening;
        peak = drawdownFrom.opening;
        restarted = true;
      }
      level += t.net;
      peak = Math.max(peak, level);
      drawdownPct.push({ label: series[i]!.label, drawdown: peak > 0 ? ((level - peak) / peak) * 100 : 0 });
    }
    const labels = new Map(series.map((p) => [p.id, p.label]));
    const dd = drawdownOf(trades, opening, fills, drawdownFrom);
    if (dd && dd.maxPct < 0) drawdown = { r: dd.max.r, money: dd.max.money, pct: dd.maxPct, from: labels.get(dd.from) ?? dd.from, trough: labels.get(dd.trough) ?? dd.trough };
  }

  const scatter = scatterOf(trades);

  const recent = [...trades]
    .sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime() || (a.id < b.id ? -1 : 1))
    // 12, so the two-row card at 3xl fills; below 3xl the grid shows the first 6.
    .slice(0, 12)
    .map(
      (t): DashRecent => ({
        ...point(t),
        symbol: t.symbol,
        closed: `${dayLabel(t.day)} ${clockIn(t.closedAt, timeZone)}`,
        letter: t.letter ?? null,
        score: t.score ?? null,
        discretionary: Boolean(t.discretionary),
        graded: Boolean(t.graded),
      }),
    );

  return {
    trades: trades.length,
    withR,
    series,
    daily,
    balance,
    drawdownPct,
    maxDrawdown: drawdown,
    scatter,
    recent,
    health: healthView(trades, opening, breakevenR, fills, drawdownFrom),
    discipline: disciplineView(graded),
    aPlus: trades.filter((t) => t.aPlus).length,
    process: processTally(trades, breakevenR),
  };
}

/** One month of the calendar from the day series, with journaled days marked (no-trade days too). */
export function calendarMonth(daily: readonly DashDay[], year: number, month: number, journaled: ReadonlySet<string> = new Set()): CalendarMonth {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const days: Record<number, DashAmount & { trades: number; journaled: boolean }> = {};
  let r = 0;
  let anyR = false;
  let money = 0;
  let pips = 0;
  let tradingDays = 0;
  let dayWins = 0;
  let daysWithResult = 0;
  for (const d of daily) {
    if (!d.key.startsWith(prefix)) continue;
    days[Number(d.key.slice(8, 10))] = { r: d.r, money: d.money, pips: d.pips, trades: d.trades, journaled: journaled.has(d.key) };
    if (d.r !== null) {
      r += d.r;
      anyR = true;
    }
    if (d.result !== null) {
      daysWithResult++;
      if (d.result === "win") dayWins++;
    }
    money += d.money;
    pips += d.pips;
    tradingDays++;
  }
  for (const key of journaled) {
    if (!key.startsWith(prefix)) continue;
    const n = Number(key.slice(8, 10));
    days[n] ??= { r: null, money: 0, pips: 0, trades: 0, journaled: true };
  }
  const dayWinPct = daysWithResult > 0 ? (dayWins / daysWithResult) * 100 : null;
  return { year, month, days, net: { r: anyR ? r : null, money, pips }, tradingDays, dayWinPct };
}
