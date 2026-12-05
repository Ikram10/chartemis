import { emptyTradingSettings } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { challengeView } from "@/lib/accounts/challenge";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";
import { rulesInForce, todayLimits, todayView, type TodayAccount, type TodayBuffer } from "./today";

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
    // Without a daily stop of yours, the firm's tightest limit leads.
    const v = todayView({ now: NOW, settings: { ...LAB_SETTINGS, risk: { ...LAB_SETTINGS.risk, dailyStopPct: null } }, accounts: [a] });
    expect(v.buffers).toEqual([{ id: a.id, name: a.name, currency: "USD", state: "known", money: a.view.today!.money, r: a.view.today!.r, binding: a.view.today!.binding, limits: todayLimits(a.view, null) }]);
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

  it("leaves out an account with no firm limits and no daily stop of yours", () => {
    const noStop = { ...LAB_SETTINGS, risk: { ...LAB_SETTINGS.risk, dailyStopPct: null } };
    expect(todayView({ now: NOW, settings: noStop, accounts: [account({ rules: {} })] }).buffers).toEqual([]);
    // Your own daily stop applies to every account, firm limits or not (P0-7).
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [account({ rules: {} })] });
    expect(known(v.buffers[0]).binding).toBe("own");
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
  describe("every limit (V1.1 P0-7)", () => {
    it("shows the FTMO 100k account's daily and max room, the target to go and trading days, in money and R", () => {
      const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [account()] });
      expect(known(v.buffers[0]).limits).toEqual({
        daily: { money: 5_000, r: 5, hit: false },
        max: { money: 10_000, r: 10, hit: false },
        own: { money: 2_000, r: 2, hit: false },
        target: { money: 10_000, r: 10, reached: false },
        days: { done: 0, minimum: 4, met: false },
      });
      // Your −2% daily stop is tighter than the firm's 5%, so it leads (reviewers, P0-7).
      expect(known(v.buffers[0]).binding).toBe("own");
      expect(known(v.buffers[0]).money).toBe(2_000);
      expect(v.rules.some((l) => l.startsWith("Stop for the day"))).toBe(false);
    });

    it("your daily stop is measured from the day's starting balance, realised; exactly at it leaves nothing (Q64)", () => {
      const view = challengeView({ account: FTMO_ACCOUNT, balance: 101_000, equity: 101_000, dayStartBalance: 102_000, highestBalance: 102_000, tradingDays: 2, now: LAB_INSTANT, maxRiskPct: 1 });
      // Day start 102,000 − 2% = 99,960 floor: 1,040 left of the day's 2,040.
      expect(todayLimits(view, -2).own!.money).toBeCloseTo(1_040, 6);
      const at = challengeView({ account: FTMO_ACCOUNT, balance: 99_960, equity: 99_960, dayStartBalance: 102_000, highestBalance: 102_000, tradingDays: 2, now: LAB_INSTANT, maxRiskPct: 1 });
      expect(todayLimits(at, -2).own).toEqual({ money: 0, r: 0, hit: true });
    });

    it("a breach that recovered still reads hit, as Progress marks the day (rules-auditor D2)", () => {
      // Day start 100,000; a −2,500 close (past −2%), then a +1,500 close: balance 99,000.
      const view = challengeView({ account: FTMO_ACCOUNT, balance: 99_000, equity: 99_000, dayStartBalance: 100_000, ownDay: { startBalance: 100_000, lowBalance: 97_500 }, highestBalance: 100_000, tradingDays: 1, now: LAB_INSTANT, maxRiskPct: 1 });
      expect(todayLimits(view, -2).own).toEqual({ money: 0, r: 0, hit: true });
    });

    it("exactly −2.00% from summed nets is hit, despite float error (Q64, rules-auditor D3)", () => {
      const balance = 100_000 - 512.37 - 733.18 - 754.45;
      const view = challengeView({ account: FTMO_ACCOUNT, balance, equity: balance, dayStartBalance: 100_000, ownDay: { startBalance: 100_000, lowBalance: balance }, highestBalance: 100_000, tradingDays: 1, now: LAB_INSTANT, maxRiskPct: 1 });
      expect(todayLimits(view, -2).own!.hit).toBe(true);
      expect(todayLimits(view, -2).own!.money).toBe(0);
    });

    it("after a gain, the target to go shrinks and its R is the money over 1R", () => {
      const a = { ...FTMO_ACCOUNT };
      const view = challengeView({ account: a, balance: 104_000, equity: 104_000, dayStartBalance: 104_000, highestBalance: 104_000, tradingDays: 3, now: LAB_INSTANT, maxRiskPct: 1 });
      const l = todayLimits(view);
      expect(l.target!.money).toBe(6_000);
      expect(l.target!.r).toBeCloseTo(6_000 / 1_040, 10);
      expect(l.days).toEqual({ done: 3, minimum: 4, met: false });
    });

    it("a reached target reads 0 to go; a hit limit reads hit with no room", () => {
      const view = challengeView({ account: FTMO_ACCOUNT, balance: 110_500, equity: 110_500, dayStartBalance: 116_000, highestBalance: 116_000, tradingDays: 5, now: LAB_INSTANT, maxRiskPct: 1 });
      const l = todayLimits(view);
      expect(l.target).toEqual({ money: 0, r: 0, reached: true });
      expect(l.daily).toEqual({ money: 0, r: 0, hit: true });
      expect(l.days!.met).toBe(true);
    });

    it("an account with a target but no loss limit still gets a row", () => {
      const a = account({ rules: { ...FTMO_ACCOUNT.rules, dailyLoss: undefined, maxLoss: undefined } });
      const v = todayView({ now: NOW, settings: null, accounts: [a] });
      expect(v.buffers[0]!.state).toBe("limits");
    });

    it("counts trades left from Trades per day and today's trades, never below 0, and drops the repeated rule line", () => {
      const max = LAB_SETTINGS.risk.maxTradesPerDay!;
      const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [], tradesToday: 1 });
      expect(v.tradesLeft).toEqual({ left: max - 1, taken: 1, max });
      expect(v.rules.some((l) => l.endsWith("trades a day"))).toBe(false);
      expect(todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [], tradesToday: max + 2 }).tradesLeft).toEqual({ left: 0, taken: max + 2, max });
    });

    it("with today's count unknown or the limit off, shows no count and keeps the rule line", () => {
      const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [] });
      expect(v.tradesLeft).toBeNull();
      expect(v.rules).toContain(`At most ${LAB_SETTINGS.risk.maxTradesPerDay} trades a day`);
      const off = { ...LAB_SETTINGS, risk: { ...LAB_SETTINGS.risk, maxTradesPerDay: null } };
      expect(todayView({ now: NOW, settings: off, accounts: [], tradesToday: 2 }).tradesLeft).toBeNull();
    });
  });
});
