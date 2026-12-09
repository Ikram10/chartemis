import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyAccount, newDailyLoss, type AccountForm, type AccountTypeOption } from "./model";

const requireUser = vi.fn();
const revalidatePath = vi.fn();
const loadAccount = vi.fn();
const loadAccountTypes = vi.fn();
const set = vi.fn();
const del = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: (...a: unknown[]) => set(...a), delete: (...a: unknown[]) => del(...a) }) }));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/settings/data", () => ({ loadTradingSettings: async () => ({ settings: { timeZone: "Europe/London" } }) }));
vi.mock("./data", () => ({ loadAccount: (...a: unknown[]) => loadAccount(...a), loadAccountTypes: (...a: unknown[]) => loadAccountTypes(...a) }));

const { clearOpenPnl, saveOpenPnl } = await import("./open-actions");

const USER = "33333333-3333-4333-8333-333333333333";
const PROP = "11111111-1111-4111-8111-111111111111";
const BACKTEST = "55555555-5555-4555-8555-555555555555";
const ACCOUNT = "22222222-2222-4222-8222-222222222222";
const TYPES: AccountTypeOption[] = [
  { id: PROP, name: "Evaluation", isBacktest: false, category: "prop_challenge" },
  { id: BACKTEST, name: "Backtest", isBacktest: true, category: "backtest" },
];
const equityAccount = (patch: Partial<AccountForm> = {}): AccountForm => ({
  ...emptyAccount(USER, PROP),
  id: ACCOUNT,
  name: "Prop 100k",
  initialBalance: 100_000,
  baseBalance: 100_000,
  status: "active",
  rules: { dailyLoss: { ...newDailyLoss(), basis: "start_of_day_equity" } },
  ...patch,
});

beforeEach(() => {
  revalidatePath.mockReset();
  set.mockReset();
  del.mockReset();
  requireUser.mockReset().mockResolvedValue({ id: USER, email: "u@example.invalid" });
  loadAccount.mockReset().mockResolvedValue(equityAccount());
  loadAccountTypes.mockReset().mockResolvedValue(TYPES);
});

describe("open P&L actions (audit P0-5)", () => {
  it("a signed-out caller never reads or sets anything", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(saveOpenPnl(ACCOUNT, { pnl: "-100" })).rejects.toThrow("NEXT_REDIRECT");
    await expect(clearOpenPnl(ACCOUNT)).rejects.toThrow("NEXT_REDIRECT");
    expect(loadAccount).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });

  it("keeps the entry in an httpOnly cookie until the firm's next reset, for this user and firm day", async () => {
    expect(await saveOpenPnl(ACCOUNT, { pnl: "−1,200" })).toEqual({ ok: true });
    const [name, raw, options] = set.mock.calls[0]!;
    expect(name).toBe(`chartemis-open-${ACCOUNT}`);
    expect(JSON.parse(raw)).toMatchObject({ user: USER, pnl: -1200, dayStartEquity: null });
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    expect(options.expires).toBeInstanceOf(Date);
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  it("refuses another user's or an unknown account (RLS reads none), an archived, backtest or balance-only account", async () => {
    loadAccount.mockResolvedValueOnce(null);
    expect(await saveOpenPnl(ACCOUNT, { pnl: "1" })).toMatchObject({ ok: false, message: "That account no longer exists." });
    loadAccount.mockResolvedValueOnce(equityAccount({ status: "archived" }));
    expect(await saveOpenPnl(ACCOUNT, { pnl: "1" })).toMatchObject({ ok: false });
    loadAccount.mockResolvedValueOnce(equityAccount({ typeId: BACKTEST }));
    expect(await saveOpenPnl(ACCOUNT, { pnl: "1" })).toMatchObject({ ok: false, message: "Firm limits don't apply to a backtest account." });
    loadAccount.mockResolvedValueOnce(equityAccount({ rules: { dailyLoss: newDailyLoss() } }));
    expect(await saveOpenPnl(ACCOUNT, { pnl: "1" })).toMatchObject({ ok: false });
    expect(set).not.toHaveBeenCalled();
  });

  it("refuses a bad id or bad input before any cookie is set", async () => {
    expect(await saveOpenPnl("not-a-uuid", { pnl: "1" })).toMatchObject({ ok: false });
    expect(await saveOpenPnl(ACCOUNT, null)).toMatchObject({ ok: false });
    expect(await saveOpenPnl(ACCOUNT, { pnl: "1".repeat(41) })).toMatchObject({ ok: false, field: "pnl" });
    expect(await saveOpenPnl(ACCOUNT, { pnl: 5 })).toMatchObject({ ok: false, field: "pnl" });
    expect(await saveOpenPnl(ACCOUNT, { pnl: "1", dayStartEquity: "-3" })).toMatchObject({ ok: false, field: "dayStartEquity" });
    expect(set).not.toHaveBeenCalled();
    expect(await clearOpenPnl("x")).toMatchObject({ ok: false });
    expect(del).not.toHaveBeenCalled();
  });

  it("clears the entry", async () => {
    expect(await clearOpenPnl(ACCOUNT)).toEqual({ ok: true });
    expect(del).toHaveBeenCalledWith(`chartemis-open-${ACCOUNT}`);
  });
});
