import { describe, expect, it } from "vitest";
import { inScope, JOURNAL_SCOPE, LIVE_SCOPE, scopeAccounts, scopeFromKey, scopeKey, type DatasetScope } from "./dataset-scope";

const BT_TYPE = "type-backtest";
const types = new Set([BT_TYPE]);
const live1 = { id: "live-1", typeId: "type-eval" };
const live2 = { id: "live-2", typeId: "type-funded" };
const bt1 = { id: "bt-1", typeId: BT_TYPE };
const bt2 = { id: "bt-2", typeId: BT_TYPE };
const all = [live1, live2, bt1, bt2];

/** Mixed rows, as the trades table could hold them (0027: only a backtest account's trade has a session). */
const rows = [
  { id: "t-live-1", account_id: "live-1", backtest_session_id: null },
  { id: "t-live-2", account_id: "live-2", backtest_session_id: null },
  { id: "t-bt-a", account_id: "bt-1", backtest_session_id: "s-a" },
  { id: "t-bt-b", account_id: "bt-1", backtest_session_id: "s-b" },
  { id: "t-bt-none", account_id: "bt-2", backtest_session_id: null },
  // Not possible after 0027; the reader still keeps it out of a live dataset.
  { id: "t-odd", account_id: "live-1", backtest_session_id: "s-a" },
];
const LIVE_IDS = new Set(["t-live-1", "t-live-2", "t-odd"]);
const BT_IDS = new Set(["t-bt-a", "t-bt-b", "t-bt-none"]);

function read(selected: readonly typeof live1[], scope: DatasetScope) {
  const ids = new Set(scopeAccounts(selected, all, types, scope).map((a) => a.id));
  return rows.filter((r) => inScope(r, ids, scope)).map((r) => r.id);
}

describe("scopeAccounts", () => {
  it("live: the selection less backtest accounts (Q125)", () => {
    expect(scopeAccounts(all, all, types, LIVE_SCOPE)).toEqual([live1, live2]);
    expect(scopeAccounts([live2, bt1], all, types, LIVE_SCOPE)).toEqual([live2]);
  });
  it("backtest: every backtest account, whatever the header selects", () => {
    expect(scopeAccounts([live1], all, types, { kind: "backtest" })).toEqual([bt1, bt2]);
    expect(scopeAccounts([], all, types, { kind: "backtest", session: "s-a" })).toEqual([bt1, bt2]);
  });
});

describe("the journal scope (the weekly review)", () => {
  it("every active live account, whatever the header selects (Q145, Q152)", () => {
    const archived = { id: "live-3", typeId: "type-eval", status: "archived" };
    const mine = [{ ...live1, status: "active" }, { ...live2, status: "active" }, archived, { ...bt1, status: "active" }];
    expect(scopeAccounts([], mine, types, JOURNAL_SCOPE).map((a) => a.id)).toEqual(["live-1", "live-2"]);
  });
  it("never reads a backtest trade", () => {
    const ids = new Set(["live-1", "live-2"]);
    expect(rows.filter((r) => inScope(r, ids, JOURNAL_SCOPE)).map((r) => r.id)).toEqual(["t-live-1", "t-live-2"]);
  });
});

describe("the separation of live and backtest", () => {
  it("no backtest trade enters a live dataset, whatever is selected", () => {
    for (const selected of [all, [live1], [bt1, bt2], [live2, bt1]]) for (const id of read(selected, LIVE_SCOPE)) expect(BT_IDS.has(id)).toBe(false);
    expect(read(all, LIVE_SCOPE)).toEqual(["t-live-1", "t-live-2"]);
  });
  it("no live trade enters a backtest dataset, whatever is selected", () => {
    for (const scope of [{ kind: "backtest" }, { kind: "backtest", session: "s-a" }, { kind: "backtest", session: "s-b" }] as const)
      for (const selected of [all, [live1], []]) for (const id of read(selected, scope)) expect(LIVE_IDS.has(id)).toBe(false);
  });
  it("a session's dataset holds only that session's trades", () => {
    expect(read([], { kind: "backtest" })).toEqual(["t-bt-a", "t-bt-b", "t-bt-none"]);
    expect(read([], { kind: "backtest", session: "s-a" })).toEqual(["t-bt-a"]);
    expect(read([], { kind: "backtest", session: "s-c" })).toEqual([]);
    expect(read([], { kind: "backtest", session: "" })).toEqual(["t-bt-a", "t-bt-b", "t-bt-none"]);
  });
});

describe("scopeKey", () => {
  it("round-trips, so each scope has its own cached read", () => {
    for (const s of [LIVE_SCOPE, JOURNAL_SCOPE, { kind: "backtest" }, { kind: "backtest", session: "s-a" }] as const) expect(scopeFromKey(scopeKey(s))).toEqual(s);
    expect(new Set([scopeKey(LIVE_SCOPE), scopeKey({ kind: "backtest" }), scopeKey({ kind: "backtest", session: "s-a" })]).size).toBe(3);
  });
});
