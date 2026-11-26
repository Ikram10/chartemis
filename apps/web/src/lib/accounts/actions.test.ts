import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyAccount, newDailyLoss, type AccountForm, type AccountTypeOption } from "./model";

const rpc = vi.fn();
const requireUser = vi.fn();
const revalidatePath = vi.fn();
const loadAccount = vi.fn();
const loadAccountTypes = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));
vi.mock("./data", () => ({ loadAccount: (...a: unknown[]) => loadAccount(...a), loadAccountTypes: (...a: unknown[]) => loadAccountTypes(...a) }));

const { createAccount, deleteBlueprint, promoteAccount, renameBlueprint, saveBlueprint } = await import("./actions");

const USER = "33333333-3333-4333-8333-333333333333";
const PROP = "11111111-1111-4111-8111-111111111111";
const PERSONAL = "55555555-5555-4555-8555-555555555555";
const FROM = "22222222-2222-4222-8222-222222222222";
const BP = "66666666-6666-4666-8666-666666666666";
const NEW_ID = "77777777-7777-4777-8777-777777777777";

const TYPES: AccountTypeOption[] = [
  { id: PROP, name: "Evaluation", isBacktest: false, category: "prop_challenge" },
  { id: PERSONAL, name: "Personal", isBacktest: false, category: "personal" },
];

const form = (patch: Partial<AccountForm> = {}): AccountForm => ({
  ...emptyAccount(USER, PROP),
  name: "Firm 100k · Phase 2",
  firm: "Firm",
  stage: "",
  initialBalance: 100_000,
  baseBalance: 100_000,
  startDate: "2026-11-26",
  rules: { dailyLoss: newDailyLoss(), maxLoss: { mode: "pct", value: 10, kind: "static" }, profitTarget: { mode: "pct", value: 5 }, minTradingDays: 4 },
  ...patch,
});
const saved = (patch: Partial<AccountForm> = {}): AccountForm => form({ id: FROM, name: "Firm 100k · Phase 1", status: "active", ...patch });

beforeEach(() => {
  rpc.mockReset();
  revalidatePath.mockReset();
  requireUser.mockReset().mockResolvedValue({ id: USER, email: "u@example.invalid" });
  loadAccount.mockReset().mockResolvedValue(saved());
  loadAccountTypes.mockReset().mockResolvedValue(TYPES);
});

describe("every new account action checks the user first", () => {
  it("a signed-out caller never reaches the database", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(createAccount(form())).rejects.toThrow("NEXT_REDIRECT");
    await expect(promoteAccount(FROM, form())).rejects.toThrow("NEXT_REDIRECT");
    await expect(saveBlueprint(FROM, "Mine", BP)).rejects.toThrow("NEXT_REDIRECT");
    await expect(renameBlueprint(BP, "Mine")).rejects.toThrow("NEXT_REDIRECT");
    await expect(deleteBlueprint(BP)).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalled();
    expect(loadAccount).not.toHaveBeenCalled();
  });
});

describe("createAccount", () => {
  it("creates from the rebuilt form with the session's user, and returns the new id", async () => {
    rpc.mockResolvedValue({ data: NEW_ID, error: null });
    expect(await createAccount({ ...form(), userId: "someone-else" })).toEqual({ ok: true, id: NEW_ID });
    const [name, args] = rpc.mock.calls[0]!;
    expect(name).toBe("save_account");
    expect(args).not.toHaveProperty("p_id");
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("refuses an existing id, unreadable input and a form that fails its checks, without the database", async () => {
    expect(await createAccount(form({ id: FROM }))).toMatchObject({ ok: false });
    expect(await createAccount({ name: 1 })).toMatchObject({ ok: false });
    expect(await createAccount(form({ name: "" }))).toMatchObject({ ok: false, field: "name" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps a taken name to plain words", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } });
    expect(await createAccount(form())).toMatchObject({ ok: false, field: "name", message: expect.stringContaining("already uses this name") });
  });
});

describe("promoteAccount", () => {
  it("promotes an active prop account", async () => {
    rpc.mockResolvedValue({ data: NEW_ID, error: null });
    expect(await promoteAccount(FROM, form())).toEqual({ ok: true, id: NEW_ID });
    expect(rpc.mock.calls[0]![0]).toBe("promote_account");
    expect(rpc.mock.calls[0]![1]).toMatchObject({ p_from: FROM });
  });

  it("refuses a malformed id, a missing or archived account and a non-prop account", async () => {
    expect(await promoteAccount("nope", form())).toMatchObject({ ok: false });
    loadAccount.mockResolvedValueOnce(null);
    expect(await promoteAccount(FROM, form())).toMatchObject({ ok: false });
    loadAccount.mockResolvedValueOnce(saved({ status: "archived" }));
    expect(await promoteAccount(FROM, form())).toMatchObject({ ok: false });
    loadAccount.mockResolvedValueOnce(saved({ typeId: PERSONAL }));
    expect(await promoteAccount(FROM, form())).toEqual({ ok: false, message: "Only prop accounts can be promoted." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes our own refusals through, but never a constraint's technical message", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "An account's currency can't change when it is promoted." } });
    expect(await promoteAccount(FROM, form())).toEqual({ ok: false, message: "An account's currency can't change when it is promoted." });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: 'new row violates check constraint "accounts_x"' } });
    const r = await promoteAccount(FROM, form());
    expect(!r.ok && r.message).not.toContain("constraint");
  });
});

describe("blueprints", () => {
  it("builds the blueprint on the server from the saved account, with the browser's id", async () => {
    rpc.mockResolvedValue({ data: BP, error: null });
    expect(await saveBlueprint(FROM, "  Mine  ", BP)).toEqual({ ok: true });
    const [name, args] = rpc.mock.calls[0]!;
    expect(name).toBe("save_blueprint");
    expect(args).toMatchObject({ p_id: BP, p: { name: "Mine", category: "prop_challenge", from_account_id: FROM, size: 100_000 } });
    expect(loadAccount).toHaveBeenCalledWith(FROM);
  });

  it("refuses bad ids and names (empty, over 80, any line break) without the database", async () => {
    for (const [acc, nm, id] of [
      ["nope", "Mine", BP],
      [FROM, "Mine", "nope"],
      [FROM, "  ", BP],
      [FROM, "x".repeat(81), BP],
      [FROM, "a b", BP],
      [FROM, "a\vb", BP],
    ] as const)
      expect(await saveBlueprint(acc, nm, id), JSON.stringify(nm)).toMatchObject({ ok: false });
    expect(await renameBlueprint(BP, "a\u0085b")).toMatchObject({ ok: false });
    expect(await renameBlueprint("nope", "Mine")).toMatchObject({ ok: false });
    expect(await deleteBlueprint("nope")).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("an account that is gone says so", async () => {
    loadAccount.mockResolvedValueOnce(null);
    expect(await saveBlueprint(FROM, "Mine", BP)).toEqual({ ok: false, message: "That account no longer exists." });
  });

  it("rename and delete refresh the accounts pages", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await renameBlueprint(BP, " New ")).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("rename_blueprint", { p_id: BP, p_name: "New" });
    expect(await deleteBlueprint(BP)).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/settings/accounts", "layout");
  });
});
