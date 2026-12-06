import { emptyTradingSettings, settingsPayload, TRADING_TEMPLATE_LONDON_NY } from "@chartemis/core";
import { describe, expect, it } from "vitest";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the tests corrupt a parsed JSON document on purpose
type Doc = any;
import { parseInstrumentRows, parseRev, parseSettings } from "./input";

const doc = () => JSON.parse(JSON.stringify(settingsPayload(TRADING_TEMPLATE_LONDON_NY)));
const row = (id = "0b6c1c7e-3f1a-4c2b-9d7e-1a2b3c4d5e6f") => ({
  id,
  symbol: "EURUSD",
  label: "EUR/USD",
  assetClass: "forex",
  pipSize: 0.0001,
  pipValue: { kind: "fixed", amount: 10 },
  costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: null },
  archived: false,
});

describe("parseSettings", () => {
  it("rebuilds the template and empty settings exactly", () => {
    expect(parseSettings(doc())).toEqual(doc());
    expect(parseSettings(emptyTradingSettings("UTC"))).toEqual(emptyTradingSettings("UTC"));
  });

  it("drops unknown keys, never copies them", () => {
    const d = doc();
    d.extra = 1;
    d.sessions[0].src = "x";
    d.risk.userId = "someone";
    const parsed = parseSettings(d)!;
    expect(parsed).toEqual(doc());
  });

  it.each([
    ["a string number", (d: Doc) => (d.risk.maxRiskPct = "1")],
    ["NaN", (d: Doc) => (d.risk.maxRiskPct = NaN)],
    ["Infinity", (d: Doc) => (d.sessions[0].start = Infinity)],
    ["an order type", (d: Doc) => (d.risk.orderType = "market")],
    ["a news mode", (d: Doc) => (d.news.releases[0].mode = "block")],
    ["a missing risk", (d: Doc) => delete d.risk],
    ["too many sessions", (d: Doc) => (d.sessions = Array.from({ length: 51 }, () => d.sessions[0]))],
    ["a long label", (d: Doc) => (d.sessions[0].label = "x".repeat(201))],
    ["an id with a line break", (d: Doc) => (d.sessions[0].id = "a\nb")],
    ["a non-boolean", (d: Doc) => (d.risk.stopNeverWidened = 1)],
    ["an array for an object", (d: Doc) => (d.news = [])],
  ])("refuses %s", (_name, change) => {
    const d = doc();
    change(d);
    expect(parseSettings(d)).toBeNull();
  });

  it("refuses non-objects", () => {
    for (const v of [null, undefined, 1, "x", []]) expect(parseSettings(v)).toBeNull();
  });
});

describe("parseInstrumentRows", () => {
  it("keeps a valid list and lower-cases ids", () => {
    expect(parseInstrumentRows([row("0B6C1C7E-3F1A-4C2B-9D7E-1A2B3C4D5E6F")])).toEqual([row()]);
  });

  it("reads the contract spec, the currency and the costs (V1.2 P0-2 to P0-4)", () => {
    const es = { ...row(), assetClass: "future", unit: "contract", stepName: "tick", sizeStep: 1, minSize: 1, pipValue: { kind: "fixed", amount: 12.5, currency: "USD" }, costs: { commissionPerUnit: 4.5, feePerTrade: null, notionalPct: null } };
    expect(parseInstrumentRows([es])).toEqual([es]);
  });

  it.each([
    ["an unknown unit", [{ ...row(), unit: "bar" }]],
    ["an unknown step name", [{ ...row(), stepName: "cent" }]],
    ["a cost as text", [{ ...row(), costs: { commissionPerUnit: "5" } }]],
    ["a non-uuid id", [row("EURUSD")]],
    ["a duplicate id", [row(), row()]],
    ["an unknown asset class", [{ ...row(), assetClass: "bond" }]],
    ["an unknown pip value kind", [{ ...row(), pipValue: { kind: "x", amount: 10 } }]],
    ["NaN pip size", [{ ...row(), pipSize: NaN }]],
    ["no archived flag", [{ ...row(), archived: undefined }]],
    ["more than 1000 rows", Array.from({ length: 1001 }, (_, i) => row(`0b6c1c7e-3f1a-4c2b-9d7e-${String(i).padStart(12, "0")}`))],
  ])("refuses %s", (_name, rows) => {
    expect(parseInstrumentRows(rows)).toBeNull();
  });
});

describe("parseRev", () => {
  it("takes 0 and whole positive revs only", () => {
    expect(parseRev(0)).toBe(0);
    expect(parseRev(7)).toBe(7);
    for (const v of [-1, 1.5, 2 ** 31, "1", null, NaN]) expect(parseRev(v)).toBeNull();
  });
});
