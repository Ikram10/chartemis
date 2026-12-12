import { describe, expect, it } from "vitest";
import { collapseCopies, liveScope, parseCopies, type CopyRow } from "./live-scope";

const accounts = [
  { id: "a", status: "active" },
  { id: "b", status: "active" },
  { id: "c", status: "archived" },
];

describe("liveScope", () => {
  it("reads every active live account by default", () => {
    const s = liveScope(accounts, "all");
    expect(s.all).toBe(true);
    expect(s.accounts.map((a) => a.id)).toEqual(["a", "b"]);
  });
  it("reads one account, or a group with an archived one", () => {
    expect(liveScope(accounts, ["b"]).accounts.map((a) => a.id)).toEqual(["b"]);
    const g = liveScope(accounts, ["a", "c"]);
    expect(g.all).toBe(false);
    expect(g.accounts.map((a) => a.id)).toEqual(["a", "c"]);
    expect(g.value).toEqual(["a", "c"]);
  });
  it("drops ids that aren't your live accounts, falling back to all", () => {
    expect(liveScope(accounts, ["x"]).all).toBe(true);
    expect(liveScope(accounts, ["x", "b"]).value).toEqual(["b"]);
  });
});

const row = (id: string, accountId: string, openedAt: string, more: Partial<CopyRow> = {}): CopyRow => ({ id, accountId, modelId: "m", symbol: "EURUSD", direction: "long", openedAt, ...more });

describe("collapseCopies", () => {
  it("counts one decision copied to three accounts once", () => {
    const rows = [row("t1", "a", "2026-11-02T08:00:00Z"), row("t2", "b", "2026-11-02T08:00:02Z"), row("t3", "c", "2026-11-02T08:00:40Z")];
    const { kept, copies } = collapseCopies(rows);
    expect(kept.map((r) => r.id)).toEqual(["t1"]);
    expect(copies).toBe(2);
  });
  it("keeps two trades on one account as two decisions", () => {
    const { kept, copies } = collapseCopies([row("t1", "a", "2026-11-02T08:00:00Z"), row("t2", "a", "2026-11-02T08:00:10Z")]);
    expect(kept).toHaveLength(2);
    expect(copies).toBe(0);
  });
  it("needs the same model, pair and side, within 60 s", () => {
    const base = row("t1", "a", "2026-11-02T08:00:00Z");
    const { kept } = collapseCopies([
      base,
      row("t2", "b", "2026-11-02T08:00:05Z", { direction: "short" }),
      row("t3", "b", "2026-11-02T08:00:05Z", { symbol: "USDCAD" }),
      row("t4", "b", "2026-11-02T08:00:05Z", { modelId: "n" }),
      row("t5", "b", "2026-11-02T08:01:01Z"),
    ]);
    expect(kept.map((r) => r.id)).toEqual(["t1", "t2", "t3", "t4", "t5"]);
  });
  it("matches exactly 60 s, and the pair whatever its case", () => {
    const { copies } = collapseCopies([row("t1", "a", "2026-11-02T08:00:00Z"), row("t2", "b", "2026-11-02T08:01:00Z", { symbol: "eurusd" })]);
    expect(copies).toBe(1);
  });
  it("keeps the earliest execution whatever the input order", () => {
    const { kept } = collapseCopies([row("late", "b", "2026-11-02T08:00:30Z"), row("early", "a", "2026-11-02T08:00:00Z")]);
    expect(kept.map((r) => r.id)).toEqual(["early"]);
  });
  it("starts a second decision once the account already has a copy", () => {
    const { kept, copies } = collapseCopies([
      row("t1", "a", "2026-11-02T08:00:00Z"),
      row("t2", "b", "2026-11-02T08:00:01Z"),
      row("t3", "b", "2026-11-02T08:00:20Z"),
      row("t4", "a", "2026-11-02T08:00:21Z"),
    ]);
    expect(kept.map((r) => r.id)).toEqual(["t1", "t3"]);
    expect(copies).toBe(2);
  });
});

describe("parseCopies", () => {
  it("defaults to each execution", () => {
    expect(parseCopies(undefined)).toBe("each");
    expect(parseCopies("x")).toBe("each");
    expect(parseCopies("once")).toBe("once");
  });
});
