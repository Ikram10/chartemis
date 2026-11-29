import { describe, expect, it } from "vitest";
import type { TradeListRow } from "@/lib/trades/mapping";
import { narrowRows } from "./narrow";

const row = (id: string, closedAt: string | null, tradeType = "live") => ({ id, closedAt, openedAt: closedAt ?? "2026-11-10T08:00:00Z", tradeType }) as unknown as TradeListRow;
const rows = [row("a", "2026-11-02T09:00:00Z"), row("b", "2026-11-20T09:00:00Z"), row("m", null, "missed")];
const dataset = { trades: [{ id: "a" }, { id: "b" }] };

describe("narrowRows (Phase 5A)", () => {
  it("keeps dataset trades the predicate matched", () => {
    expect(narrowRows(rows, { dataset, trades: [{ id: "b" }], range: {}, filtered: true }, "UTC").map((r) => r.id)).toEqual(["b"]);
  });
  it("keeps other rows (missed trades) only without filters, and only inside the range", () => {
    expect(narrowRows(rows, { dataset, trades: [{ id: "a" }, { id: "b" }], range: {}, filtered: false }, "UTC").map((r) => r.id)).toEqual(["a", "b", "m"]);
    expect(narrowRows(rows, { dataset, trades: [{ id: "a" }], range: { from: "2026-11-01", to: "2026-11-05" }, filtered: false }, "UTC").map((r) => r.id)).toEqual(["a"]);
  });
});
