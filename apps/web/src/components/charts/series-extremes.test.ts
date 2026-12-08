import { describe, expect, it } from "vitest";
import { extremes, roomBelow } from "./series-charts";

describe("extremes (daily bars' labels)", () => {
  it("finds the best day above zero and the worst below, skipping empty days", () => {
    expect(extremes([{ plotted: 1 }, { plotted: null }, { plotted: -2 }, { plotted: 3 }, { plotted: -0.5 }])).toEqual({ best: 3, worst: 2 });
  });
  it("labels no worst day when nothing lost, and no best when nothing won", () => {
    expect(extremes([{ plotted: 1 }, { plotted: 2 }])).toEqual({ best: 1, worst: null });
    expect(extremes([{ plotted: -1 }, { plotted: null }])).toEqual({ best: null, worst: 0 });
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
