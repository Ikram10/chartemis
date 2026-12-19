import { Suspense } from "react";
import { AppDashboard } from "@/components/dashboard/app-dashboard";
import { DashboardGrid } from "@/components/dashboard/dashboard-grid";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { LiveKpis } from "@/components/dashboard/live-kpis";
import { ProgressAside } from "@/components/dashboard/progress-card";
import { LabProgress } from "@/components/dashboard/dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { CurrencyProvider } from "@/components/currency-context";
import { LAB_KPIS } from "@/lab/app-shell-trades";
import { LAB_JOURNALED, labDashboardFor } from "@/lab/dashboard-figures";
import { STARTING_BALANCE } from "@/lab/fixtures";
import { calendarMonth, type DashboardFigures } from "@/lib/dashboard/figures";

const BASE = labDashboardFor({}).figures!;

/** Wide-range 0–160R fixture with long financial values, missing-R day, no-stop trade, and low-sample scores. */
const WIDE_160R_FIGURES: DashboardFigures = {
  ...BASE,
  trades: 14,
  withR: 12,
  series: [
    { id: "w1", label: "2 Nov", r: 12.5, money: 12500, pips: 140, result: "win" },
    { id: "w2", label: "4 Nov", r: -4.2, money: -4200, pips: -48, result: "loss" },
    { id: "w3", label: "6 Nov", r: 28.4, money: 28400, pips: 310, result: "win" },
    { id: "w4", label: "9 Nov", r: null, money: 2084.08, pips: 25, result: null },
    { id: "w5", label: "11 Nov", r: 44.8, money: 44800, pips: 495, result: "win" },
    { id: "w6", label: "13 Nov", r: -8.5, money: -8500, pips: -96, result: "loss" },
    { id: "w7", label: "16 Nov", r: 87.0, money: 87000, pips: 920, result: "win" },
  ],
  daily: [
    { key: "2026-11-02", label: "2 Nov", r: 12.5, money: 12500, pips: 140, trades: 2, result: "win" },
    { key: "2026-11-04", label: "4 Nov", r: -4.2, money: -4200, pips: -48, trades: 1, result: "loss" },
    { key: "2026-11-06", label: "6 Nov", r: 28.4, money: 28400, pips: 310, trades: 3, result: "win" },
    { key: "2026-11-09", label: "9 Nov", r: null, money: 2084.08, pips: 25, trades: 1, result: null },
    { key: "2026-11-11", label: "11 Nov", r: 44.8, money: 44800, pips: 495, trades: 3, result: "win" },
    { key: "2026-11-13", label: "13 Nov", r: -8.5, money: -8500, pips: -96, trades: 2, result: "loss" },
    { key: "2026-11-16", label: "16 Nov", r: 87.0, money: 87000, pips: 920, trades: 2, result: "win" },
  ],
  balance: {
    start: STARTING_BALANCE,
    points: [
      { label: "Start", balance: 100000 },
      { label: "2 Nov", balance: 112500 },
      { label: "4 Nov", balance: 108300 },
      { label: "6 Nov", balance: 136700 },
      { label: "9 Nov", balance: 138784.08 },
      { label: "11 Nov", balance: 183584.08 },
      { label: "13 Nov", balance: 175084.08 },
      { label: "16 Nov", balance: 262084.08 },
    ],
  },
  maxDrawdown: { r: -8.5, money: -8500, pct: -4.63, from: "11 Nov", trough: "13 Nov" },
  recent: [
    { id: "16-nov", label: "16 Nov", closed: "16 Nov 14:15", symbol: "EURUSD", r: 87.0, money: 87000, pips: 920, result: "win", letter: "A+", score: { passed: 5, total: 5 }, discretionary: false, graded: true },
    { id: "13-nov", label: "13 Nov", closed: "13 Nov 10:05", symbol: "USDCAD", r: -8.5, money: -8500, pips: -96, result: "loss", letter: "X", score: { passed: 3, total: 5 }, discretionary: false, graded: true },
    { id: "12-oct", label: "9 Nov", closed: "9 Nov 09:20", symbol: "EURUSD", r: null, money: 2084.08, pips: 25, result: null, letter: null, score: null, discretionary: false, graded: false },
    { id: "11-nov", label: "11 Nov", closed: "11 Nov 08:40", symbol: "EURUSD", r: 44.8, money: 44800, pips: 495, result: "win", letter: null, score: null, discretionary: true, graded: true },
  ],
  discipline: {
    score: 64,
    graded: 4,
    discretionary: 1,
    axes: [
      { label: "Bias", name: "Bias", value: 75 },
      { label: "Setup", name: "Setup", value: 50 },
      { label: "Execution", name: "Execution", value: 75 },
      { label: "Management", name: "Management", value: 50 },
    ],
  },
  health: {
    ...BASE.health,
    withR: 6,
  },
};

/** Flat 0R fixture verifying small/flat ranges do not force unnecessary ticks. */
const FLAT_FIGURES: DashboardFigures = {
  ...BASE,
  trades: 3,
  withR: 3,
  series: [
    { id: "f1", label: "3 Nov", r: 0, money: 0, pips: 0, result: "breakeven" },
    { id: "f2", label: "5 Nov", r: 0.04, money: 40, pips: 1, result: "breakeven" },
    { id: "f3", label: "7 Nov", r: -0.04, money: -40, pips: -1, result: "breakeven" },
  ],
  daily: [
    { key: "2026-11-03", label: "3 Nov", r: 0, money: 0, pips: 0, trades: 1, result: "breakeven" },
    { key: "2026-11-05", label: "5 Nov", r: 0.04, money: 40, pips: 1, trades: 1, result: "breakeven" },
    { key: "2026-11-07", label: "7 Nov", r: -0.04, money: -40, pips: -1, trades: 1, result: "breakeven" },
  ],
  balance: {
    start: STARTING_BALANCE,
    points: [
      { label: "Start", balance: 100000 },
      { label: "3 Nov", balance: 100000 },
      { label: "5 Nov", balance: 100040 },
      { label: "7 Nov", balance: 100000 },
    ],
  },
  maxDrawdown: null,
};

/** Negative period fixture. */
const NEGATIVE_FIGURES: DashboardFigures = {
  ...BASE,
  trades: 6,
  withR: 6,
  series: [
    { id: "n1", label: "2 Nov", r: -1.0, money: -1000, pips: -15, result: "loss" },
    { id: "n2", label: "4 Nov", r: -1.05, money: -1050, pips: -16, result: "loss" },
    { id: "n3", label: "6 Nov", r: 0.5, money: 500, pips: 8, result: "win" },
    { id: "n4", label: "10 Nov", r: -1.1, money: -1100, pips: -17, result: "loss" },
    { id: "n5", label: "12 Nov", r: -1.0, money: -1000, pips: -15, result: "loss" },
  ],
  daily: [
    { key: "2026-11-02", label: "2 Nov", r: -1.0, money: -1000, pips: -15, trades: 1, result: "loss" },
    { key: "2026-11-04", label: "4 Nov", r: -1.05, money: -1050, pips: -16, trades: 1, result: "loss" },
    { key: "2026-11-06", label: "6 Nov", r: 0.5, money: 500, pips: 8, trades: 1, result: "win" },
    { key: "2026-11-10", label: "10 Nov", r: -1.1, money: -1100, pips: -17, trades: 2, result: "loss" },
    { key: "2026-11-12", label: "12 Nov", r: -1.0, money: -1000, pips: -15, trades: 1, result: "loss" },
  ],
  balance: {
    start: STARTING_BALANCE,
    points: [
      { label: "Start", balance: 100000 },
      { label: "2 Nov", balance: 99000 },
      { label: "4 Nov", balance: 97950 },
      { label: "6 Nov", balance: 98450 },
      { label: "10 Nov", balance: 97350 },
      { label: "12 Nov", balance: 96350 },
    ],
  },
  maxDrawdown: { r: -3.65, money: -3650, pct: -3.65, from: "Start", trough: "12 Nov" },
};

type GridCase = "wide-160r" | "flat" | "negative" | "no-progress" | "mixed-currency";

async function GridStateBody({ searchParams }: { searchParams: Promise<{ case?: string }> }) {
  const raw = (await searchParams).case;
  const activeCase: GridCase =
    raw === "flat" || raw === "negative" || raw === "no-progress" || raw === "mixed-currency" ? raw : "wide-160r";

  const figures =
    activeCase === "wide-160r"
      ? WIDE_160R_FIGURES
      : activeCase === "flat"
        ? FLAT_FIGURES
        : activeCase === "negative"
          ? NEGATIVE_FIGURES
          : BASE;

  const isMixed = activeCase === "mixed-currency";
  const showProgress = activeCase !== "no-progress";

  return (
    <CurrencyProvider value={isMixed ? "mixed" : "USD"}>
      <AppDashboard
        now={LAB_NOW}
        account={null}
        viewMode={<ViewModeSwitch currency={isMixed ? null : "USD"} />}
        kpis={<LiveKpis k={LAB_KPIS} />}
        widgets={
          <div data-grid-state-case={activeCase}>
            <DashboardGrid
              figures={figures}
              startBalance={isMixed ? null : STARTING_BALANCE}
              tradeHrefBase="/lab/app-shell/trade/"
              progress={showProgress ? <LabProgress todayHref="/lab/app-shell/day" /> : undefined}
              progressAside={showProgress ? <ProgressAside href="/lab/progress" /> : undefined}
              calendar={{
                month: calendarMonth(figures.daily, 2026, 11, LAB_JOURNALED),
                today: 19,
              }}
              balanceNote={isMixed ? "Selected accounts use USD and GBP, so there's no single balance to plot." : undefined}
            />
          </div>
        }
        nextStep={null}
      />
    </CurrencyProvider>
  );
}

/**
 * V4B lab preview edge-state fixture route for DashboardGrid:
 * - `?case=wide-160r` (default): 0–160R cumulative curve, 5–7 ticks, missing-R day, no-stop trade, low-sample scores
 * - `?case=flat`: flat/small-range series
 * - `?case=negative`: negative cumulative curve and deep drawdown
 * - `?case=no-progress`: Progress unavailable (verifies zero empty grid cells across breakpoints)
 * - `?case=mixed-currency`: mixed currency (balance unavailable note, currency falls back to R)
 */
export default function LabDashboardGridStates({
  searchParams,
}: {
  searchParams: Promise<{ case?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <GridStateBody searchParams={searchParams} />
    </Suspense>
  );
}
