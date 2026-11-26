import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { isUuid, parseAccountInput, rowToForm, toSavePayload } from "./mapping";
import { emptyAccount, newDailyLoss, parseDecimal, RESET_ZONES, validateAccount, type AccountForm } from "./model";
import { isValidTimeZone } from "@chartemis/core";

type AccountRow = Database["public"]["Tables"]["accounts"]["Row"];
type RulesRow = Database["public"]["Tables"]["account_rules"]["Row"];

const TYPE = "11111111-1111-4111-8111-111111111111";
const ID = "22222222-2222-4222-8222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const ATTACKER = "44444444-4444-4444-8444-444444444444";

const form = (patch: Partial<AccountForm> = {}): AccountForm => ({
  ...emptyAccount(USER, TYPE),
  id: ID,
  name: "FTMO 100k",
  firm: "FTMO",
  stage: "Challenge",
  initialBalance: 100_000,
  baseBalance: 100_000,
  startDate: "2026-11-23",
  rules: { dailyLoss: newDailyLoss(), maxLoss: { mode: "pct", value: 10, kind: "static" }, profitTarget: { mode: "pct", value: 10 }, minTradingDays: 4 },
  ...patch,
});

const accountRow: AccountRow = {
  promoted_from_id: null,
  id: ID,
  user_id: USER,
  account_type_id: TYPE,
  name: "FTMO 100k",
  firm: "FTMO",
  stage: "Challenge",
  currency: "GBP",
  initial_balance: 100_000,
  base_balance: 125_000,
  start_date: "2026-11-23",
  status: "archived",
  breakeven_r: 0.1,
  enforce_news_lockout: true,
  created_at: "2026-11-23T00:00:00Z",
};

const rulesRow = {
  account_id: ID,
  user_id: USER,
  daily_loss_pct: 5,
  daily_loss_amount: null,
  daily_loss_basis: "trailing_equity",
  daily_reset_time: "17:00:00",
  daily_reset_tz: "America/New_York",
  max_loss_pct: null,
  max_loss_amount: 8_000,
  max_loss_kind: "trailing",
  max_loss_trailing_base: "highest_equity",
  profit_target_pct: 10,
  profit_target_amount: null,
  weekly_target_pct: null,
  weekly_target_amount: null,
  monthly_target_pct: null,
  monthly_target_amount: null,
  min_trading_days: 0,
  payout_dates: "Every 14 days",
  source: "Firm terms",
} satisfies RulesRow;

describe("account form checks (Phase 2B)", () => {
  it("turning on Daily loss prefills 5%, day-start balance and midnight Prague", () => {
    expect(newDailyLoss()).toEqual({ mode: "pct", value: 5, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "Europe/Prague" });
    expect(validateAccount(form())).toEqual([]);
  });

  it("a base below initial warns but doesn't block (Q83)", () => {
    const issues = validateAccount(form({ baseBalance: 50_000 }));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ field: "baseBalance", level: "warning" });
  });

  it("a fixed loss limit above the base is an error; a target above it only warns", () => {
    const over = (rules: AccountForm["rules"]) => validateAccount(form({ baseBalance: 100_000, rules }))[0];
    expect(over({ maxLoss: { mode: "amount", value: 100_000.01, kind: "static" } })?.level).toBe("error");
    expect(over({ maxLoss: { mode: "amount", value: 100_000, kind: "static" } })).toBeUndefined();
    expect(over({ dailyLoss: { ...newDailyLoss(), mode: "amount", value: 150_000 } })?.level).toBe("error");
    expect(over({ profitTarget: { mode: "amount", value: 150_000 } })?.level).toBe("warning");
  });

  it("refuses values the database would round or refuse", () => {
    const field = (f: AccountForm) => validateAccount(f)[0]?.field;
    expect(field(form({ initialBalance: 100.123, baseBalance: 100.5 }))).toBe("initialBalance");
    expect(field(form({ rules: { profitTarget: { mode: "pct", value: 5.555 } } }))).toBe("profitTarget");
    expect(field(form({ breakevenR: 0.1234 }))).toBe("breakevenR");
    expect(field(form({ startDate: "2026-02-30" }))).toBe("startDate");
    expect(field(form({ name: "x".repeat(81) }))).toBe("name");
    expect(field(form({ rules: { dailyLoss: { ...newDailyLoss(), resetTime: "24:00" } } }))).toBe("dailyReset");
    expect(field(form({ rules: { dailyLoss: { ...newDailyLoss(), resetZone: "posix/Europe/Prague" } } }))).toBe("dailyZone");
  });

  it("accepts every 2-decimal amount, however large", () => {
    expect(validateAccount(form({ initialBalance: 8_388_739.54, baseBalance: 8_388_739.54 }))).toEqual([]);
    expect(validateAccount(form({ initialBalance: 1e-10, baseBalance: 1 }))[0]?.field).toBe("initialBalance");
  });

  it("reads only plain decimals", () => {
    expect(parseDecimal("100,000.50", { thousands: true })).toBe(100_000.5);
    expect(parseDecimal("1,234,567", { thousands: true })).toBe(1_234_567);
    // A decimal comma is refused, never read as a thousands comma.
    for (const bad of ["2,5", "0,1", "1,0", "100,000"]) expect(parseDecimal(bad), bad).toBeNaN();
    for (const bad of ["2,5", "1,00", "10,0000", ",100"]) expect(parseDecimal(bad, { thousands: true }), bad).toBeNaN();
    expect(parseDecimal(" 5 ")).toBe(5);
    expect(parseDecimal(".5")).toBe(0.5);
    for (const bad of ["0x186A0", "1e5", "-5", "", "abc", "1.2.3"]) expect(parseDecimal(bad), bad).toBeNaN();
  });

  it("refuses what the database can't hold", () => {
    const field = (f: AccountForm) => validateAccount(f)[0]?.field;
    expect(field(form({ rules: { minTradingDays: 2_147_483_648 } }))).toBe("minTradingDays");
    expect(field(form({ rules: { minTradingDays: 0 } }))).toBe("minTradingDays");
    expect(field(form({ rules: { minTradingDays: 1.5 } }))).toBe("minTradingDays");
    expect(validateAccount(form({ rules: { minTradingDays: 1 } }))).toEqual([]);
    expect(field(form({ startDate: "0000-01-01" }))).toBe("startDate");
    expect(field(form({ name: "a\u0000b" }))).toBe("name");
  });

  it("measures text as it will be saved, trimmed", () => {
    expect(validateAccount(form({ rules: { payoutDates: `${"x".repeat(200)}   ` } }))).toEqual([]);
    expect(validateAccount(form({ rules: { payoutDates: "x".repeat(201) } }))[0]?.field).toBe("payoutDates");
  });

  it("every zone offered is one the database and core accept", () => {
    for (const zone of RESET_ZONES) expect(isValidTimeZone(zone), zone).toBe(true);
  });
});

describe("form and database mapping", () => {
  it("reads a saved account, with the time as HH:MM", () => {
    const f = rowToForm(accountRow, rulesRow);
    expect(f).toMatchObject({ currency: "GBP", baseBalance: 125_000, status: "archived", enforceNewsLockout: true });
    expect(f.rules.dailyLoss).toEqual({ mode: "pct", value: 5, basis: "trailing_equity", resetTime: "17:00", resetZone: "America/New_York" });
    expect(f.rules.maxLoss).toEqual({ mode: "amount", value: 8_000, kind: "trailing", trailingBase: "highest_equity" });
    expect(f.rules.minTradingDays).toBe(0);
  });

  it("reads an account with no rules row", () => {
    expect(rowToForm(accountRow, null).rules).toEqual({});
  });

  it("a saved account round-trips through the payload", () => {
    const f = rowToForm(accountRow, rulesRow);
    const { rules } = toSavePayload(f) as { rules: Record<string, unknown> };
    expect(rules).toMatchObject({ daily_loss_pct: 5, daily_loss_amount: null, daily_reset_time: "17:00", max_loss_pct: null, max_loss_amount: 8_000, max_loss_trailing_base: "highest_equity" });
  });

  it("the payload never carries an id or an owner, and a static max loss has no trailing base", () => {
    const { account, rules } = toSavePayload(form({ rules: { maxLoss: { mode: "pct", value: 10, kind: "static", trailingBase: "highest_equity" } } })) as { account: Record<string, unknown>; rules: Record<string, unknown> };
    for (const key of ["id", "user_id", "created_at", "status"]) expect(account).not.toHaveProperty(key);
    expect(rules).not.toHaveProperty("account_id");
    expect(rules.max_loss_trailing_base).toBeNull();
  });
});

describe("untrusted form input", () => {
  it("takes the owner from the session, not the browser", () => {
    expect(parseAccountInput({ ...form(), userId: ATTACKER }, USER)?.userId).toBe(USER);
  });

  it("drops unknown fields, including status", () => {
    const parsed = parseAccountInput({ ...form(), status: "archived", user_id: ATTACKER, extra: 1 }, USER)!;
    expect(parsed.status).toBe("active");
    expect(parsed).not.toHaveProperty("user_id");
    expect(parsed).not.toHaveProperty("extra");
  });

  it("refuses malformed input", () => {
    const bad: unknown[] = [
      null,
      "x",
      [],
      { ...form(), id: "1; drop table" },
      { ...form(), typeId: "Evaluation" },
      { ...form(), currency: "JPY" },
      { ...form(), initialBalance: "100000" },
      { ...form(), baseBalance: null },
      { ...form(), enforceNewsLockout: "yes" },
      { ...form(), rules: null },
      { ...form(), rules: { dailyLoss: { ...newDailyLoss(), basis: "made_up" } } },
      { ...form(), rules: { maxLoss: { mode: "pct", value: 10, kind: "other" } } },
      { ...form(), rules: { maxLoss: { mode: "pct", value: 10, kind: "trailing", trailingBase: "made_up" } } },
      { ...form(), rules: { profitTarget: { mode: "bps", value: 10 } } },
      { ...form(), rules: { minTradingDays: "4" } },
    ];
    for (const input of bad) expect(parseAccountInput(input, USER), JSON.stringify(input)).toBeNull();
  });

  it("accepts a new account's id, and only a real uuid otherwise", () => {
    expect(parseAccountInput({ ...form(), id: "new" }, USER)?.id).toBe("new");
    expect(isUuid(ID)).toBe(true);
    expect(isUuid("ftmo-100k")).toBe(false);
  });
});
