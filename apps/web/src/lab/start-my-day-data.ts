import { groupReleases, newsRestriction, RUBRIC_STARS, type CalendarItem, type NewsRestriction } from "@chartemis/core";
import type { MoonPhase } from "@/components/glyphs/glyphs";
import { FIXTURE_RITUAL } from "./fixtures";
import { tradingDays } from "./trades-data";

/**
 * Start My Day lab data (design-direction §2.6) for "today", Thu 19 Nov 2026 at 10:48 UK.
 * Ikram, 18 Nov 2026: the session started at 07:12 (right after the plan); the plan note is the
 * Pre-Market Bias Memo template, unfilled; the week's calendar shows sample events on Fri 20 Nov.
 */

export const RITUAL_STAGES = FIXTURE_RITUAL.stages;

/**
 * The ritual moon (design-direction §6: each completed stage fills it, new → full). Full is
 * earned only when every stage is done (Finish my day); before that it waxes with the share done.
 */
export function ritualMoonPhase(done: number, total: number): MoonPhase {
  if (done >= total) return "full";
  const share = done / total;
  return share === 0 ? "new" : share <= 1 / 3 ? "crescent" : share <= 2 / 3 ? "half" : "gibbous";
}

/** The last trading day's import, for the Plan tab banner: imported in the fixtures (18 Nov is in the log). */
export const LAST_TRADING_DAY = { label: "Wed 18 Nov", imported: true } as const;
export const SESSION_START = "07:12";
export const LAB_NOW_UK = "10:48";

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/** "3h 36m" */
export function sessionLength(from: string, to: string): string {
  const total = minutesOf(to) - minutesOf(from);
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
}

/** Today's trades and stats (19 Nov). */
export const TODAY = tradingDays().find((d) => d.day === "19 Nov")!;

export interface CalendarEvent {
  /** "Fri 20 Nov" */
  readonly day: string;
  readonly dayOfMonth: number;
  /** Release time, UK. */
  readonly time: string;
  readonly currency: string;
  /** The release's line items (one release, one event: risk_management §4). */
  readonly names: readonly string[];
  readonly restriction: NewsRestriction;
  /** Fixture-only sample (Ikram, 18 Nov 2026), not a real release. */
  readonly sample: boolean;
}

/** This week's line items, sample only: Core PCE falls under the 15-minute rule, the other under none. */
const WEEK_ITEMS: readonly CalendarItem[] = [
  { currency: "USD", date: "2026-11-20", time: "13:30", name: "Core PCE Price Index MoM" },
  { currency: "USD", date: "2026-11-20", time: "15:00", name: "Prelim UoM Consumer Sentiment" },
];

function toEvents(items: readonly CalendarItem[]): CalendarEvent[] {
  return groupReleases(items).map((release) => {
    const dayOfMonth = Number(release.date.slice(8));
    const day = new Date(Date.UTC(2026, 10, dayOfMonth)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    return {
      day,
      dayOfMonth,
      time: release.time,
      currency: release.currency,
      names: release.items.map((i) => i.name),
      restriction: newsRestriction(release),
      sample: true,
    };
  });
}

export const WEEK_EVENTS: readonly CalendarEvent[] = toEvents(WEEK_ITEMS);

/**
 * Lab only: one sample week showing every news-rule state (risk_management §4), so each row
 * type can be seen and captured. Not part of the fixture month.
 */
const RULE_STATE_ITEMS: readonly CalendarItem[] = [
  { currency: "USD", date: "2026-11-16", time: "06:00", name: "CPI m/m" },
  { currency: "USD", date: "2026-11-17", time: "08:00", name: "CPI m/m" },
  { currency: "USD", date: "2026-11-17", time: "08:00", name: "Core CPI m/m" },
  { currency: "EUR", date: "2026-11-17", time: "13:15", name: "Main Refinancing Rate" },
  { currency: "USD", date: "2026-11-18", time: "13:30", name: "Retail Sales m/m" },
  { currency: "USD", date: "2026-11-18", time: "13:30", name: "Core Retail Sales m/m" },
  { currency: "USD", date: "2026-11-18", time: "19:00", name: "FOMC Meeting Minutes" },
  { currency: "USD", date: "2026-11-19", time: "19:00", name: "Federal Funds Rate" },
  { currency: "USD", date: "2026-11-19", time: "19:00", name: "FOMC Statement" },
  { currency: "CAD", date: "2026-11-20", time: "13:30", name: "Employment Change" },
  { currency: "USD", date: "2026-11-20", time: "15:00", name: "Prelim UoM Consumer Sentiment" },
];

export const RULE_STATE_EVENTS: readonly CalendarEvent[] = toEvents(RULE_STATE_ITEMS);

export interface NoteTemplate {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly isDefault: boolean;
  /** Plain text; [brackets] are the placeholders to fill. */
  readonly body: string;
}

/** audit_rubric.md §3, verbatim (a test checks it against the doc). */
export const MEMO_TEMPLATE_BODY = `PRE-MARKET BIAS MEMO — [Day, Date]

📅 News: [events + UK times] → [Session status: clear | no entries before X | session blocked]

💵 DXY
- HTF draw: [Daily — PDH/PDL, PWH/PWL, Daily FVG/OB]
- M15: [phase + bias]
- Liquidity map: [Asia H/L, London H/L, PDH/PDL, PWH/PWL, M15 equal highs/lows — which are already swept]
- Needed for confirmation: [EUR/USD long = DXY sweeps X high | EUR/USD short = DXY sweeps X low | USD/CAD mirrors DXY] — M15 close back inside before entry

🇪🇺 EUR/USD
- HTF draw: [PDH/PDL, PWH/PWL, Daily FVG/OB]
- M15: [phase] → bias [long / short]
- Asia range: [H] / [L] → swept: [none / high / low / both]
- Key POIs (M15): [strong / broad, with levels]
- FRVP: [LVN / VAH / VAL levels]
- Eligible models: [SLQ / SMC / SMC 2.0 + why, per playbook §4]

🇨🇦 USD/CAD
- (same structure)

🎯 Plan
- London: [model + scenario + trigger to wait for]
- New York: [model + scenario, London H/L to watch]
- Invalidation: [what kills the bias]`;

/** The star review table of design-direction §2.7 (Star, Result, Reason), one row per rubric star. */
const REVIEW_TEMPLATE_BODY = ["Star | Result | Reason", ...RUBRIC_STARS.map((s) => `${s.numeral} · ${s.name} | [Pass / Fail] | [Reason]`)].join("\n");

export const NOTE_TEMPLATES: readonly NoteTemplate[] = [
  { id: "memo", name: "Pre-Market Bias Memo", source: "Audit rubric §3", isDefault: true, body: MEMO_TEMPLATE_BODY },
  { id: "review", name: "Trade review (star table)", source: "Your review note", isDefault: false, body: REVIEW_TEMPLATE_BODY },
];
