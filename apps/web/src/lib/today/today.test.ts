import { emptyTradingSettings } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { challengeView } from "@/lib/accounts/challenge";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";
import { fullRiskRoom, leftToday, stopSignals, todayLimits, todayView, type TodayAccount, type TodayBuffer, type TodayView } from "./today";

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
    expect(v.buffers).toEqual([{ id: a.id, name: a.name, currency: "USD", state: "known", money: a.view.today!.money, r: a.view.today!.r, binding: a.view.today!.binding, limits: todayLimits(a.view, null), oneR: 1_000, open: null }]);
    expect(known(v.buffers[0]).money).toBe(5_000);
    expect(known(v.buffers[0]).r).toBe(5);
  });

  it("gives the account page the figure the Today card shows, your own daily stop included", () => {
    const a = account();
    for (const dailyStopPct of [null, -2, -8]) {
      const [buffer] = todayView({ now: NOW, settings: { ...LAB_SETTINGS, risk: { ...LAB_SETTINGS.risk, dailyStopPct } }, accounts: [a] }).buffers;
      expect(leftToday(a.view, dailyStopPct)).toMatchObject({ money: known(buffer).money, r: known(buffer).r, binding: known(buffer).binding });
    }
    // 2% of $100,000 comes before the firm's 5%; a stop past the firm's limit doesn't.
    expect(leftToday(a.view, -2)).toMatchObject({ money: 2_000, r: 2, binding: "own" });
    expect(leftToday(a.view, -8)).toMatchObject({ money: 5_000, binding: "daily" });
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

  it("never offers a session your news rules block today as the next open, and names the block (ux-reviewer, 5 Dec 2026)", () => {
    // 10:48 UK: New York (12:00) would be next; FOMC blocks it today, so nothing else opens today.
    const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [], blocks: [{ session: "newYork", name: "FOMC" }, { session: "newYork", name: "FOMC" }] });
    expect(v.nextOpen).toBeNull();
    expect(v.blocked).toBe("New York blocked today (FOMC)");
    // Before London: London is still next; a block on a session you don't have is ignored.
    const early = todayView({ now: { ...NOW, hour: 6, minute: 0 }, settings: LAB_SETTINGS, accounts: [], blocks: [{ session: "newYork", name: "CPI" }, { session: "gone", name: "NFP" }] });
    expect(early.nextOpen).toBe("London opens in 1h 00m");
    expect(early.blocked).toBe("New York blocked today (CPI)");
    expect(todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [] }).blocked).toBeNull();
  });

  describe("every limit (V1.1 P0-7)", () => {
    it("shows the FTMO 100k account's daily and max room and your daily stop, in money and R", () => {
      const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [account()] });
      expect(known(v.buffers[0]).limits).toEqual({
        daily: { money: 5_000, r: 5, hit: false, estimate: false },
        max: { money: 10_000, r: 10, hit: false, estimate: false },
        own: { money: 2_000, r: 2, hit: false, estimate: false },
      });
      // Your −2% daily stop is tighter than the firm's 5%, so it leads (reviewers, P0-7).
      expect(known(v.buffers[0]).binding).toBe("own");
      expect(known(v.buffers[0]).money).toBe(2_000);
    });

    it("your daily stop is measured from the day's starting balance, realised; exactly at it leaves nothing (Q64)", () => {
      const view = challengeView({ account: FTMO_ACCOUNT, balance: 101_000, equity: 101_000, dayStartBalance: 102_000, highestBalance: 102_000, tradingDays: 2, now: LAB_INSTANT, maxRiskPct: 1 });
      // Day start 102,000 − 2% = 99,960 floor: 1,040 left of the day's 2,040.
      expect(todayLimits(view, -2).own!.money).toBeCloseTo(1_040, 6);
      const at = challengeView({ account: FTMO_ACCOUNT, balance: 99_960, equity: 99_960, dayStartBalance: 102_000, highestBalance: 102_000, tradingDays: 2, now: LAB_INSTANT, maxRiskPct: 1 });
      expect(todayLimits(at, -2).own).toEqual({ money: 0, r: 0, hit: true, estimate: false });
    });

    it("a breach that recovered still reads hit, as Progress marks the day (rules-auditor D2)", () => {
      // Day start 100,000; a −2,500 close (past −2%), then a +1,500 close: balance 99,000.
      const view = challengeView({ account: FTMO_ACCOUNT, balance: 99_000, equity: 99_000, dayStartBalance: 100_000, ownDay: { startBalance: 100_000, lowBalance: 97_500 }, highestBalance: 100_000, tradingDays: 1, now: LAB_INSTANT, maxRiskPct: 1 });
      expect(todayLimits(view, -2).own).toEqual({ money: 0, r: 0, hit: true, estimate: false });
    });

    it("exactly −2.00% from summed nets is hit, despite float error (Q64, rules-auditor D3)", () => {
      const balance = 100_000 - 512.37 - 733.18 - 754.45;
      const view = challengeView({ account: FTMO_ACCOUNT, balance, equity: balance, dayStartBalance: 100_000, ownDay: { startBalance: 100_000, lowBalance: balance }, highestBalance: 100_000, tradingDays: 1, now: LAB_INSTANT, maxRiskPct: 1 });
      expect(todayLimits(view, -2).own!.hit).toBe(true);
      expect(todayLimits(view, -2).own!.money).toBe(0);
    });

    it("a hit limit reads hit with no room", () => {
      const view = challengeView({ account: FTMO_ACCOUNT, balance: 110_500, equity: 110_500, dayStartBalance: 116_000, highestBalance: 116_000, tradingDays: 5, now: LAB_INSTANT, maxRiskPct: 1 });
      const l = todayLimits(view);
      expect(l.daily).toEqual({ money: 0, r: 0, hit: true, estimate: false });
    });

    it("an account with a target but no loss limit has no row (the target stays on the challenge card)", () => {
      const a = account({ rules: { ...FTMO_ACCOUNT.rules, dailyLoss: undefined, maxLoss: undefined } });
      expect(todayView({ now: NOW, settings: null, accounts: [a] }).buffers).toEqual([]);
    });

    it("counts trades left from Trades per day and today's trades, never below 0", () => {
      const max = LAB_SETTINGS.risk.maxTradesPerDay!;
      const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [], tradesToday: 1 });
      expect(v.tradesLeft).toEqual({ left: max - 1, taken: 1, max });
      expect(todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [], tradesToday: max + 2 }).tradesLeft).toEqual({ left: 0, taken: max + 2, max });
    });

    it("with today's count unknown or the limit off, shows no count", () => {
      const v = todayView({ now: NOW, settings: LAB_SETTINGS, accounts: [] });
      expect(v.tradesLeft).toBeNull();
      const off = { ...LAB_SETTINGS, risk: { ...LAB_SETTINGS.risk, maxTradesPerDay: null } };
      expect(todayView({ now: NOW, settings: off, accounts: [], tradesToday: 2 }).tradesLeft).toBeNull();
    });
  });
});

describe("stopSignals (V1.1 P1-12, F8)", () => {
  const room = (money: number, r: number | null, hit = false) => ({ money, r, hit, estimate: false });
  const buffer = (name: string, r: number | null, hit = false): TodayBuffer => ({
    id: name,
    name,
    currency: "USD",
    state: "known",
    money: r === null ? 500 : r * 1000,
    r,
    binding: "own",
    limits: { daily: room(5000, 5), max: room(10000, 10), own: room(r === null ? 500 : r * 1000, r, hit) },
    oneR: 1000,
    open: null,
  });
  const view = (buffers: TodayBuffer[], tradesLeft: TodayView["tradesLeft"] = null): TodayView => ({ date: "Thu, 19 Nov", nextOpen: null, blocked: null, buffers, risk: null, tradesLeft, empty: false });

  it("says nothing with room to spare", () => {
    expect(stopSignals(view([buffer("FTMO", 2)], { left: 1, taken: 2, max: 3 }))).toEqual([]);
  });
  it("warns under 1R, on a hit limit, and when the day's trades are taken", () => {
    expect(stopSignals(view([buffer("FTMO", 0.6)]))).toEqual(["Less than 1R left before your daily stop."]);
    expect(stopSignals(view([buffer("FTMO", 0, true)]))).toEqual(["Your daily stop is hit."]);
    expect(stopSignals(view([buffer("A", 3), buffer("B", 0.5)], { left: 0, taken: 3, max: 3 }))).toEqual(["Less than 1R left before your daily stop on B.", "You've taken your 3 trades for today."]);
  });
  it("leaves an account with no 1R (Risk per trade off) to its hit flag", () => {
    expect(stopSignals(view([buffer("FTMO", null)]))).toEqual([]);
  });

  it("names how many full-risk trades the room covers when fewer than the trades left (V1.2 P2-c)", () => {
    expect(fullRiskRoom(view([buffer("FTMO", 2.4)], { left: 3, taken: 0, max: 3 }))).toBe(2);
    expect(fullRiskRoom(view([buffer("FTMO", 0.6)], { left: 2, taken: 1, max: 3 }))).toBe(0);
    expect(fullRiskRoom(view([buffer("FTMO", 3)], { left: 3, taken: 0, max: 3 }))).toBeNull();
    expect(fullRiskRoom(view([buffer("A", 5), buffer("B", 1.5)], { left: 3, taken: 0, max: 3 }))).toBe(1);
    expect(fullRiskRoom(view([buffer("FTMO", null)], { left: 3, taken: 0, max: 3 }))).toBeNull();
    expect(fullRiskRoom(view([buffer("FTMO", 1)], null))).toBeNull();
  });
});
