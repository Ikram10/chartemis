import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { unitFor } from "@/lib/view-mode";
import { chartTheme } from "./chart-theme";
import { ExtremeLabel, extremes, roomBelow, type DailyPoint } from "./series-charts";

describe("extremes (daily bars' labels)", () => {
  it("finds the best day above zero and the worst below, skipping empty days", () => {
    expect(extremes([{ plotted: 1 }, { plotted: null }, { plotted: -2 }, { plotted: 3 }, { plotted: -0.5 }])).toEqual({ best: 3, worst: 2 });
  });
  it("labels no worst day when nothing lost, and no best when nothing won", () => {
    expect(extremes([{ plotted: 1 }, { plotted: 2 }])).toEqual({ best: 1, worst: null });
    expect(extremes([{ plotted: -1 }, { plotted: null }])).toEqual({ best: null, worst: 0 });
  });
  it("labels the true best and worst days on a 5-day week with a mid-week trades: 0 day", () => {
    const week: DailyPoint[] = [
      { day: "Mon", r: -1.06, trades: 1 },
      { day: "Tue", r: 0, trades: 0 },
      { day: "Wed", r: 0.45, trades: 1 },
      { day: "Thu", r: 4.18, trades: 2 },
      { day: "Fri", r: -0.06, trades: 1 },
    ];
    const points = week.map((p) => ({ ...p, plotted: p.trades === 0 ? null : p.r }));
    const { best, worst } = extremes(points);
    const byDay = new Map(points.map((p) => [p.day, p]));
    const bestDay = best === null ? null : points[best]!.day;
    const worstDay = worst === null ? null : points[worst]!.day;
    const unit = unitFor("r");

    // Recharts skips null bars (Tue) when numbering LabelList callbacks, so Fri gets index 3 (which equals `best`).
    const renderedBars = points.filter((p) => p.plotted !== null);
    const labels = renderedBars.map((p, shiftedIndex) => ({
      day: p.day,
      shiftedIndex,
      markup: renderToStaticMarkup(
        createElement(ExtremeLabel, {
          x: shiftedIndex * 60,
          y: p.plotted! > 0 ? 40 : 120,
          width: 30,
          height: 40,
          value: p.day,
          bestDay,
          worstDay,
          byDay,
          unit,
        }),
      ),
    }));

    expect(best).toBe(3);
    expect(labels.find((l) => l.day === "Fri")?.shiftedIndex).toBe(3);
    // Thursday (+4.18R) is labelled in win colour; Monday (−1.06R) in loss colour; Wed & Fri are unlabelled.
    expect(labels.find((l) => l.day === "Thu")?.markup).toContain(`fill="${chartTheme.colors.win}"`);
    expect(labels.find((l) => l.day === "Thu")?.markup).toContain("+4.18R");
    expect(labels.find((l) => l.day === "Mon")?.markup).toContain(`fill="${chartTheme.colors.loss}"`);
    expect(labels.find((l) => l.day === "Mon")?.markup).toContain("−1.06R");
    expect(labels.find((l) => l.day === "Wed")?.markup).toBe("");
    expect(labels.find((l) => l.day === "Fri")?.markup).toBe("");
  });
});

describe("roomBelow", () => {
  const axis = { domain: [-2, 4] as [number, number], ticks: [-2, -1, 0, 1, 2, 3, 4] };
  it("adds one step when the worst day reaches the floor", () => {
    expect(roomBelow(axis, -2)).toEqual({ domain: [-3, 4], ticks: [-3, -2, -1, 0, 1, 2, 3, 4] });
    expect(roomBelow(axis, -1.6)).toEqual({ domain: [-3, 4], ticks: [-3, -2, -1, 0, 1, 2, 3, 4] });
  });
  it("leaves the axis when there is room or no losing day", () => {
    expect(roomBelow(axis, -1.4)).toBe(axis);
    expect(roomBelow(axis, null)).toBe(axis);
  });
});
