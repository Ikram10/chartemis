import { describe, expect, it } from "vitest";
import { changedSince, isVerdict, snapshotFrom } from "./stored";

const graded = { gradedAs: { r: 1.95, net: 1950, lots: 10, closedAt: "2026-11-19T09:57:00.000Z" } };
const same = { r: 1.95, net: 1950, lots: 10, closedAt: "2026-11-19T09:57:00+00:00" };

describe("a stored grade, read back", () => {
  it("Q134: unchanged when R, net, lots and close match (rounding and ISO spelling aside)", () => {
    expect(changedSince(graded, same)).toBe(false);
    expect(changedSince(graded, { ...same, r: 1.9500000004, net: 1950.004 })).toBe(false);
  });

  it("Q134: new closes or an edit mark it changed since", () => {
    expect(changedSince(graded, { ...same, lots: 15 })).toBe(true);
    expect(changedSince(graded, { ...same, net: 2925 })).toBe(true);
    expect(changedSince(graded, { ...same, r: 2.1 })).toBe(true);
    expect(changedSince(graded, { ...same, closedAt: "2026-11-19T10:30:00.000Z" })).toBe(true);
    expect(changedSince(graded, { ...same, r: null })).toBe(true);
  });

  it("a snapshot is trusted only as schema 1 with groups and a score; verdicts are the three saved ones", () => {
    expect(snapshotFrom({ schema: 1, groups: [], score: { basis: "sections", passed: 0, total: 0 } })).not.toBeNull();
    expect(snapshotFrom({ schema: 2, groups: [], score: {} })).toBeNull();
    expect(snapshotFrom(null)).toBeNull();
    expect(snapshotFrom("x")).toBeNull();
    expect(["ok", "rule-break", "discretionary"].every(isVerdict)).toBe(true);
    expect(isVerdict("open")).toBe(false);
  });
});
