import { describe, expect, it } from "vitest";
import { importReminder } from "./reminder";

describe("importReminder", () => {
  const now = new Date("2026-11-19T10:00:00Z");
  it("is quiet within two days, and with no import at all", () => {
    expect(importReminder("2026-11-18T09:00:00Z", now)).toBeNull();
    expect(importReminder(null, now)).toBeNull();
  });
  it("counts whole days after that", () => {
    expect(importReminder("2026-11-17T09:00:00Z", now)).toBe("Last import 2 days ago");
    expect(importReminder("2026-11-12T10:00:00Z", now)).toBe("Last import 7 days ago");
  });
});
