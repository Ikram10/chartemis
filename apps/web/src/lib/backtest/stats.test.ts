import { describe, expect, it } from "vitest";
import { excursionFigures } from "./stats";


describe("excursionFigures (audit P0-7)", () => {
  it("means MFE and MAE over trades with R; winners kept is each winner's R over its MFE, capped at 1", () => {
    const x = excursionFigures(
      [
        { r: 2, mae: 0.5, mfe: 4 },
        { r: 1, mae: 0.3, mfe: 1 },
        { r: -1.05, mae: 1.1, mfe: 0.6 },
        { r: 0.05, mae: 0.4, mfe: 1.2 },
        { r: null, mae: 0.2, mfe: 3 },
      ],
      0.1,
    );
    expect(x).toEqual({ trades: 4, mfeR: (4 + 1 + 0.6 + 1.2) / 4, maeR: -(0.5 + 0.3 + 1.1 + 0.4) / 4, kept: (0.5 + 1) / 2, winners: 2 });
  });
  it("null with no trade with R; kept null with no winner", () => {
    expect(excursionFigures([{ r: null, mae: -1, mfe: 1 }], 0.1)).toBeNull();
    expect(excursionFigures([{ r: -1, mae: 1, mfe: 0.5 }], 0.1)?.kept).toBeNull();
  });
  it("a winner is past its own breakeven band; exactly on it is not one", () => {
    expect(excursionFigures([{ r: 0.1, mae: 0.2, mfe: 1 }], 0.1)?.winners).toBe(0);
    expect(excursionFigures([{ r: 0.15, mae: 0.2, mfe: 1, breakevenR: 0.2 }], 0.1)?.winners).toBe(0);
    expect(excursionFigures([{ r: 0.15, mae: 0.2, mfe: 1, breakevenR: 0.1 }], 0.1)?.winners).toBe(1);
  });
});
