import { describe, expect, it } from "vitest";
import { movedStopsShare } from "./moved-stops-share";

describe("movedStopsShare", () => {
  const shown = [
    { id: "a", r: 157 },
    { id: "b", r: -1 },
    { id: "c", r: 2 },
    { id: "d", r: null },
  ];
  it("sums the net R of the shown trades whose stop looks moved, losses included", () => {
    expect(movedStopsShare(shown, new Set(["a", "b", "elsewhere"]))).toEqual({ trades: 2, r: 156 });
  });
  it("says nothing when none is shown, or only a trade with no R", () => {
    expect(movedStopsShare(shown, new Set(["elsewhere"]))).toBeNull();
    expect(movedStopsShare(shown, new Set(["d"]))).toBeNull();
  });
});
