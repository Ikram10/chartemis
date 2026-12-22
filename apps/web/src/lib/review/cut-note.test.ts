import { expect, it } from "vitest";
import { cutNote } from "./cut-note";

/** 20,001 closes: the oldest left out, and the first day read (Wed 4 Mar 2026) itself cut part-way. */
const cut = (week: string, oldest: string | null = "2026-03-04") => cutNote(week, oldest, 20_000);

it("says when a week, or the weeks it is compared with, are past the cap", () => {
  expect(cut("2026-02-23")).toContain("this week's figures are incomplete");
  expect(cut("2026-03-02")).toContain("this week's figures are incomplete");
  // The three weeks before are read too, for the trades to look at.
  for (const week of ["2026-03-09", "2026-03-16", "2026-03-23"]) expect(cut(week)).toContain("comparisons with earlier weeks");
  expect(cut("2026-03-30")).toBeNull();
  // The cap falls on a Monday: that day may be cut too.
  expect(cut("2026-03-02", "2026-03-02")).toContain("incomplete");
  expect(cut("2026-03-02", null)).toBeNull();
});
