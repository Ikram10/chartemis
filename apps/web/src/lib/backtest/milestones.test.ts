import { describe, expect, it } from "vitest";
import { sampleMilestone } from "./milestones";

describe("sample milestones (audit P2-3)", () => {
  it("none under 30", () => {
    expect(sampleMilestone(0)).toBeNull();
    expect(sampleMilestone(29)).toBeNull();
  });
  it("30, 50 and 100, exactly on and past", () => {
    expect(sampleMilestone(30)).toEqual({ at: 30, text: "30 trades: enough to compare with live." });
    expect(sampleMilestone(49)?.at).toBe(30);
    expect(sampleMilestone(50)?.at).toBe(50);
    expect(sampleMilestone(99)?.at).toBe(50);
    expect(sampleMilestone(100)?.at).toBe(100);
    expect(sampleMilestone(250)?.at).toBe(100);
  });
});
