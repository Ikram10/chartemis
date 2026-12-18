import { describe, expect, it } from "vitest";
import { formatPendingGradeBadge, pendingGradeLabel, pendingGradeTooltip } from "./pending-grade";

describe("pending Grade badge formatting", () => {
  it("hides the badge and uses plain labels for null and zero", () => {
    for (const count of [null, 0, -1]) {
      expect(formatPendingGradeBadge(count)).toBeNull();
      expect(pendingGradeLabel(count)).toBe("Grade");
      expect(pendingGradeTooltip(count)).toBe("Grade");
    }
  });

  it("formats single-digit and multi-digit counts up to 99", () => {
    expect(formatPendingGradeBadge(1)).toBe("1");
    expect(pendingGradeLabel(1)).toBe("Grade 1 pending");
    expect(pendingGradeTooltip(1)).toBe("Grade · 1 pending");

    expect(formatPendingGradeBadge(2)).toBe("2");
    expect(pendingGradeLabel(2)).toBe("Grade 2 pending");
    expect(pendingGradeTooltip(2)).toBe("Grade · 2 pending");

    expect(formatPendingGradeBadge(13)).toBe("13");
    expect(pendingGradeLabel(13)).toBe("Grade 13 pending");
    expect(pendingGradeTooltip(13)).toBe("Grade · 13 pending");

    expect(formatPendingGradeBadge(99)).toBe("99");
  });

  it("caps visual badge display at 99+ while preserving exact accessible text", () => {
    expect(formatPendingGradeBadge(100)).toBe("99+");
    expect(formatPendingGradeBadge(142)).toBe("99+");
    expect(pendingGradeLabel(142)).toBe("Grade 142 pending");
    expect(pendingGradeTooltip(142)).toBe("Grade · 142 pending");
  });
});
