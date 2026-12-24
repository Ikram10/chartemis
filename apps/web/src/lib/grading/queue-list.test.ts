import { describe, expect, it } from "vitest";
import { queueGroups, type QueueListItem } from "./queue-list";

const item = (slug: string, dateLabel: string, openTime: string, more: Partial<QueueListItem> = {}): QueueListItem => ({ slug, dateLabel, openTime, stop: false, done: false, ...more });

describe("queueGroups", () => {
  it("puts trades that need a stop first, then months, then this session's grades, and names each day once", () => {
    const groups = queueGroups([
      item("dec4", "Fri, 4 Dec 2026", "07:51:09", { stop: true }),
      item("nov10-fixed", "Tue, 10 Nov 2026", "10:04"),
      item("nov19b", "Thu, 19 Nov 2026", "07:54"),
      item("nov19a", "Thu, 19 Nov 2026", "07:45"),
      item("sept", "Thu, 10 Sept 2026", "08:00"),
      item("saved", "Mon, 23 Nov 2026", "08:37", { stop: true, done: true }),
    ]);
    expect(groups).toEqual([
      { kind: "stop", title: "Stop needed", rows: [{ slug: "dec4", day: "4 Dec", time: "07:51" }] },
      {
        kind: "month",
        title: "November 2026",
        rows: [
          { slug: "nov19b", day: "Thu 19", time: "07:54" },
          { slug: "nov19a", day: null, time: "07:45" },
          { slug: "nov10-fixed", day: "Tue 10", time: "10:04" },
        ],
      },
      { kind: "month", title: "September 2026", rows: [{ slug: "sept", day: "Thu 10", time: "08:00" }] },
      { kind: "graded", title: "Graded this session", rows: [{ slug: "saved", day: "23 Nov", time: "08:37" }] },
    ]);
  });

  it("keeps the same month of two years apart, and an empty queue empty", () => {
    expect(queueGroups([item("a", "Fri, 4 Dec 2026", "08:00"), item("b", "Thu, 4 Dec 2025", "08:00")]).map((g) => g.title)).toEqual(["December 2026", "December 2025"]);
    expect(queueGroups([])).toEqual([]);
  });
});
