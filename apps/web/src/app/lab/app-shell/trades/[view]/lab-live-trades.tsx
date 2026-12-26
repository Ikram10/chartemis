"use client";

import type { Instrument } from "@chartemis/core";
import { CalendarDays, X } from "lucide-react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { PAGE_GUTTER, PAGE_WIDTH } from "@/components/shell/page-width";
import { useLabPremiumPreview } from "@/components/shell/use-premium-design";
import { StepsProvider } from "@/components/steps-context";
import { LivePeriodsView, LiveViewTabs } from "@/components/trades/live-periods";
import { LiveTradesPanel } from "@/components/trades/live-trade-table";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_LIST_ACCOUNT, LAB_LIST_ROWS, LAB_LIST_SLUG } from "@/lab/app-shell-trades-list";
import { LiveFilterChips } from "@/components/filters/live-filter-bar";
import { buildFilterSpec } from "@/lib/analytics/filter-params";
import { LAB_FILTER_SOURCES } from "@/lab/filter-data";
import { Suspense } from "react";
import Link from "@/components/ui/link";
import type { Route } from "next";
import { LAB_LIVE_INSIGHTS_BY_DAY } from "@/lab/insights-live";
import { FTMO_ACCOUNT, toSelectorAccount } from "@/lab/settings-data";
import type { TradeListRow } from "@/lib/trades/mapping";
import { pageSteps } from "@/lib/steps";
import { periodFigures, tradingDays, tradingWeeks, type PeriodAccount } from "@/lib/trades/periods";
import { cn } from "@/lib/utils";

const HREFS = { day: "/lab/app-shell/trades/day", week: "/lab/app-shell/trades/week", table: "/lab/app-shell/trades/table" } as const;
const TZ = "Europe/London";
const SPEC = buildFilterSpec(LAB_FILTER_SOURCES);

const GBP_EDGE_ACCOUNT: PeriodAccount = {
  id: "00000000-0000-4000-8000-000000000099",
  currency: "GBP",
  breakevenR: 0.1,
  startBalance: 50000,
};

/**
 * S2A edge-state fixture rows covering losing week, breakeven week, missing R (no stop),
 * 7-day weekend trading week, large values, longer symbols, discretionary, ungraded, rule break,
 * and mixed-currency scenarios without altering the primary fixture month.
 */
function buildWeekStateRows(mixedCurrencies: boolean): { rows: readonly TradeListRow[]; accounts: readonly PeriodAccount[] } {
  const baseRow = LAB_LIST_ROWS[0]!;
  const ruleBreakRow = LAB_LIST_ROWS.find((r) => r.rating?.automaticFail) ?? LAB_LIST_ROWS[1]!;
  const aPlusRow = LAB_LIST_ROWS.find((r) => r.rating?.stored?.aPlus) ?? LAB_LIST_ROWS[0]!;
  const rows: TradeListRow[] = [
    // Week 1 (23 – 29 Nov 2026): 7-day week with Saturday & Sunday trades, large positive/negative, missing R, discretionary, ungraded
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9100-000000000001",
      symbol: "US100.CASH",
      instrumentId: "US100.CASH",
      openedAt: "2026-11-23T09:15:00.000Z",
      closedAt: "2026-11-23T11:30:00.000Z",
      net: 14820.5,
      gross: 14900,
      commission: 79.5,
      r: 4.12,
      result: "win",
    },
    {
      ...ruleBreakRow,
      id: "00000000-0000-4000-9100-000000000002",
      symbol: "XAUUSD.PRO",
      instrumentId: "XAUUSD.PRO",
      openedAt: "2026-11-24T13:05:00.000Z",
      closedAt: "2026-11-24T14:20:00.000Z",
      net: -11240.75,
      gross: -11180,
      commission: 60.75,
      r: -3.15,
      result: "loss",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9100-000000000003",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-25T08:00:00.000Z",
      closedAt: "2026-11-25T09:45:00.000Z",
      net: 640,
      gross: 680,
      commission: 40,
      r: null,
      rStatus: "no-stop",
      stop: null,
      result: null,
      graded: false,
      rating: null,
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9100-000000000004",
      symbol: "BTCUSD",
      instrumentId: "BTCUSD",
      openedAt: "2026-11-28T10:00:00.000Z",
      closedAt: "2026-11-28T12:10:00.000Z",
      net: 45,
      gross: 65,
      commission: 20,
      r: 0.04,
      result: "breakeven",
      discretionary: true,
      graded: true,
      rating: null,
    },
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9100-000000000005",
      accountId: mixedCurrencies ? GBP_EDGE_ACCOUNT.id : LAB_LIST_ACCOUNT.id,
      symbol: "ETHUSD",
      instrumentId: "ETHUSD",
      openedAt: "2026-11-29T16:00:00.000Z",
      closedAt: "2026-11-29T18:30:00.000Z",
      net: 1250,
      gross: 1280,
      commission: 30,
      r: 1.25,
      result: "win",
    },
    // Week 2 (16 – 20 Nov 2026): Losing week
    {
      ...ruleBreakRow,
      id: "00000000-0000-4000-9100-000000000006",
      openedAt: "2026-11-17T08:30:00.000Z",
      closedAt: "2026-11-17T10:00:00.000Z",
      net: -2450,
      gross: -2400,
      commission: 50,
      r: -2.45,
      result: "loss",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9100-000000000007",
      openedAt: "2026-11-19T14:00:00.000Z",
      closedAt: "2026-11-19T15:00:00.000Z",
      net: 400,
      gross: 440,
      commission: 40,
      r: 0.4,
      result: "win",
      graded: false,
      rating: null,
    },
    // Week 3 (9 – 13 Nov 2026): Breakeven week
    {
      ...baseRow,
      id: "00000000-0000-4000-9100-000000000008",
      openedAt: "2026-11-10T09:00:00.000Z",
      closedAt: "2026-11-10T10:15:00.000Z",
      net: 25,
      gross: 50,
      commission: 25,
      r: 0.03,
      result: "breakeven",
      graded: false,
      rating: null,
    },
    // Week 4 (26 – 30 Oct 2026): Prior month trade so Calendar Previous/Next month navigation is exercised
    {
      ...baseRow,
      id: "00000000-0000-4000-9100-000000000009",
      openedAt: "2026-10-29T09:00:00.000Z",
      closedAt: "2026-10-29T10:30:00.000Z",
      net: -500,
      gross: -460,
      commission: 40,
      r: -0.5,
      result: "loss",
      graded: false,
      rating: null,
    },
  ];
  return {
    rows,
    accounts: mixedCurrencies ? [LAB_LIST_ACCOUNT, GBP_EDGE_ACCOUNT] : [LAB_LIST_ACCOUNT],
  };
}

/**
 * S2B multi-trade and edge-state Day fixture rows exercised through the real `tradingDays` &
 * `periodFigures` pipeline: drawdown->recovery, positive->negative, consistently profitable,
 * overnight crossing day boundary, mixed R + missing-R, no valid R, breakeven + mixed steps/units,
 * open position only, discretionary, ungraded, rule breaks, large values, long symbols, prior month,
 * and optional mixed currencies (USD + GBP).
 */
function buildDayStateRows(mixedCurrencies: boolean): { rows: readonly TradeListRow[]; accounts: readonly PeriodAccount[] } {
  const baseRow = LAB_LIST_ROWS[0]!;
  const ruleBreakRow = LAB_LIST_ROWS.find((r) => r.rating?.automaticFail) ?? LAB_LIST_ROWS[1]!;
  const aPlusRow = LAB_LIST_ROWS.find((r) => r.rating?.stored?.aPlus) ?? LAB_LIST_ROWS[0]!;
  const rows: TradeListRow[] = [
    // Day 1 (29 Nov 2026): Multi-trade drawdown -> recovery (4 closed trades: -0.95R -> -1.60R -> +0.80R -> +2.65R) + 1 missed
    {
      ...ruleBreakRow,
      id: "00000000-0000-4000-9200-000000000001",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      direction: "short",
      openedAt: "2026-11-29T08:15:00.000Z",
      closedAt: "2026-11-29T09:05:00.000Z",
      net: -2375,
      gross: -2325,
      commission: 50,
      r: -0.95,
      result: "loss",
    },
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000002",
      symbol: "GBPUSD",
      instrumentId: "GBPUSD",
      direction: "long",
      openedAt: "2026-11-29T09:30:00.000Z",
      closedAt: "2026-11-29T10:40:00.000Z",
      net: -1625,
      gross: -1580,
      commission: 45,
      r: -0.65,
      result: "loss",
    },
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000003",
      symbol: "US100.CASH",
      instrumentId: "US100.CASH",
      direction: "long",
      openedAt: "2026-11-29T11:15:00.000Z",
      closedAt: "2026-11-29T13:00:00.000Z",
      net: 12480.5,
      gross: 12560,
      commission: 79.5,
      r: 2.4,
      result: "win",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000004",
      symbol: "XAUUSD.PRO",
      instrumentId: "XAUUSD.PRO",
      direction: "short",
      openedAt: "2026-11-29T14:10:00.000Z",
      closedAt: "2026-11-29T15:45:00.000Z",
      net: 4625,
      gross: 4685,
      commission: 60,
      r: 1.85,
      result: "win",
      discretionary: true,
      graded: true,
      rating: null,
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000005",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      tradeType: "missed",
      openedAt: "2026-11-29T16:15:00.000Z",
      closedAt: null,
      net: null,
      gross: null,
      commission: 0,
      r: null,
      rStatus: "missed",
      result: null,
      graded: false,
      rating: null,
    },
    // Day 2 (28 Nov 2026): Positive start followed by negative close (3 closed trades: +1.40R -> -0.50R -> -1.85R)
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000006",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-28T08:00:00.000Z",
      closedAt: "2026-11-28T09:15:00.000Z",
      net: 3500,
      gross: 3550,
      commission: 50,
      r: 1.4,
      result: "win",
    },
    {
      ...ruleBreakRow,
      id: "00000000-0000-4000-9200-000000000007",
      symbol: "XAUUSD.PRO",
      instrumentId: "XAUUSD.PRO",
      openedAt: "2026-11-28T10:20:00.000Z",
      closedAt: "2026-11-28T11:45:00.000Z",
      net: -9840.25,
      gross: -9780,
      commission: 60.25,
      r: -1.9,
      result: "loss",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000008",
      symbol: "USDCAD",
      instrumentId: "USDCAD",
      openedAt: "2026-11-28T13:30:00.000Z",
      closedAt: "2026-11-28T14:50:00.000Z",
      net: -3375,
      gross: -3325,
      commission: 50,
      r: -1.35,
      result: "loss",
      graded: false,
      rating: null,
    },
    // Day 3 (27 Nov 2026): Consistently profitable multi-trade day (3 closed trades: +0.85R -> +2.10R -> +3.60R)
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000009",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-27T07:45:00.000Z",
      closedAt: "2026-11-27T08:50:00.000Z",
      net: 850,
      gross: 890,
      commission: 40,
      r: 0.85,
      result: "win",
    },
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000010",
      accountId: mixedCurrencies ? GBP_EDGE_ACCOUNT.id : LAB_LIST_ACCOUNT.id,
      symbol: "GBPUSD",
      instrumentId: "GBPUSD",
      openedAt: "2026-11-27T10:00:00.000Z",
      closedAt: "2026-11-27T11:30:00.000Z",
      net: 1250,
      gross: 1290,
      commission: 40,
      r: 1.25,
      result: "win",
    },
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000011",
      symbol: "USDCAD",
      instrumentId: "USDCAD",
      openedAt: "2026-11-27T13:15:00.000Z",
      closedAt: "2026-11-27T15:00:00.000Z",
      net: 1500,
      gross: 1545,
      commission: 45,
      r: 1.5,
      result: "win",
    },
    // Day 4 (26 Nov 2026): Overnight trade crossing day boundary (opened 25 Nov 21:30 -> closed 26 Nov 08:45) + two intraday trades
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000012",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-25T21:30:00.000Z",
      closedAt: "2026-11-26T08:45:00.000Z",
      net: 1420,
      gross: 1475,
      commission: 40,
      swap: -15,
      r: 1.42,
      result: "win",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000013",
      symbol: "GBPUSD",
      instrumentId: "GBPUSD",
      openedAt: "2026-11-26T10:15:00.000Z",
      closedAt: "2026-11-26T11:30:00.000Z",
      net: -420,
      gross: -380,
      commission: 40,
      r: -0.42,
      result: "loss",
      graded: false,
      rating: null,
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000021",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-26T13:00:00.000Z",
      closedAt: "2026-11-26T14:10:00.000Z",
      net: 310,
      gross: 350,
      commission: 40,
      r: 0.31,
      result: "win",
      graded: false,
      rating: null,
    },
    // Day 5 (25 Nov 2026): Day containing BOTH R and missing-R (no-stop) trades
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9200-000000000014",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-25T08:10:00.000Z",
      closedAt: "2026-11-25T09:20:00.000Z",
      net: 1200,
      gross: 1240,
      commission: 40,
      r: 1.2,
      result: "win",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000015",
      symbol: "USDCAD",
      instrumentId: "USDCAD",
      openedAt: "2026-11-25T11:00:00.000Z",
      closedAt: "2026-11-25T12:30:00.000Z",
      net: 640,
      gross: 680,
      commission: 40,
      r: null,
      rStatus: "no-stop",
      stop: null,
      result: null,
      graded: false,
      rating: null,
    },
    // Day 6 (24 Nov 2026): Day with NO valid R figures (three missing-stop trades, +850.00 together -> money curve fallback)
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000016",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-24T09:00:00.000Z",
      closedAt: "2026-11-24T10:30:00.000Z",
      net: 600,
      gross: 640,
      commission: 40,
      r: null,
      rStatus: "no-stop",
      stop: null,
      result: null,
      graded: false,
      rating: null,
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000022",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-24T11:00:00.000Z",
      closedAt: "2026-11-24T11:40:00.000Z",
      net: -150,
      gross: -110,
      commission: 40,
      r: null,
      rStatus: "no-stop",
      stop: null,
      result: null,
      graded: false,
      rating: null,
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000023",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-24T13:00:00.000Z",
      closedAt: "2026-11-24T14:20:00.000Z",
      net: 400,
      gross: 440,
      commission: 40,
      r: null,
      rStatus: "no-stop",
      stop: null,
      result: null,
      graded: false,
      rating: null,
    },
    // Day 7 (23 Nov 2026): Breakeven day + mixed instruments & price steps (lots/pips + contracts/ticks)
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000017",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-23T08:30:00.000Z",
      closedAt: "2026-11-23T09:45:00.000Z",
      net: 25,
      gross: 55,
      commission: 30,
      r: 0.02,
      result: "breakeven",
      sizeUnit: "lot",
      stepName: "pip",
      graded: false,
      rating: null,
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000018",
      symbol: "ESZ26",
      instrumentId: "ESZ26",
      openedAt: "2026-11-23T14:00:00.000Z",
      closedAt: "2026-11-23T15:10:00.000Z",
      net: 20,
      gross: 45,
      commission: 25,
      r: 0.02,
      result: "breakeven",
      sizeUnit: "contract",
      stepName: "tick",
      graded: false,
      rating: null,
    },
    // Day 8 (22 Nov 2026): Open position only (no closed trades -> "No closed trades" chart state)
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000019",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-11-22T09:00:00.000Z",
      closedAt: null,
      net: null,
      gross: null,
      commission: 0,
      r: null,
      rStatus: "no-stop",
      result: null,
      graded: false,
      rating: null,
    },
    // Day 9 (29 Oct 2026): Prior month trade so Calendar Previous/Next month navigation is exercised
    {
      ...baseRow,
      id: "00000000-0000-4000-9200-000000000020",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      openedAt: "2026-10-29T09:00:00.000Z",
      closedAt: "2026-10-29T10:30:00.000Z",
      net: -500,
      gross: -460,
      commission: 40,
      r: -0.5,
      result: "loss",
      graded: false,
      rating: null,
    },
  ];
  return {
    rows,
    accounts: mixedCurrencies ? [LAB_LIST_ACCOUNT, GBP_EDGE_ACCOUNT] : [LAB_LIST_ACCOUNT],
  };
}

/**
 * S2C dedicated Table fixtures:
 * - `table-states`: 101 uniquely identified rows (12 primary fixture rows with real slugs + 89
 *   deterministic synthetic rows with inert destinations). Exactly 51 rows match `"london-sweep"`
 *   (49 live + 1 missed + 1 sample), exercising 25/50/100 pagination, page-2 CSV parity, summary
 *   population rules, and all edge record types (A+, rule break, discretionary, ungraded, missed,
 *   sample, open, no stop, breakeven, long symbols/models, large signed values, stable ties).
 * - `table-mixed-currencies`: USD + GBP accounts combined with mixed price steps (pips + ticks /
 *   lots + contracts) to exercise money/percent/R/pips/privacy modes and fallback rules.
 */
function buildTableStateRows(mixedCurrencies: boolean): { rows: readonly TradeListRow[]; accounts: readonly PeriodAccount[] } {
  const baseRow = LAB_LIST_ROWS[0]!;
  const ruleBreakRow = LAB_LIST_ROWS.find((r) => r.rating?.automaticFail) ?? LAB_LIST_ROWS[1]!;
  const aPlusRow = LAB_LIST_ROWS.find((r) => r.rating?.stored?.aPlus) ?? LAB_LIST_ROWS[0]!;

  if (mixedCurrencies) {
    const rows: TradeListRow[] = [
      {
        ...aPlusRow,
        id: "00000000-0000-4000-9400-000000000001",
        accountId: LAB_LIST_ACCOUNT.id,
        symbol: "EURUSD",
        instrumentId: "EURUSD",
        direction: "long",
        openedAt: "2026-11-29T08:15:00.000Z",
        closedAt: "2026-11-29T09:40:00.000Z",
        net: 2450,
        gross: 2500,
        commission: 50,
        r: 2.45,
        pips: 24.5,
        sizeUnit: "lot",
        stepName: "pip",
        result: "win",
      },
      {
        ...ruleBreakRow,
        id: "00000000-0000-4000-9400-000000000002",
        accountId: GBP_EDGE_ACCOUNT.id,
        symbol: "GBPUSD",
        instrumentId: "GBPUSD",
        direction: "short",
        openedAt: "2026-11-28T13:10:00.000Z",
        closedAt: "2026-11-28T14:25:00.000Z",
        net: -1180.5,
        gross: -1140,
        commission: 40.5,
        r: -1.18,
        pips: -14.2,
        sizeUnit: "lot",
        stepName: "pip",
        result: "loss",
      },
      {
        ...aPlusRow,
        id: "00000000-0000-4000-9400-000000000003",
        accountId: LAB_LIST_ACCOUNT.id,
        symbol: "ESZ26",
        instrumentId: "ESZ26",
        direction: "long",
        openedAt: "2026-11-27T14:30:00.000Z",
        closedAt: "2026-11-27T15:50:00.000Z",
        net: 1875,
        gross: 1900,
        commission: 25,
        r: 1.88,
        pips: 38.0,
        sizeUnit: "contract",
        stepName: "tick",
        result: "win",
      },
      {
        ...baseRow,
        id: "00000000-0000-4000-9400-000000000004",
        accountId: GBP_EDGE_ACCOUNT.id,
        symbol: "NQZ26",
        instrumentId: "NQZ26",
        direction: "short",
        openedAt: "2026-11-26T15:05:00.000Z",
        closedAt: "2026-11-26T16:15:00.000Z",
        net: 620,
        gross: 645,
        commission: 25,
        r: null,
        rStatus: "no-stop",
        stop: null,
        pips: 16.0,
        sizeUnit: "contract",
        stepName: "tick",
        result: null,
        graded: false,
        rating: null,
      },
      {
        ...baseRow,
        id: "00000000-0000-4000-9400-000000000005",
        accountId: GBP_EDGE_ACCOUNT.id,
        symbol: "EURUSD",
        instrumentId: "EURUSD",
        direction: "long",
        openedAt: "2026-11-25T08:45:00.000Z",
        closedAt: "2026-11-25T09:55:00.000Z",
        net: 35,
        gross: 60,
        commission: 25,
        r: 0.04,
        pips: 0.8,
        sizeUnit: "lot",
        stepName: "pip",
        result: "breakeven",
        discretionary: true,
        graded: true,
        rating: null,
      },
      ...LAB_LIST_ROWS.slice(0, 3),
    ];
    return {
      rows,
      accounts: [LAB_LIST_ACCOUNT, GBP_EDGE_ACCOUNT],
    };
  }

  // 10 edge rows (all tagged with "london-sweep": 8 live + 1 missed + 1 sample)
  const edgeRows: TradeListRow[] = [
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9300-000000000001",
      symbol: "US100.CASH",
      instrumentId: "US100.CASH",
      direction: "long",
      modelName: "Institutional Liquidity Sweep Model",
      window: "8 - 9am",
      openedAt: "2026-11-29T08:15:00.000Z",
      closedAt: "2026-11-29T10:30:00.000Z",
      net: 14820.5,
      gross: 14900,
      commission: 79.5,
      r: 4.12,
      pips: 148.2,
      result: "win",
      tagValues: ["london-sweep", "pro trend"],
      noteText: "london-sweep high-conviction continuation after Asia sweep",
    },
    {
      ...ruleBreakRow,
      id: "00000000-0000-4000-9300-000000000002",
      symbol: "XAUUSD.PRO",
      instrumentId: "XAUUSD.PRO",
      direction: "short",
      modelName: "SLQ",
      window: "12 - 1pm",
      openedAt: "2026-11-28T12:20:00.000Z",
      closedAt: "2026-11-28T13:45:00.000Z",
      net: -11240.75,
      gross: -11180,
      commission: 60.75,
      r: -3.15,
      pips: -112.4,
      result: "loss",
      tagValues: ["london-sweep", "market chased"],
      noteText: "london-sweep chased entry outside plan",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000003",
      symbol: "GBPUSD",
      instrumentId: "GBPUSD",
      direction: "long",
      modelName: "Traditional SMC",
      window: "9 - 10am",
      openedAt: "2026-11-27T09:10:00.000Z",
      closedAt: "2026-11-27T10:25:00.000Z",
      net: 1120,
      gross: 1160,
      commission: 40,
      r: 1.12,
      pips: 14.5,
      result: "win",
      discretionary: true,
      graded: true,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep discretionary tape read",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000004",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      direction: "short",
      modelName: "SMC 2.0",
      window: "1 - 2pm",
      openedAt: "2026-11-26T13:05:00.000Z",
      closedAt: "2026-11-26T14:20:00.000Z",
      net: 540,
      gross: 580,
      commission: 40,
      r: 0.54,
      pips: 7.2,
      result: "win",
      graded: false,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep synthetic ungraded live trade",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000005",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      direction: "long",
      modelName: "SLQ",
      window: "8 - 9am",
      openedAt: "2026-11-25T08:30:00.000Z",
      closedAt: null,
      net: null,
      gross: null,
      commission: 0,
      r: null,
      rStatus: "no-stop",
      stop: null,
      pips: null,
      result: null,
      graded: false,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep open position still running",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000006",
      symbol: "USDCAD",
      instrumentId: "USDCAD",
      direction: "short",
      modelName: null,
      window: "2 - 3pm",
      openedAt: "2026-11-24T14:15:00.000Z",
      closedAt: "2026-11-24T15:30:00.000Z",
      net: 640,
      gross: 680,
      commission: 40,
      r: null,
      rStatus: "no-stop",
      stop: null,
      pips: 8.4,
      result: null,
      graded: false,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep closed without initial stop",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000007",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      direction: "long",
      modelName: "SLQ",
      window: "7 - 8am",
      openedAt: "2026-11-23T07:45:00.000Z",
      closedAt: "2026-11-23T08:40:00.000Z",
      net: 35,
      gross: 65,
      commission: 30,
      r: 0.04,
      pips: 0.9,
      result: "breakeven",
      graded: false,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep breakeven scratch",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000008",
      symbol: "GBPUSD",
      instrumentId: "GBPUSD",
      direction: "short",
      modelName: "SLQ",
      window: "7 - 8am",
      openedAt: "2026-11-23T07:45:00.000Z",
      closedAt: "2026-11-23T09:10:00.000Z",
      net: -420,
      gross: -380,
      commission: 40,
      r: -0.42,
      pips: -5.2,
      result: "loss",
      graded: false,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep timestamp tie-breaker row",
    },
    {
      ...baseRow,
      id: "00000000-0000-4000-9300-000000000009",
      symbol: "GBPUSD",
      instrumentId: "GBPUSD",
      direction: "long",
      tradeType: "missed",
      modelName: "SLQ",
      window: "8 - 9am",
      openedAt: "2026-11-22T08:20:00.000Z",
      closedAt: null,
      net: null,
      gross: null,
      commission: 0,
      r: null,
      rStatus: "missed",
      pips: null,
      result: null,
      graded: false,
      rating: null,
      tagValues: ["london-sweep"],
      noteText: "london-sweep missed limit fill",
    },
    {
      ...aPlusRow,
      id: "00000000-0000-4000-9300-000000000010",
      symbol: "EURUSD",
      instrumentId: "EURUSD",
      direction: "long",
      tradeType: "sample",
      modelName: "SLQ",
      window: "8 - 9am",
      openedAt: "2026-11-21T08:10:00.000Z",
      closedAt: "2026-11-21T09:30:00.000Z",
      net: 2500,
      gross: 2540,
      commission: 40,
      r: 2.5,
      pips: 25.0,
      result: "win",
      tagValues: ["london-sweep"],
      noteText: "london-sweep sample reference trade",
    },
  ];

  // 79 deterministic historical synthetic live rows (41 matching "london-sweep" + 38 non-matching).
  // Combined with the 12 primary LAB_LIST_ROWS + 10 edgeRows above = 101 unique rows total,
  // with exactly 51 matching "london-sweep" (49 live + 1 missed + 1 sample).
  const symbols = ["EURUSD", "USDCAD", "GBPUSD", "AUDUSD"] as const;
  const models = ["SLQ", "Traditional SMC", "SMC 2.0"] as const;
  const windows = ["7 - 8am", "8 - 9am", "9 - 10am", "12 - 1pm", "1 - 2pm"] as const;
  const startMs = Date.UTC(2026, 9, 31, 15, 0, 0); // 31 Oct 2026 15:00 UTC, stepping backward 12h per row
  const historicalRows: TradeListRow[] = [];
  for (let i = 0; i < 79; i++) {
    const num = i + 11;
    const isSweep = i < 41;
    const openMs = startMs - i * 12 * 60 * 60 * 1000;
    const closeMs = openMs + 75 * 60 * 1000;
    const mod = i % 5;
    const r = mod === 0 ? 1.5 : mod === 1 ? -0.9 : mod === 2 ? 0.05 : mod === 3 ? 2.1 : -1.0;
    const net = Math.round(r * 1000 * 100) / 100;
    const result: TradeListRow["result"] = Math.abs(r) <= 0.1 ? "breakeven" : r > 0 ? "win" : "loss";
    const template = mod === 0 ? aPlusRow : mod === 1 ? ruleBreakRow : baseRow;
    const graded = mod === 0 || mod === 1;
    historicalRows.push({
      ...template,
      id: `00000000-0000-4000-9300-${String(num).padStart(12, "0")}`,
      accountId: LAB_LIST_ACCOUNT.id,
      symbol: symbols[i % symbols.length]!,
      instrumentId: symbols[i % symbols.length]!,
      direction: i % 2 === 0 ? "long" : "short",
      tradeType: "live",
      modelName: models[i % models.length]!,
      discretionary: false,
      window: windows[i % windows.length]!,
      openedAt: new Date(openMs).toISOString(),
      closedAt: new Date(closeMs).toISOString(),
      net,
      gross: net + 40,
      commission: 40,
      swap: 0,
      r,
      rStatus: "ok",
      pips: Math.round(r * 12 * 10) / 10,
      result,
      graded,
      rating: graded ? template.rating : null,
      tagValues: isSweep ? ["london-sweep"] : ["ny-continuation"],
      noteText: isSweep ? `london-sweep archive row #${num}` : `ny-continuation archive row #${num}`,
    });
  }

  return {
    rows: [...edgeRows, ...LAB_LIST_ROWS, ...historicalRows],
    accounts: [LAB_LIST_ACCOUNT],
  };
}

export function LabLiveTrades({
  view,
  mixed = false,
  states = false,
  mixedCurrencies = false,
  only,
  subject,
}: {
  view: "day" | "week" | "table";
  mixed?: boolean;
  /** S2A/S2B/S2C edge-state fixture (multi-trade intraday curves, losing, breakeven, missing R, 7-day, 101-row table, discretionary, ungraded, large values). */
  states?: boolean;
  /** S2A/S2B/S2C mixed-currency fixture (USD + GBP accounts). */
  mixedCurrencies?: boolean;
  /** Lab trade ids the URL's filters leave (N05); absent: every trade. */
  only?: readonly string[];
  /** The figure whose evidence the table lists (N05 "Open in Trades"), with a link that drops it. */
  subject?: { readonly name: string; readonly clearHref: string };
}) {
  const labPremium = useLabPremiumPreview();
  const premiumWeek = labPremium && view === "week";
  const premiumDay = labPremium && view === "day";
  const premiumTable = labPremium && view === "table";
  const premiumPeriod = premiumWeek || premiumDay;
  const premiumTrades = premiumPeriod || premiumTable;
  const edgeData = states
    ? view === "table"
      ? buildTableStateRows(mixedCurrencies)
      : view === "day"
        ? buildDayStateRows(mixedCurrencies)
        : buildWeekStateRows(mixedCurrencies)
    : null;
  // `mixed` (V1.2 P0-2): the 18 Nov trade reads as a future (contracts, ticks), so its week/table mixes units and steps.
  const all = edgeData
    ? edgeData.rows
    : mixed
      ? LAB_LIST_ROWS.map((r) => (r.openedAt.startsWith("2026-11-18") ? { ...r, sizeUnit: "contract", stepName: "tick" } : r))
      : LAB_LIST_ROWS;
  const rows = only ? all.filter((r) => only.includes(LAB_LIST_SLUG.get(r.id) ?? "")) : all;
  const accounts = edgeData ? edgeData.accounts : [LAB_LIST_ACCOUNT];
  const options = [FTMO_ACCOUNT].map(toSelectorAccount);
  const selector = <AccountSelector accounts={options} value="all" placement="header" />;
  const steps = pageSteps(
    rows.map((r) => ({
      stepName: (r.stepName ?? null) as Instrument["stepName"] | null,
      sizeUnit: (r.sizeUnit ?? null) as Instrument["unit"] | null,
    })),
  );
  const currencyOf: Record<string, string> = {
    [FTMO_ACCOUNT.id]: "USD",
    ...(mixedCurrencies ? { [GBP_EDGE_ACCOUNT.id]: "GBP" } : {}),
  };
  const startBalanceOf: Record<string, number> = {
    [FTMO_ACCOUNT.id]: LAB_LIST_ACCOUNT.startBalance,
    ...(mixedCurrencies ? { [GBP_EDGE_ACCOUNT.id]: GBP_EDGE_ACCOUNT.startBalance } : {}),
  };
  const calendarDayHref =
    view === "day" && states
      ? mixedCurrencies
        ? "/lab/app-shell/trades/day-mixed-currencies"
        : "/lab/app-shell/trades/day-states"
      : HREFS.day;
  const labTradeHref = (row: TradeListRow) => {
    const slug = LAB_LIST_SLUG.get(row.id);
    return slug ? `/lab/app-shell/trade/${slug}` : null;
  };
  const labGradeHref = (row: TradeListRow) => {
    const slug = LAB_LIST_SLUG.get(row.id);
    return slug ? `/lab/grade/${slug}` : null;
  };
  return (
    <AppShell active="trades" variant="app" now={LAB_NOW} headerAccount={selector}>
      <div
        data-trades-week-gutter={premiumWeek ? "s2a" : undefined}
        data-trades-day-gutter={premiumDay ? "s2b" : undefined}
        data-trades-table-gutter={premiumTable ? "s2c" : undefined}
        className={cn(premiumTrades && PAGE_GUTTER)}
      >
        <div
          data-trades-week-shell={premiumWeek ? "s2a" : undefined}
          data-trades-day-shell={premiumDay ? "s2b" : undefined}
          data-trades-table-shell={premiumTable ? "s2c" : undefined}
          className={cn("flex flex-col", premiumTrades ? cn(PAGE_WIDTH.data, "gap-3 sm:gap-5") : "gap-6")}
        >
          <PageHeader
            title="Trades"
            icon={premiumTrades ? <CalendarDays /> : undefined}
            soon
            dateRange=""
            account={selector}
            viewMode={<ViewModeSwitch currency={mixedCurrencies ? "mixed" : "USD"} percentOff={mixedCurrencies} steps={steps} />}
            actions={<LiveViewTabs view={view} hrefs={HREFS} premium={premiumTrades} />}
            chips={
              only ? (
                <div className="flex flex-wrap items-center gap-2">
                  {subject ? (
                    <span className={cn("type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-1 pl-2.5 max-sm:min-h-10", premiumTable && "pointer-coarse:min-h-11")}>
                      Behind the figure · {subject.name}
                      <Link
                        href={subject.clearHref as Route}
                        aria-label={`Remove behind the figure · ${subject.name}`}
                        className={cn(
                          "inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring max-sm:size-9",
                          premiumTable && "pointer-coarse:size-11",
                        )}
                      >
                        <X aria-hidden strokeWidth={1.5} className="size-3.5" />
                      </Link>
                    </span>
                  ) : null}
                  <Suspense fallback={null}>
                    <LiveFilterChips
                      spec={SPEC}
                      chipClassName={premiumTable ? "pointer-coarse:min-h-11" : undefined}
                      chipButtonClassName={premiumTable ? "pointer-coarse:size-11" : undefined}
                    />
                  </Suspense>
                </div>
              ) : null
            }
          />
          <StepsProvider value={steps}>
            {view === "table" ? (
              <LiveTradesPanel
                rows={rows}
                timeZone={TZ}
                currencyOf={currencyOf}
                startBalanceOf={startBalanceOf}
                gradeBasePath="/lab/grade"
                premium={premiumTable}
                tradeHref={premiumTable ? labTradeHref : undefined}
                gradeHref={premiumTable ? labGradeHref : undefined}
              />
            ) : (
              <LivePeriodsView
                view={view}
                days={tradingDays(rows, accounts, TZ)}
                weeks={view === "week" ? tradingWeeks(rows, accounts, TZ) : []}
                total={periodFigures(rows, accounts)}
                capped={false}
                today={states ? "2026-11-29" : "2026-11-19"}
                table={{
                  timeZone: TZ,
                  currencyOf,
                  startBalanceOf,
                  ...(premiumPeriod
                    ? {
                        tradeHref: labTradeHref,
                        gradeHref: labGradeHref,
                      }
                    : {}),
                }}
                dayHref={calendarDayHref}
                insights={LAB_LIVE_INSIGHTS_BY_DAY}
                premium={premiumPeriod}
              />
            )}
          </StepsProvider>
        </div>
      </div>
    </AppShell>
  );
}
