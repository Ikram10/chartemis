/**
 * Lab sample for Check stops (premium plan D4): two imported trades whose file stops look moved,
 * through the same builder as the app (`movedStopRows`). The first is the live 11 Dec USD/CAD case
 * ($4.50 risk, +157R); the second is graded, so a correction offers Re-grade.
 */
import type { GradeTrade } from "@/lib/grading/engine";
import { missingStopRows, movedStopRows, type StopProvenance } from "@/lib/trades/moved-stop-rows";
import { LAB_SETTINGS } from "./trading-settings";

const base = {
  pipSize: 0.0001,
  commission: 15,
  swap: 0,
  balanceBefore: 95_000,
  previous: null,
} as const;

const SAMPLE: GradeTrade[] = [
  {
    ...base,
    slug: "11-dec-usdcad",
    rev: 3,
    pair: "USD/CAD",
    direction: "Long",
    dateLabel: "Fri, 11 Dec 2026",
    openTime: "14:02",
    entry: 1.43465,
    stopField: 1.43463,
    lots: 3.1,
    pipValuePerLot: 6.97,
    gross: 722.22,
    rResult: { kind: "ok", r: 157.06, grossR: 160.5, costR: 3.33, risk: 4.5, stopPips: 0.2, netPnl: 707.22 },
  },
  {
    ...base,
    slug: "8-dec-eurusd",
    rev: 5,
    pair: "EUR/USD",
    direction: "Short",
    dateLabel: "Tue, 8 Dec 2026",
    openTime: "09:41",
    entry: 1.05212,
    stopField: 1.05221,
    lots: 4,
    pipValuePerLot: 10,
    gross: 1_180,
    rResult: { kind: "ok", r: 31.97, grossR: 32.78, costR: 0.42, risk: 36, stopPips: 0.9, netPnl: 1_165 },
    previous: {} as GradeTrade["previous"],
  },
  {
    ...base,
    slug: "4-dec-eurusd",
    rev: 1,
    pair: "EUR/USD",
    direction: "Long",
    dateLabel: "Fri, 4 Dec 2026",
    openTime: "10:15",
    entry: 1.0498,
    stopField: 1.0498,
    lots: 2,
    pipValuePerLot: 10,
    gross: 640,
    net: 625,
    rResult: { kind: "invalid-stop", reason: "stop-equals-entry" },
  },
] as unknown as GradeTrade[];

const PROVENANCE = new Map<string, StopProvenance>([
  ["11-dec-usdcad", { source: "ctrader", stopSource: "inferred", gradedCapPct: null }],
  ["8-dec-eurusd", { source: "ctrader", stopSource: "inferred", gradedCapPct: 1 }],
  ["4-dec-eurusd", { source: "ctrader", stopSource: "inferred", gradedCapPct: null }],
]);

export const LAB_MOVED_STOPS = movedStopRows(SAMPLE, PROVENANCE, LAB_SETTINGS.risk);
/** The sample winner whose stop was moved to breakeven: no R until its initial stop is typed. */
export const LAB_MISSING_STOPS = missingStopRows(SAMPLE, PROVENANCE);
