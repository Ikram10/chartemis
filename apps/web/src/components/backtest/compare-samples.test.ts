import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LAB_COMPARE_INPUT, LIVE_V2 } from "@/lab/backtest-data";
import { compareView } from "@/lib/backtest/compare";
import { collapseCopies, type CopiesMode } from "@/lib/backtest/live-scope";
import { BacktestCompare } from "./backtest-lab";

vi.mock("./session-grading", () => ({ useSessionGrading: () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  usePathname: () => "/backtest/compare",
  useSearchParams: () => new URLSearchParams(),
}));

const live = (total: number, usable: number) =>
  Array.from({ length: total }, (_, i) => ({ ...LIVE_V2[0]!, id: `live-${i}`, r: i < usable ? 1 : null }));

function render(trades: typeof LAB_COMPARE_INPUT.live, copies?: CopiesMode) {
  const view = compareView({ ...LAB_COMPARE_INPUT, live: trades }, {});
  const liveAccounts = copies && { choices: [], value: "all" as const, copies, copiesFound: 2 };
  return renderToStaticMarkup(createElement(BacktestCompare, { view, liveAccounts }));
}

describe("Compare expectancy samples", () => {
  it("mutes the gap and live expectancy for 8 usable trades out of 25, independently of the backtest", () => {
    const html = render(live(25, 8));
    expect(html).toContain("25 total · 8 with R · 17 excluded");
    expect(html).toContain("Expectancy excludes trades without R");
    expect(html).toContain("12 total · 12 with R");
    expect(html).toContain("first 8 trades with R");
    expect(html).toContain("type-kpi-hero tabular-nums text-muted-foreground");
    expect(html).toMatch(/Expectancy, live<\/dt><dd[^>]*><span[^>]*text-muted-foreground">\+1\.00R/);
    expect(html).toMatch(/>Expectancy<\/td><td[^>]*><span[^>]*text-muted-foreground">\+1\.00R/);
  });

  it("keeps a missing expectancy empty and omits the gap when no live trade has R", () => {
    const html = render(live(25, 0));
    expect(html).toContain("25 total · 0 with R · 25 excluded");
    expect(html).toContain("— no trades with R");
    expect(html).not.toContain("Net R over the first");
  });

  it("emphasises expectancy from 10 trades with R and omits exclusions when all are usable", () => {
    const html = render(live(10, 10));
    expect(html).toContain("10 total · 10 with R");
    expect(html).not.toContain("excluded");
    expect(html).toContain('text-laurel">+1.00R');
  });

  it("uses the selected executions or the first copy of a decision for both counts", () => {
    const each = live(3, 2).map((t, i) => ({ ...t, accountId: String(i), modelId: "slq" }));
    const executions = render(each, "each");
    const decisions = render(collapseCopies(each).kept, "once");
    expect(executions).toContain("Each execution");
    expect(executions).toContain("3 total · 2 with R · 1 excluded");
    expect(decisions).toContain("Once per decision");
    expect(decisions).toContain("1 total · 1 with R");
  });
});
