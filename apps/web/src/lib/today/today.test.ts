import { emptyTradingSettings } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { challengeView } from "@/lib/accounts/challenge";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";
import { rulesInForce, todayView, type TodayAccount, type TodayBuffer } from "./today";

const known = (b: TodayBuffer | undefined) => {
  if (!b || b.state !== "known") throw new Error("expected a known buffer");
  return b;
};

const NOW = { year: 2026, month: 11, day: 19, hour: 10, minute: 48 };

const account = (patch: Partial<typeof FTMO_ACCOUNT> = {}, maxRiskPct: number | null = 1): TodayAccount => {
  const a = { ...FTMO_ACCOUNT, ...patch };
  return {
    id: a.id,
    name: a.name,
    currency: a.currency,
    active: a.status === "active",
    view: challengeView({ account: a, balance: a.baseBalance, equity: a.baseBalance, dayStartBalance: a.baseBalance, highestBalance: a.baseBalance, tradingDays: 0, now: LAB_INSTANT, maxRiskPct }),
  };
};

describe("the Today card (3R-iv)", () => {
  it("is empty with nothing set, so the card is left out", () => {
    expect(todayView({ now: NOW, settings: null, accounts: [] }).empty).toBe(true);
    // Settings saved with every rule off and no sessions: still nothing to show.
    expect(todayView({ now: NOW, settings: emptyTradingSettings("Europe/London"), accounts: [] }).empty).toBe(true);
  });

  it("names the day in your time zone", () => {
    expect(todayView({ now: NOW, settings: null, accounts: [account()] }).date).toBe("Thu, 19 Nov");
  });

  it("shows each account's buffer as the challenge card computes it, in money and R", () => {
    const a = account();
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [a] });
    expect(v.buffers).toEqual([{ id: a.id, name: a.name, currency: "USD", state: "known", money: a.view.today!.money, r: a.view.today!.r, binding: a.view.today!.binding }]);
    expect(known(v.buffers[0]).money).toBe(5_000);
    expect(known(v.buffers[0]).r).toBe(5);
  });

  it("with Risk per trade off, buffers are money only", () => {
    const v = todayView({ now: NOW, settings: null, accounts: [account({}, null)] });
    expect(known(v.buffers[0]).r).toBeNull();
    expect(v.risk).toBeNull();
    expect(v.empty).toBe(false);
  });

  it("never adds money across accounts: one row per account in its own currency", () => {
    const usd = account();
    const gbp = account({ id: "gbp", name: "GBP account", currency: "GBP" });
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [usd, gbp] });
    expect(v.buffers.map((b) => [b.name, b.currency])).toEqual([
      [usd.name, "USD"],
      ["GBP account", "GBP"],
    ]);
  });

  it("leaves out archived accounts (Q89)", () => {
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [account({ status: "archived" })] });
    expect(v.buffers).toEqual([]);
  });

  it("says when a limit needs live equity, as the challenge card does (Q94)", () => {
    const rules = { ...FTMO_ACCOUNT.rules, dailyLoss: { ...FTMO_ACCOUNT.rules.dailyLoss!, basis: "start_of_day_equity" as const }, maxLoss: undefined };
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [account({ rules })] });
    expect(v.buffers.map((b) => b.state)).toEqual(["needs-equity"]);
  });

  it("leaves out an account with no firm limits", () => {
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [account({ rules: {} })] });
    expect(v.buffers).toEqual([]);
  });

  it("shows risk per trade and the discretionary cap, and the next session that allows entries", () => {
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [] });
    expect(v.risk).toEqual({ perTrade: LAB_SETTINGS.risk.maxRiskPct, discretionary: LAB_SETTINGS.risk.discretionRiskPct });
    expect(v.nextOpen).toMatch(/opens in \dh \d\dm$/);
  });

  it("lists only the rules you set, in plain words", () => {
    expect(rulesInForce(null)).toEqual([]);
    const off = emptyTradingSettings("Europe/London");
    expect(rulesInForce({ ...off, risk: { ...off.risk, orderType: "any", stopNeverWidened: false } })).toEqual([]);
    const lines = rulesInForce(LAB_SETTINGS);
    expect(lines).toContain("Limit orders only");
    expect(lines).toContain(`At most ${LAB_SETTINGS.risk.maxTradesPerDay} trades a day`);
    expect(lines.some((l) => l.startsWith("Stop for the day at −"))).toBe(true);
    // risk_management §4: "warn" releases are warnings, not rules.
    const blocking = LAB_SETTINGS.news.releases.filter((n) => n.mode !== "warn").length;
    const warnings = LAB_SETTINGS.news.releases.length - blocking;
    expect(warnings).toBeGreaterThan(0);
    expect(lines).toContain(`${blocking} news rules on`);
    expect(lines).toContain(`${warnings} news warnings`);
  });
});
