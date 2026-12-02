/**
 * Recaps (Phase 5D, design-direction §2.8 "Recaps & Insights"; feature-parity "Recaps"): computed
 * from the trades on read, never by AI. A weekly recap is due on the Monday after a Mon–Fri week
 * with 4 or more trades; a monthly recap once the month has ended (core `dueRecaps`). These are the
 * shapes the list and the recap page draw, shared by the lab (fixture month) and the app.
 */
import { isDayKey, type FixFirst } from "@chartemis/core";
import type { RepAmount } from "./figures";

export type RecapKind = "weekly" | "monthly";

/** A recap's id in links: `weekly-2026-11-02`, `monthly-2026-11-01`. */
export const recapId = (kind: RecapKind, from: string) => `${kind}-${from}`;
const ID = /^(weekly|monthly)-(\d{4}-\d{2}-\d{2})$/;
export function parseRecapId(id: string): { readonly kind: RecapKind; readonly from: string } | null {
  const m = ID.exec(id);
  return m && isDayKey(m[2]!) ? { kind: m[1] as RecapKind, from: m[2]! } : null;
}

export interface RepRecapSummary {
  readonly id: string;
  readonly kind: RecapKind;
  /** "Week of 2 Nov", "November 2026". */
  readonly label: string;
  /** The day it was due, as shown ("Mon 9 Nov 2026"); "—" for a sample. */
  readonly created: string;
  /** "2–6 Nov 2026". */
  readonly rangeLabel: string;
  readonly trades: number;
  /** The accounts it covers, as shown. */
  readonly accountLabel: string;
  /** A labelled sample (the lab's unfinished month). */
  readonly sample: boolean;
  readonly viewed: boolean;
  readonly href: string;
}

export interface RepRecapLine {
  readonly name: string;
  readonly trades: number;
  /** Over trades with an R; null with none. */
  readonly winRatePct: number | null;
  readonly avgR: number | null;
}

export interface RepRecapRuleBreak {
  readonly id: string;
  readonly href: string;
  /** "3 Nov · EUR/USD short · SLQ". */
  readonly title: string;
  readonly r: number | null;
  /** The missed hard rule, else the failed sections. */
  readonly reason: string;
}

export interface RepRecap extends RepRecapSummary {
  readonly stats: {
    readonly trades: number;
    readonly net: RepAmount;
    readonly winRatePct: number | null;
    readonly profitFactor: number | null;
    readonly expectancyR: number | null;
    readonly expectancyTrades: number;
  };
  /** Pooled Discipline over the period's graded rule-following trades (Q139, Q140). */
  readonly discipline: { readonly score: number | null; readonly graded: number };
  readonly byModel: readonly RepRecapLine[];
  readonly bySetup: readonly RepRecapLine[];
  readonly ruleBreaks: { readonly trades: readonly RepRecapRuleBreak[]; readonly netR: number | null };
  readonly recurringMistakes: readonly { readonly value: string; readonly trades: number }[];
  readonly fixFirst: FixFirst;
  /** A Mistakes tag's description, for its chip's tooltip. */
  readonly mistakeDescriptions: Readonly<Record<string, string>>;
  /** Where "All recaps" goes. */
  readonly backHref: string;
}
