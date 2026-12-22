import { expect, it } from "vitest";
import { backupReminder } from "./format";

const now = new Date("2026-12-22T09:00:00Z");
it("asks for a backup only when there is none or it is over a week old", () => {
  expect(backupReminder(null, now)).toBe("No backup yet");
  expect(backupReminder("not a date", now)).toBe("No backup yet");
  expect(backupReminder("2026-12-15T09:00:00Z", now)).toBeNull();
  expect(backupReminder("2026-12-15T08:59:00Z", now)).toBe("Last backup 7 days ago");
  expect(backupReminder("2026-12-13T08:00:00Z", now)).toBe("Last backup 9 days ago");
});
