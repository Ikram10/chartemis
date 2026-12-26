import { ACCOUNT_SIZES, blueprintProblems, SYSTEM_BLUEPRINTS, systemBlueprint } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { createFlowStore } from "@/components/accounts/add-flow/store";
import { LAB_FLOW_TYPES } from "@/lab/accounts-flow-lab";
import { promoteInit } from "./promote";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { applyBlueprint, blueprintFromAccount, formToRules, rulesToForm, typeForCategory } from "./blueprint-form";
import { challengeView, rLeftText } from "./challenge";
import { emptyAccount, validateAccount, type AccountForm } from "./model";
import { ruleSentences } from "./sentences";

const blank = (): AccountForm => ({ ...emptyAccount("u", ""), name: "Test", startDate: "2026-11-23" });
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

describe("system blueprints become valid accounts (3R-ii-b)", () => {
  it.each(SYSTEM_BLUEPRINTS.flatMap((b) => ACCOUNT_SIZES.map((size) => [b.key, size] as const)))("%s at %d passes the account form's checks", (key, size) => {
    const b = systemBlueprint(key);
    const form = applyBlueprint(blank(), { category: b.category, rules: b.rules, size }, LAB_FLOW_TYPES);
    expect(validateAccount(form).filter((i) => i.level === "error")).toEqual([]);
    expect(form.typeId).toBe(typeForCategory(LAB_FLOW_TYPES, b.category)?.id);
    expect(form.initialBalance).toBe(size);
    expect(form.baseBalance).toBe(size);
  });

  it("rules round-trip between the blueprint and the form", () => {
    for (const b of SYSTEM_BLUEPRINTS) expect(formToRules(rulesToForm(b.rules))).toEqual(b.rules);
    expect(formToRules(FTMO_ACCOUNT.rules)).toEqual(formToRules(rulesToForm(formToRules(FTMO_ACCOUNT.rules))));
  });

  it("a saved blueprint keeps the type, firm, currency, size and limits, never the name or dates", () => {
    const mine = blueprintFromAccount(FTMO_ACCOUNT, LAB_FLOW_TYPES, "  Mine  ", "id-1");
    expect(mine).toMatchObject({ id: "id-1", name: "Mine", category: "prop_challenge", firm: "FTMO", currency: "USD", size: FTMO_ACCOUNT.initialBalance, fromAccountId: FTMO_ACCOUNT.id });
    expect(blueprintProblems(mine.rules)).toEqual([]);
    expect(JSON.stringify(mine)).not.toContain(FTMO_ACCOUNT.startDate);
    expect(JSON.stringify(mine.rules)).not.toContain("source");
  });

  it("the typical 100k challenge previews $5,000 and 5R today at 1% risk (D3)", () => {
    const form = applyBlueprint(blank(), { ...systemBlueprint("prop_challenge"), size: 100_000 }, LAB_FLOW_TYPES);
    const view = challengeView({ account: form, balance: 100_000, equity: 100_000, dayStartBalance: 100_000, highestBalance: 100_000, tradingDays: 0, now: new Date("2026-11-23T08:00:00Z"), maxRiskPct: 1 });
    expect(view.today).toEqual({ money: 5_000, r: 5, binding: "daily" });
    expect(view.daily?.roomR).toBe(5);
    expect(view.maxLoss?.roomR).toBe(10);
    const off = challengeView({ account: form, balance: 100_000, equity: 100_000, dayStartBalance: 100_000, highestBalance: 100_000, tradingDays: 0, now: new Date("2026-11-23T08:00:00Z"), maxRiskPct: null });
    expect(off.today).toEqual({ money: 5_000, r: null, binding: "daily" });
    expect(off.riskPct).toBeNull();
  });
});

describe("ruleSentences", () => {
  it("writes each firm rule as a sentence, money through the formatter", () => {
    expect(ruleSentences(FTMO_ACCOUNT, money)).toEqual([
      "Lose no more than 5% ($5,000) in a day, counted from the balance at day start; the day starts at 00:00 Europe/Prague.",
      "Never lose more than 10% ($10,000) in all; the floor stays fixed.",
      "Reach 10% ($10,000) profit to pass.",
      "Trade on at least 4 days.",
    ]);
    expect(ruleSentences(FTMO_ACCOUNT, () => "•••")[0]).toContain("5% (•••)");
    expect(ruleSentences({ ...FTMO_ACCOUNT, rules: {} }, money)).toEqual([]);
  });
});

describe("Promote (D2)", () => {
  it("drafts the next stage from the account, for today, and names the account it archives", () => {
    const init = promoteInit(FTMO_ACCOUNT, LAB_FLOW_TYPES, "2026-11-23", 1, [], "2026-11-23T08:00:00Z");
    expect(init.from).toEqual({ id: FTMO_ACCOUNT.id, name: FTMO_ACCOUNT.name });
    expect(init.account).toMatchObject({ id: "new", name: `${FTMO_ACCOUNT.name} · Next`, startDate: "2026-11-23", currency: "USD", initialBalance: FTMO_ACCOUNT.initialBalance });
    expect(validateAccount(init.account).filter((i) => i.level === "error")).toEqual([]);
  });

  it("Phase 2 → Funded drops the target and minimum days and picks the funded type (D1)", () => {
    const phase2 = { ...FTMO_ACCOUNT, name: "100k · Phase 2" };
    const init = promoteInit(phase2, LAB_FLOW_TYPES, "2026-11-23", 1, [], "2026-11-23T08:00:00Z");
    expect(init.account.name).toBe("100k · Funded");
    expect(init.account.typeId).toBe("Funded");
    expect(init.account.rules.profitTarget).toBeUndefined();
    expect(init.account.rules.minTradingDays).toBeUndefined();
    expect(init.account.rules.dailyLoss).toEqual(FTMO_ACCOUNT.rules.dailyLoss);
    expect(init.account.rules.maxLoss).toEqual(FTMO_ACCOUNT.rules.maxLoss);
  });
});

describe("the add flow's store", () => {
  const init = { mode: "add" as const, account: blank(), types: LAB_FLOW_TYPES, blueprints: [], chosen: null, from: null, maxRiskPct: 1, dailyStopPct: null, now: "2026-11-23T08:00:00Z" };

  it("choosing a blueprint fills the type and rules; the size moves the base until the base is edited", () => {
    const store = createFlowStore(init);
    store.getState().choose("system:prop_funded");
    expect(store.getState().form.typeId).toBe("Funded");
    expect(store.getState().form.rules.profitTarget).toBeUndefined();
    store.getState().setSize(50_000);
    expect(store.getState().form.baseBalance).toBe(50_000);
    store.getState().setBase(40_000);
    store.getState().setSize(25_000);
    expect(store.getState().form).toMatchObject({ initialBalance: 25_000, baseBalance: 40_000 });
  });

  it("Continue checks only that step's fields", () => {
    const store = createFlowStore({ ...init, account: { ...blank(), name: "" } });
    expect(store.getState().check("size")).toBe(false);
    store.getState().update((f) => ({ ...f, name: "Ok", typeId: "Evaluation" }));
    store.getState().setSize(10_000);
    expect(store.getState().check("size")).toBe(true);
  });

  it("Create refuses a form with errors and says so", async () => {
    const store = createFlowStore({ ...init, account: { ...blank(), name: "" } });
    const created: string[] = [];
    const result = await store.getState().create({
      local: true,
      basePath: "/lab/settings",
      create: async (f) => (created.push(f.name), { ok: true, id: "x" }),
      renameBlueprint: async () => ({ ok: true }),
      deleteBlueprint: async () => ({ ok: true }),
    });
    expect(result.ok).toBe(false);
    expect(created).toEqual([]);
    expect(store.getState().problem).toMatch(/Fix the fields/);
  });
});

describe("review fixes (3R-ii-b-2 rules audit)", () => {
  it("R left rounds down, so a buffer never shows a trade that doesn't fit", () => {
    expect(rLeftText(4.96)).toBe("4.9R");
    expect(rLeftText(5)).toBe("5.0R");
    expect(rLeftText(0.96)).toBe("0.9R");
    expect(rLeftText(0)).toBe("0.0R");
    expect(rLeftText(2.3)).toBe("2.3R");
  });

  it("with no type in the blueprint's category, the type is cleared so step 2 asks for one", () => {
    const noFunded = LAB_FLOW_TYPES.filter((t) => t.category !== "prop_funded");
    const start = { ...blank(), typeId: "Evaluation" };
    const form = applyBlueprint(start, { ...systemBlueprint("prop_funded"), size: 10_000 }, noFunded);
    expect(form.typeId).toBe("");
    expect(validateAccount(form).map((i) => i.field)).toContain("type");
  });

  it("promoting Phase 2 with no Funded type leaves the type for you to choose", () => {
    const noFunded = LAB_FLOW_TYPES.filter((t) => t.category !== "prop_funded");
    const init = promoteInit({ ...FTMO_ACCOUNT, name: "100k · Phase 2" }, noFunded, "2026-11-23", 1, [], "2026-11-23T08:00:00Z");
    expect(init.account.typeId).toBe("");
  });

  it("promote copies the source and payout dates with the rules (D2)", () => {
    const withPayouts = { ...FTMO_ACCOUNT, rules: { ...FTMO_ACCOUNT.rules, payoutDates: "every 14 days" } };
    const init = promoteInit(withPayouts, LAB_FLOW_TYPES, "2026-11-23", 1, [], "2026-11-23T08:00:00Z");
    expect(init.account.rules.source).toBe(FTMO_ACCOUNT.rules.source);
    expect(init.account.rules.payoutDates).toBe("every 14 days");
  });

  it("a cleared breakeven band is refused, not saved as 0R", () => {
    expect(validateAccount({ ...FTMO_ACCOUNT, breakevenR: NaN }).map((i) => i.field)).toContain("breakevenR");
    expect(validateAccount({ ...FTMO_ACCOUNT, breakevenR: 0 }).map((i) => i.field)).not.toContain("breakevenR");
  });

  it("a typed size moves the base like a chip, until the base is edited; only chips bump the typed field", () => {
    const store = createFlowStore({ mode: "add", account: blank(), types: LAB_FLOW_TYPES, blueprints: [], chosen: null, from: null, maxRiskPct: 1, dailyStopPct: null, now: "2026-11-23T08:00:00Z" });
    store.getState().setSize(123_456);
    expect(store.getState().form).toMatchObject({ initialBalance: 123_456, baseBalance: 123_456 });
    expect(store.getState().chipPicks).toBe(0);
    store.getState().setSize(50_000, true);
    expect(store.getState().chipPicks).toBe(1);
  });
});
