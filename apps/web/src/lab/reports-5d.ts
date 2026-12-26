/**
 * The fixture month for the Phase 5D lab screens: Compare, Calendar and Recaps through the same
 * builders the live pages run (`lib/reports/{compare,calendar,recaps}.ts`). Nothing is read.
 */
import { HARD_RULE_MISSED } from "@/components/flags";
import { buildFilterSpec, filterFromParams, tagIndexOf, type ParamsInput } from "@/lib/analytics/filter-params";
import { calendarView, type CalendarView } from "@/lib/reports/calendar";
import { COMPARE_GROUPS, compareFigures, compareGroupInput, groupParams, hasComparison, type CompareGroupId, type RepCompareSide } from "@/lib/reports/compare";
import { edgeScan, recapId, recapInsights, type RepRecap, type RepRecapSummary } from "@/lib/reports/recaps";
import { LAB_INSIGHTS } from "./insights-data";
import { gradedTrades, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { dayTimeReport, gradeSections, psychologyView, riskView, symbolSections, winsLossesView, type BucketSection, type PsychologyView, type RiskView, type WinsLossesView } from "@/lib/reports/buckets";
import { LAB_REPORTS } from "./reports-figures";
import { LAB_SETTINGS } from "./trading-settings";
import { LAB_JOURNALED } from "./dashboard-figures";
import { FIXTURE_SECTIONS, hardRuleFor } from "./fixture-review";
import { fixtureTagDescription } from "./fixture-tags";
import type { FixtureTrade } from "./fixtures";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "./filter-data";
import { labTradeOf, recaps, type Recap } from "./reports-data";
import { slugOf } from "./trade-page-data";
import { TRADE_ROWS } from "./trades-data";

const LAB_TRADES = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
const ACCOUNT = "FTMO 100k · Challenge";

/* ---------------------------------------------------------------- Calendar ---------------------------------------------------------------- */

/** November 2026 with today (19 Nov) marked; the lab's month and year controls are inert. */
export const LAB_CALENDAR: CalendarView = calendarView(LAB_TRADES, { year: 2026, month: 11, today: LAB_FILTER_TODAY, breakevenR: 0.1, journaled: LAB_JOURNALED });

/* ----------------------------------------------------------------- Compare ---------------------------------------------------------------- */

export const LAB_COMPARE_SPEC = buildFilterSpec(LAB_FILTER_SOURCES);

/** The lab's sample (Ikram, 19 Nov 2026): EUR/USD against USD/CAD over the whole month. */
const SAMPLE: Readonly<Record<CompareGroupId, string>> = { a: "symbol=EUR%2FUSD", b: "symbol=USD%2FCAD" };

/**
 * The Compare screen on the fixture month. With no groups in the URL it shows the sample (or the
 * prompt with `empty`); with groups it compares them, as the live page does.
 */
export function labCompare(params: ParamsInput, empty = false): { groups: Record<CompareGroupId, string>; sides: readonly [RepCompareSide, RepCompareSide] | null } {
  const asked = hasComparison(params);
  if (!asked && empty) return { groups: { a: "", b: "" }, sides: null };
  const effective = new URLSearchParams();
  for (const g of COMPARE_GROUPS) {
    const own = asked ? groupParams(params, g) : new URLSearchParams(SAMPLE[g]);
    for (const [k, v] of own) effective.append(`${g}.${k}`, v);
  }
  const tagIndex = tagIndexOf(LAB_FILTER_SOURCES);
  const [a, b] = COMPARE_GROUPS.map((g) => compareGroupInput(effective, g, LAB_FILTER_TODAY, (p) => filterFromParams(p, tagIndex), LAB_COMPARE_SPEC)) as [ReturnType<typeof compareGroupInput>, ReturnType<typeof compareGroupInput>];
  return {
    groups: { a: groupParams(effective, "a").toString(), b: groupParams(effective, "b").toString() },
    sides: compareFigures(LAB_TRADES, [a, b], 0.1),
  };
}

/* ----------------------------------------------------------------- Recaps ----------------------------------------------------------------- */

/** Why a trade is a rule break: its missed hard rule (automatic fail), else its failed sections. */
function breakReason(t: FixtureTrade): string {
  if (t.autoFail) return `${HARD_RULE_MISSED}: ${hardRuleFor(t.model, t.autoFail).text}`;
  // Sections by name, as the live recap names them (V1.1 P1-1: no numerals).
  const failed = t.failedStars.map((n) => FIXTURE_SECTIONS.find((s) => s.star === n)?.title ?? `Section ${n}`);
  return failed.length ? `${failed.join(", ")} failed` : "Rule break";
}

const dayKey = (dom: number) => `2026-11-${String(dom).padStart(2, "0")}`;

function summaryOf(r: Recap): RepRecapSummary {
  const id = recapId(r.kind, dayKey(r.from));
  return {
    id,
    kind: r.kind,
    label: r.label,
    created: r.created,
    rangeLabel: `${r.from}–${r.to} Nov 2026`,
    trades: r.stats.trades,
    accountLabel: ACCOUNT,
    sample: r.sample,
    viewed: r.viewed,
    href: `/lab/reports/recaps/${id}`,
  };
}

/** The recaps due at the lab's now (Thu 19 Nov 2026), newest first, with November as a labelled sample. */
export const LAB_RECAPS: readonly RepRecapSummary[] = recaps().map(summaryOf);

export function labRecap(id: string): RepRecap | null {
  const r = recaps().find((x) => summaryOf(x).id === id);
  if (!r) return null;
  return {
    ...summaryOf(r),
    stats: {
      trades: r.stats.trades,
      net: r.stats.net,
      winRatePct: r.stats.winRatePct,
      profitFactor: r.stats.profitFactor,
      expectancyR: r.stats.expectancyR,
      expectancyTrades: r.stats.expectancyTrades,
    },
    discipline: { score: r.discipline.score, graded: r.discipline.reviewed },
    byModel: r.byModel,
    bySetup: r.bySetup,
    ruleBreaks: {
      trades: r.ruleBreaks.trades.map((t) => ({
        id: t.slug,
        href: `/lab/trade/${slugOf(t.fixture.day)}`,
        title: `${t.fixture.day} · ${t.fixture.pair} ${t.fixture.direction.toLowerCase()} · ${t.fixture.model}`,
        r: t.fixture.r,
        reason: breakReason(t.fixture),
      })),
      netR: r.ruleBreaks.trades.length ? r.ruleBreaks.netR : null,
    },
    recurringMistakes: r.recurringMistakes,
    fixFirst: r.fixFirst,
    mistakeDescriptions: Object.fromEntries(
      [...r.recurringMistakes.map((m) => m.value), ...(r.fixFirst.kind === "cost" ? [r.fixFirst.value] : r.fixFirst.kind === "none" ? r.fixFirst.outperformed.map((m) => m.value) : [])].flatMap((v) => {
        const d = fixtureTagDescription("mistakes", v);
        return d ? [[v, d]] : [];
      }),
    ),
    backHref: "/lab/reports/recaps",
    insights: recapInsights(LAB_INSIGHTS.filter((i) => inRecap(r, Number(i.day.slice(8, 10))))),
    edgeScan: r.kind === "weekly" ? edgeScan(LAB_GRADED.filter((g) => inRecap(r, Number(g.trade.day.split(" ")[0])))) : null,
  };
}

/** Every fixture grade snapshot (the three template models). */
const LAB_GRADED = (["SLQ", "Traditional SMC", "SMC 2.0"] as const).flatMap((m) => gradedTrades(TEMPLATE_OF_FIXTURE[m]));
/** A day of November inside the recap's range (a weekly recap covers Mon–Fri). */
const inRecap = (r: Recap, dom: number) => dom >= r.from && dom <= r.to;

/* ------------------------------------------------------------------ Bucket reports ---------------------------------------------------------------- */

export const LAB_DAY_TIME: readonly BucketSection[] = dayTimeReport(LAB_TRADES, LAB_FILTER_SOURCES, 0.1);
export const LAB_SYMBOLS: readonly BucketSection[] = symbolSections(LAB_TRADES, 0.1);
export const LAB_GRADES: readonly BucketSection[] = gradeSections(LAB_TRADES, 0.1);

/**
 * Risk on the fixture month: each trade's planned risk ÷ the balance before it, against the 1% cap of
 * the London/NY FX template (every fixture trade sits at or under it); the day dips from the Reports
 * figures, against the −2% daily stop.
 */
export const LAB_RISK: RiskView = riskView(LAB_TRADES, {
  breakevenR: 0.1,
  checkOf: (t) => {
    if (!t.graded || t.risk === null) return null;
    const before = t.row.fixture.balanceAfter - t.row.fixture.net;
    return { riskPct: (t.risk / before) * 100, capPct: LAB_SETTINGS.risk.maxRiskPct };
  },
  dayDips: LAB_REPORTS.dailyDrawdown?.list ?? [],
  dailyStopPct: LAB_SETTINGS.risk.dailyStopPct,
});

export const LAB_WINS_LOSSES: WinsLossesView = winsLossesView(LAB_TRADES, { breakevenR: 0.1, mistakesCategory: "mistakes", noneLabel: "None" });

/** The fixtures hold no mood, sleep, confidence or emotion, so the lab shows the empty state (no invented values). */
export const LAB_PSYCHOLOGY: PsychologyView = psychologyView(LAB_TRADES, () => ({ mood: null, sleep: null, confidence: null, emotion: null }), 0.1);

/**
 * The populated report, for review only (ui-reviewer, 30 Nov): sample scores spread over the month
 * and sample emotions on some trades, labelled "Sample values" on the page. They are not fixture
 * data and nothing else reads them.
 */
const SAMPLE_EMOTIONS = ["Calm", "Focused", "Patient", "Impatient", "FOMO", "Confident"] as const;
export const LAB_PSYCHOLOGY_SAMPLE: PsychologyView = psychologyView(
  LAB_TRADES,
  (t) => {
    const dom = Number(t.day.slice(8, 10));
    return {
      mood: (dom % 10) + 1,
      sleep: ((dom * 3) % 10) + 1,
      confidence: dom % 4 === 0 ? null : ((dom * 7) % 10) + 1,
      emotion: dom % 3 === 0 ? null : SAMPLE_EMOTIONS[dom % SAMPLE_EMOTIONS.length]!,
    };
  },
  0.1,
);
