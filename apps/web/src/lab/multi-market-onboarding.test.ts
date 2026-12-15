import { describe, expect, it } from "vitest";
import { verifyContractAndR } from "@/components/trading-settings/contract-check";
import { MARKET_ONBOARDING_FIXTURES, ONBOARDING_PLATFORMS } from "./multi-market-onboarding";

describe("multi-market onboarding & contract verification (#177)", () => {
  it("checks live gross without a stop but only previews net R once risk is known", () => {
    const input = {
      instrument: MARKET_ONBOARDING_FIXTURES.find((f) => f.id === "eurusd")!.instrument,
      accountCurrency: "GBP", conversionRate: 0.8, context: "live", direction: "long",
      entry: 1.1, exit: 1.101, size: 1, expectedGross: 80, commission: 3, swap: 1,
    } as const;
    const preview = verifyContractAndR({ ...input, stop: null });
    expect(preview.check).toEqual({ kind: "match", gross: 80 });
    expect(preview).toMatchObject({ net: 76, netR: null, rStatus: "no-stop" });
    expect(verifyContractAndR({ ...input, stop: 1.099 }).netR).toBeCloseTo(0.95);
  });

  it("verifies EUR/USD FX match and computes net R via core importPayload", () => {
    const fx = MARKET_ONBOARDING_FIXTURES.find((f) => f.id === "eurusd")!;
    const out = verifyContractAndR({
      instrument: fx.instrument,
      accountCurrency: fx.draft.accountCurrency!,
      conversionRate: null,
      context: fx.context,
      direction: fx.draft.direction!,
      entry: Number(fx.draft.entry),
      exit: Number(fx.draft.exit),
      size: Number(fx.draft.size),
      expectedGross: Number(fx.draft.expectedGross),
      stop: Number(fx.draft.stop),
      commission: Number(fx.draft.commission),
      swap: Number(fx.draft.swap),
    });
    expect(out.check).toEqual({ kind: "match", gross: 25 });
    expect(out.net).toBe(23.75);
    expect(out.risk).toBeCloseTo(25, 6);
    expect(out.netR).toBeCloseTo(0.95, 4);
    expect(out.rStatus).toBe("ok");
  });

  it("verifies ES index futures short in ticks with backtest session GBP conversion", () => {
    const es = MARKET_ONBOARDING_FIXTURES.find((f) => f.id === "es-futures")!;
    const out = verifyContractAndR({
      instrument: es.instrument,
      accountCurrency: es.draft.accountCurrency!,
      conversionRate: Number(es.draft.conversionRate),
      context: es.context,
      direction: es.draft.direction!,
      entry: Number(es.draft.entry),
      exit: Number(es.draft.exit),
      size: Number(es.draft.size),
      expectedGross: Number(es.draft.expectedGross),
      stop: Number(es.draft.stop),
      commission: Number(es.draft.commission),
      swap: Number(es.draft.swap),
    });
    expect(out.check).toEqual({ kind: "match", gross: -79 });
    expect(out.net).toBe(-83.5);
    expect(out.rStatus).toBe("ok");
    expect(out.netR).not.toBeNull();
  });

  it("flags XAU/USD gold CFD mismatch while keeping export P&L for net R preview", () => {
    const gold = MARKET_ONBOARDING_FIXTURES.find((f) => f.id === "xauusd-mismatch")!;
    const out = verifyContractAndR({
      instrument: gold.instrument,
      accountCurrency: gold.draft.accountCurrency!,
      conversionRate: null,
      context: gold.context,
      direction: gold.draft.direction!,
      entry: Number(gold.draft.entry),
      exit: Number(gold.draft.exit),
      size: Number(gold.draft.size),
      expectedGross: Number(gold.draft.expectedGross),
      stop: Number(gold.draft.stop),
      commission: Number(gold.draft.commission),
      swap: Number(gold.draft.swap),
    });
    expect(out.check).toEqual({ kind: "mismatch", gross: 22.5 });
    expect(out.net).toBe(223.5);
    expect(out.rStatus).toBe("ok");
  });

  it("returns missing-conversion and leaves R absent when session or live rate is missing", () => {
    const es = MARKET_ONBOARDING_FIXTURES.find((f) => f.id === "es-futures")!;
    const out = verifyContractAndR({
      instrument: es.instrument,
      accountCurrency: "GBP",
      conversionRate: null,
      context: "backtest-session",
      direction: "short",
      entry: 6000,
      exit: 6001,
      size: 2,
      expectedGross: -79,
      stop: 6002,
      commission: 4.5,
      swap: 0,
    });
    expect(out.check).toEqual({ kind: "missing-conversion" });
    expect(out.netR).toBeNull();
    expect(out.rStatus).toBe("no-pip-value");
  });

  it("trims whitespace-padded currency codes before constructing the rate map", () => {
    const fx = MARKET_ONBOARDING_FIXTURES.find((f) => f.id === "eurusd")!;
    const out = verifyContractAndR({
      instrument: { ...fx.instrument, pipValue: { kind: "fixed", amount: 10, currency: " eur " } },
      accountCurrency: " gbp ",
      conversionRate: 0.85,
      context: "live",
      direction: "long",
      entry: 1.1,
      exit: 1.101,
      size: 0.25,
      expectedGross: 21.25,
      stop: 1.099,
      commission: 1.25,
      swap: 0,
    });
    expect(out.check).toEqual({ kind: "match", gross: 21.25 });
    expect(out.rStatus).toBe("ok");
  });

  it("marks only cTrader history CSV as supported", () => {
    expect(ONBOARDING_PLATFORMS.filter((p) => p.supported).map((p) => p.id)).toEqual(["ctrader-csv"]);
    expect(ONBOARDING_PLATFORMS.filter((p) => !p.supported).map((p) => p.id)).toEqual(["mt5-csv", "generic-csv"]);
  });
});
