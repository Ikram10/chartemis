/**
 * The review pack (docs/phases/v2-ai.md, step 1; Ikram, 24 Dec 2026): one trade, week or recap as
 * plain text, copied to paste into an AI assistant. No model runs here and nothing is sent anywhere.
 *
 * Every figure is the one the screen shows, through the same formatters. A trade with no R says so,
 * never 0R; small samples are marked; grades come from their stored snapshots. The account's name is
 * always left out. Privacy mode also leaves out money, size and everything you typed (notes, reasons
 * for a missed rule, your written review); your rules and tags stay.
 */
import { tradeResult } from "@chartemis/core";
import { pct, ratio } from "@/components/reports/stat-parts";
import { isSmallRuleSample, isSmallSample, ruleCounts } from "@/components/sample-size";
import { formatPips, formatPrice } from "@/components/trade/price-format";
import { sizeLabels } from "@/components/trade/size-labels";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { formatPlannedR, formatR, pairLabel, rangeLabel, roundTo, shownSign, sideLabel } from "@/lib/format";
import type { RepEdgeScanRow, RepRecap, RepRecapLine } from "@/lib/reports/recaps";
import { changeParts, REVIEW_FIELDS, type RepWeekReview, type SavedReview } from "@/lib/review/week";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { tagLabel } from "@/lib/tags/label";
import { formatMoney } from "@/lib/view-mode";
import { NOTE_MAX, packGrade, type PackGrade, type PeriodPack } from "./period";

type Line = string | null | undefined | false;
const lines = (xs: readonly Line[]) => xs.filter((x): x is string => typeof x === "string").join("\n");
/** A section, or nothing when it has no lines. */
const section = (title: string, xs: readonly Line[]) => {
  const body = lines(xs);
  return body ? `## ${title}\n${body}` : null;
};
const pack = (parts: readonly Line[]) => `${parts.filter((x): x is string => typeof x === "string").join("\n\n")}\n`;

const trades = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
const sample = (n: number) => `${trades(n)}${isSmallSample(n) ? ", low sample" : ""}`;
const rOr = (r: number | null) => (r === null ? "no R" : formatR(r));
const BREAKEVEN = " (breakeven)";
const OUTCOME = "Execution is graded separately from outcome.";
const quote = (text: string) =>
  text
    .trim()
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((l) => `> ${l}`.trimEnd())
    .join("\n");
const cut = (text: string) => {
  const chars = Array.from(text.trim());
  return chars.length > NOTE_MAX ? `${chars.slice(0, NOTE_MAX).join("")} (note cut here)` : text;
};

const ground = (what: string, privacy: boolean, hidden: string) =>
  lines([
    `Please review ${what} from my trading journal.`,
    "- Use only what is written here. Don't make up figures, prices or reasons, and say when something is missing.",
    "- R is the net result divided by the risk, after commission and swap. A trade with no stop has no R; never count it as 0R.",
    "- Judge how well I followed my own rules, apart from whether the trades won.",
    "- A small win or loss inside my breakeven band (±0.1R unless it says otherwise) is marked breakeven. It is neither a win nor a loss.",
    "- Figures marked low sample come from fewer than 10 trades. Don't draw conclusions from them.",
    "- Don't predict the market or suggest trades.",
    privacy && `- Privacy mode is on, so ${hidden} left out.`,
  ]);

const gradeLines = (g: PackGrade, privacy: boolean): Line[] => [
  `- Verdict: ${g.verdict}`,
  g.overCap && "- Risk was above my cap",
  g.stars !== null && `- My execution rating: ${g.stars} of 5`,
  ...g.missed.map((m) => `- Missed ${m.hard ? "hard rule" : "rule"}: ${m.text} (${m.section})${m.reason && !privacy ? ` My reason: ${m.reason}` : ""}`),
  ...[...new Set(g.tags.map((t) => t.category))].map((c) => `- ${c || "Tags"}: ${g.tags.filter((t) => t.category === c).map((t) => tagLabel(t.value)).join(", ")}`),
  g.emotion && `- Emotion: ${g.emotion}`,
];

const NO_R: Record<LiveTrade["rStatus"], string> = {
  ok: "no R",
  "no-stop": "no R (no stop)",
  "invalid-stop": "no R (the stop isn't on the loss side of the entry)",
  "no-pip-value": "no R (its value can't be converted to the account's currency)",
  missed: "not taken",
};

export interface TradePackOptions {
  readonly privacy: boolean;
  /** The note as plain text; null with none. */
  readonly note: string | null;
  readonly noteUnread?: boolean;
}

/** One trade, as its page shows it. */
export function tradePack(t: LiveTrade, { privacy, note, noteUnread = false }: TradePackOptions): string {
  const missed = t.tradeType === "missed";
  const hasR = t.rStatus === "ok" && t.r !== null;
  const outcome = hasR ? ` (${tradeResult(t.r, t.breakevenR)})` : "";
  const words = sizeLabels(t.sizeSpec);
  const price = (p: number) => formatPrice(p, t.priceDigits);
  const money = (v: number, signed = true) => formatMoney(v, CURRENCY_SYMBOL[t.currency], { signed });
  const text = note?.trim();
  return pack([
    `# ${pairLabel(t.symbol)} ${sideLabel(t.direction).toLowerCase()}, ${t.dateLabel}`,
    ground(missed ? "a missed trade (planned, not taken)" : t.tradeType === "sample" ? "this sample trade (not a real result)" : t.backtestSessionId ? "this backtest trade (not a live result)" : "this trade", privacy, "money, size, my note and my typed reasons are"),
    section("Result", [
      missed ? "- Not taken, so it has no result" : `- Net result: ${hasR ? formatR(t.r!) : NO_R[t.rStatus]}${outcome}`,
      hasR && `- Breakeven is within ±${t.breakevenR}R`,
      !missed && !privacy && t.net !== null && `- Net in money: ${money(t.net)}`,
      !missed && !privacy && t.gross !== null && `- Gross: ${money(t.gross)}, commissions ${money(t.commission, false)}, swap ${money(t.swap, false)}`,
      !missed && t.pips !== null && `- Gross ${words.steps}: ${formatPips(t.pips)}`,
    ]),
    section("Plan and timing", [
      `- Model: ${t.modelName ?? "none set"}${t.discretionary ? " (discretionary trade)" : ""}`,
      `- ${missed ? "Planned entry" : "Average entry"}: ${price(t.entry)}`,
      t.exit !== null && `- Average exit: ${price(t.exit)}`,
      `- Stop loss: ${t.stop === null ? "not set" : price(t.stop)}${t.stop !== null && t.stopSource === "inferred" ? " (read from the closing row, not confirmed, so it may have been moved)" : ""}`,
      `- Profit target: ${t.target === null ? "not set" : price(t.target)}`,
      t.plannedR !== null && `- Planned R: ${formatPlannedR(t.plannedR)}`,
      !privacy && t.risk !== null && `- Risk: ${money(Math.abs(t.risk), false)}`,
      !privacy && t.lots !== null && `- Size: ${words.size(t.lots)}`,
      t.mae !== null && t.mfe !== null && `- Worst and best price while open: ${price(t.mae)} and ${price(t.mfe)}`,
      `- Opened: ${t.openTime}${t.closeTime ? `, closed ${t.closeTime}` : ""} (${t.timeZone})${t.held ? `, held ${t.held}` : ""}`,
      Boolean(t.window || t.sessionLabel) && `- Window and session: ${[t.window && rangeLabel(t.window), t.sessionLabel].filter(Boolean).join(", ")}`,
    ]),
    missed
      ? null
      : section(
          "My grade",
          t.gradeUnread
            ? ["- The grade couldn't be read just now"]
            : t.grade
              ? [...gradeLines(packGrade(t.grade), privacy), t.grade.changedSince && "- The trade has changed since I graded it"]
              : ["- Not graded yet"],
        ),
    privacy ? null : section("My note", [noteUnread ? "- My note couldn't be read just now" : text ? quote(text) : "- No note written"]),
    section("What I'd like from you", missed ? ["1. Does this plan fit the model it names, as far as these figures show?", "2. What should I write down about why I didn't take it?"] : ["1. Where did I follow my rules, and where didn't I?", "2. Which one thing should I change next time, and what here supports that?", "3. What should I add to my note to make this trade worth rereading?"]),
  ]);
}

/** Each trade of a period under its own number. */
const tradeList = (p: PeriodPack, privacy: boolean): Line => {
  if (!p.trades.length) return null;
  const blocks = p.trades.map((t, i) =>
    lines([
      `### ${i + 1}. ${t.title}`,
      `- Result: ${rOr(t.r)}${tradeResult(t.r, t.breakevenR) === "breakeven" ? BREAKEVEN : ""}`,
      t.context && `- When: ${t.context}`,
      t.discretionary && "- Discretionary trade, kept apart from rule figures",
      ...(t.grade ? gradeLines(t.grade, privacy) : ["- Not graded yet"]),
      !privacy && t.note?.trim() && `- My note:\n${quote(cut(t.note))}`,
    ]),
  );
  return [`## Trades (${p.trades.length})`, !privacy && !p.notesRead && "My notes couldn't be read just now, so they are left out.", ...blocks].filter(Boolean).join("\n\n");
};

const ruleLine = (r: RepEdgeScanRow) => {
  const counts = { kept: Math.max(0, r.applied - r.missed), missed: r.missed };
  const sign = r.costR === null ? null : shownSign(r.costR);
  const cost =
    sign === null ? "no cost can be worked out" : sign < 0 ? `cost ${formatR(r.costR!)}` : sign > 0 ? `${formatR(r.costR!)}, outperformed when missed. ${OUTCOME}` : `same as when kept. ${OUTCOME}`;
  return `- ${r.text}${r.model ? ` (${r.model})` : ""}: ${ruleCounts(counts)}${isSmallRuleSample(counts) ? " (low sample)" : ""}, ${cost}`;
};
const RULE_COST = "Rule cost is (average R when missed − average R when kept) × misses. A minus is R lost.";

const breakLines = (xs: RepRecap["ruleBreaks"]["trades"]) => xs.map((t) => `- ${t.title}: ${rOr(t.r)}. ${t.reason}`);

const mistakeLines = (repeated: RepRecap["recurringMistakes"], fix: RepRecap["fixFirst"] | null): Line[] => [
  ...repeated.map((m) => `- ${tagLabel(m.value)}: ${trades(m.trades)}`),
  fix?.kind === "cost" && `- Costliest: ${tagLabel(fix.value)}, ${formatR(fix.costR)} against clean trades (${sample(fix.trades)}; ${trades(fix.cleanTrades)} with no mistake and no rule break average ${formatR(fix.cleanAvgR)})`,
  ...(fix?.kind === "none" ? fix.outperformed.map((m) => `- ${tagLabel(m.value)}: outperformed clean trades (${sample(m.trades)}; ${trades(fix.cleanTrades)} with no mistake and no rule break). ${OUTCOME}`) : []),
  fix?.kind === "no-baseline" && "- No clean graded trades (no mistake, no rule break), so mistake cost can't be worked out",
];

const groupLine = (g: RepRecapLine) => `- ${g.name}: ${pct(g.winRatePct)} won, average ${rOr(g.avgR)}, ${sample(g.trades)}`;
const setupLine = (g: RepRecapLine) => groupLine({ ...g, name: tagLabel(g.name) });
const expectancyLine = (r: number | null, n: number): Line => r !== null && `- Expectancy: ${formatR(r)} over ${sample(n)}`;
const insightLines = (xs: RepRecap["insights"]) => xs.map((i) => `- ${i.label}: ${i.count}`);

/** A week, as the weekly review shows it. `saved` is your review as last saved. Its figures are in R only, so it holds no money. */
export function weekPack(v: RepWeekReview, saved: SavedReview | null, period: PeriodPack, options: { readonly privacy: boolean }): string {
  const privacy = options.privacy || Boolean(period.hidden);
  const f = v.figures;
  const watch = saved?.watchRuleId ? v.rules.find((r) => r.id === saved.watchRuleId) : null;
  const written = saved && !privacy ? REVIEW_FIELDS.filter((x) => saved[x.id]).map((x) => `- ${x.label}: ${saved[x.id]}`) : [];
  return pack([
    `# ${v.label} (${v.rangeLabel})`,
    ground("this trading week", privacy, "my notes, typed reasons and written review are"),
    section("The week", [
      f.trades ? `- Trades: ${f.trades}` : "- No trades this week",
      f.net && `- Net: ${rOr(f.net.r)}`,
      v.tradesWithoutR > 0 && `- ${v.tradesWithoutR} ${v.tradesWithoutR === 1 ? "has" : "have"} no R and ${v.tradesWithoutR === 1 ? "is" : "are"} left out of R figures`,
      v.ungradedCount > 0 && `- ${v.ungradedCount} not graded yet, so rule figures leave ${v.ungradedCount === 1 ? "it" : "them"} out`,
      v.discretionaryCount > 0 && `- Discretionary, kept apart from rule figures: ${v.discretionaryCount}`,
      f.discipline.score !== null && `- Discipline score: ${Math.round(f.discipline.score)} (${f.discipline.graded} graded${isSmallSample(f.discipline.graded) ? ", low sample" : ""})`,
      f.trades > 0 && `- Rule breaks: ${f.ruleBreaks}`,
      ...(f.journalRead
        ? [`- Journaled days: ${f.journaled} of 5`, `- Days with every daily check met: ${f.disciplined} of 5`, `- Discipline streak: ${f.streak.current} days (best ${f.streak.best})`]
        : ["- My journal couldn't be read just now"]),
    ]),
    v.change && section(`Since the week before (${trades(v.change.trades.before)})`, changeParts(v.change).map((c) => `- ${c.name}: ${c.change}, was ${c.was}`)),
    v.results && section("Results", [
      `- Win rate: ${pct(v.results.winRatePct)}${isSmallSample(v.results.expectancyTrades) ? " (low sample)" : ""}`,
      `- Profit factor: ${ratio(v.results.profitFactor)}${isSmallSample(v.results.expectancyTrades) ? " (low sample)" : ""}`,
      expectancyLine(v.results.expectancyR, v.results.expectancyTrades),
    ]),
    v.results && section("By model", v.results.byModel.map(groupLine)),
    v.results && section("By setup", v.results.bySetup.map(setupLine)),
    f.trades ? section("Day by day", v.days.map((d) => `- ${d.weekday} ${d.dom}: ${d.trades ? `${trades(d.trades)}, ${rOr(d.r)}${d.result === "breakeven" ? BREAKEVEN : ""}` : "no trades"}${d.journaled === false ? ", not journaled" : ""}`)) : null,
    v.missedRules.length || v.missedNoCost.length ? section("Rules I missed", [RULE_COST, ...[...v.missedRules, ...v.missedNoCost].map(ruleLine)]) : null,
    section("Rule breaks", breakLines(v.ruleBreaks)),
    section("Repeated mistakes", mistakeLines(v.recurringMistakes, v.fixFirst)),
    section("Patterns the app found", insightLines(v.insights)),
    v.lastWatch && section("The rule I chose to watch this week", [`- ${v.lastWatch.rule.text} (${v.lastWatch.rule.model})`, `- ${v.lastWatch.decided ? `Kept ${v.lastWatch.kept} of ${v.lastWatch.decided}` : "No graded trade needed it"}`]),
    tradeList(period, privacy),
    section("My review of the week", [...(written.length || watch ? written : [privacy && saved ? "- Written, left out" : "- Nothing saved yet"]), watch ? `- Rule to watch next week: ${watch.text} (${watch.model})` : null]),
    section("What I'd like from you", ["1. What pattern do you see across these trades that I may have missed?", "2. Which one rule should I watch next week, and what here supports that?", privacy ? null : "3. Does my own review fit the figures? Say where it doesn't."]),
  ]);
}

/** A monthly recap (a week is `weekPack`). `currency` is null when the accounts mix currencies: then it holds no money (Q93). */
export function recapPack(r: RepRecap, period: PeriodPack, { currency, ...options }: { readonly privacy: boolean; readonly currency: Currency | null }): string {
  const privacy = options.privacy || Boolean(period.hidden);
  const s = r.stats;
  const low = isSmallSample(s.trades) ? " (low sample)" : "";
  return pack([
    `# Monthly recap: ${r.label} (${r.rangeLabel})`,
    ground(r.sample ? "this trading month (sample data, not finished)" : "this trading month", privacy, "money, my notes and my typed reasons are"),
    section("Figures", [
      `- Trades: ${s.trades}`,
      `- Net: ${rOr(s.net.r)}${!privacy && currency ? ` (${formatMoney(roundTo(s.net.usd, 2), CURRENCY_SYMBOL[currency])})` : ""}`,
      `- Win rate: ${pct(s.winRatePct)}${low}`,
      `- Profit factor: ${ratio(s.profitFactor)}${low}`,
      expectancyLine(s.expectancyR, s.expectancyTrades),
      r.discipline.score !== null && `- Discipline score: ${Math.round(r.discipline.score)} (${r.discipline.graded} graded${isSmallSample(r.discipline.graded) ? ", low sample" : ""})`,
      `- Rule breaks: ${r.ruleBreaks.trades.length}${r.ruleBreaks.netR !== null ? `, together ${formatR(r.ruleBreaks.netR)}` : ""}`,
    ]),
    section("By model", r.byModel.map(groupLine)),
    section("By setup", r.bySetup.map(setupLine)),
    section("Rule breaks", breakLines(r.ruleBreaks.trades)),
    section("Repeated mistakes", mistakeLines(r.recurringMistakes, r.fixFirst)),
    section("Patterns the app found", insightLines(r.insights)),
    tradeList(period, privacy),
    section("What I'd like from you", ["1. What pattern do you see across these trades that I may have missed?", "2. Which one change would matter most, and what here supports that?", "3. Which figures here are too thin to act on yet?"]),
  ]);
}
