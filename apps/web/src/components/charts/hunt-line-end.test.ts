import { describe, expect, it } from "vitest";
import { lastSegmentAngle } from "./hunt-line-end";

describe("lastSegmentAngle", () => {
  it("points right on a flat end, up on a rise and down on a fall (screen y grows downwards)", () => {
    expect(lastSegmentAngle([{ x: 0, y: 10 }, { x: 10, y: 10 }])).toBe(0);
    expect(lastSegmentAngle([{ x: 0, y: 10 }, { x: 10, y: 0 }])).toBeCloseTo(-45);
    expect(lastSegmentAngle([{ x: 0, y: 0 }, { x: 10, y: 10 }])).toBeCloseTo(45);
  });

  it("uses the last two drawable points and is flat with fewer than two", () => {
    expect(lastSegmentAngle([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: null }])).toBe(0);
    expect(lastSegmentAngle([{ x: 5, y: 5 }])).toBe(0);
    expect(lastSegmentAngle(undefined)).toBe(0);
  });
});
