"use client";

/**
 * Add account in three steps (3R-ii-b, UX review A1–A5, wireframe §6.2): pick a blueprint, set the
 * size and basics, then review the rules written as sentences, with a live preview of the
 * challenge card. Promote (D2) runs the last two steps on a draft made from the account.
 *
 * One store for the whole flow, held by the flow's layout, so the steps are separate URLs (Back
 * works) and nothing is lost between them. The lab passes a backend that pretends to save.
 */
import { SYSTEM_BLUEPRINTS, systemBlueprint, type AccountCategory, type SystemBlueprint } from "@chartemis/core";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import { applyBlueprint, rulesToForm, type MyBlueprint } from "@/lib/accounts/blueprint-form";
import { validateAccount, type AccountForm, type AccountTypeOption, type FormIssue } from "@/lib/accounts/model";

export type FlowStep = "blueprint" | "size" | "rules";
export type FlowMode = "add" | "promote";

/** Which fields each step owns, so Continue checks only that step. */
export const STEP_FIELDS: Readonly<Record<FlowStep, readonly string[]>> = {
  blueprint: [],
  size: ["name", "firm", "type", "initialBalance", "startDate"],
  rules: ["baseBalance", "breakevenR", "dailyLoss", "dailyReset", "dailyZone", "maxLoss", "maxLossTrail", "profitTarget", "weeklyTarget", "monthlyTarget", "minTradingDays", "payoutDates", "source"],
};

/** The rules step's fields that sit behind "Show advanced". */
export const ADVANCED_FIELDS: readonly string[] = ["baseBalance", "source", "payoutDates"];

export type CreateResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly message: string; readonly field?: string };

export interface FlowBackend {
  /** The lab: nothing leaves the browser. */
  readonly local: boolean;
  /** Where Settings lives ("/lab/settings" or "/settings"). */
  readonly basePath: string;
  /** Creates the account; when promoting, also archives `fromId` in the same step. */
  create(form: AccountForm, fromId: string | null): Promise<CreateResult>;
  renameBlueprint(id: string, name: string): Promise<{ readonly ok: boolean; readonly message?: string }>;
  deleteBlueprint(id: string): Promise<{ readonly ok: boolean; readonly message?: string }>;
}

export interface FlowInit {
  readonly mode: FlowMode;
  readonly account: AccountForm;
  readonly types: readonly AccountTypeOption[];
  readonly blueprints: readonly MyBlueprint[];
  /** The blueprint already chosen (a promote draft starts with its account's category). */
  readonly chosen: string | null;
  /** Promote: the account being promoted. */
  readonly from: { readonly id: string; readonly name: string } | null;
  /** Your Risk per trade %, for the preview's buffers in R (null = off). */
  readonly maxRiskPct: number | null;
  /** Your own daily stop %, so the preview's "Can still lose today" counts it as Today does (null = off). */
  readonly dailyStopPct: number | null;
  /** The preview's clock (ISO): the lab's fixed instant, or the request time. */
  readonly now: string;
}

/** "system:prop_challenge" or "mine:<id>". */
export const systemKey = (b: SystemBlueprint) => `system:${b.key}`;
export const mineKey = (b: MyBlueprint) => `mine:${b.id}`;

export interface FlowState {
  readonly mode: FlowMode;
  readonly form: AccountForm;
  readonly types: readonly AccountTypeOption[];
  readonly blueprints: readonly MyBlueprint[];
  readonly chosen: string | null;
  readonly from: FlowInit["from"];
  readonly maxRiskPct: number | null;
  readonly dailyStopPct: number | null;
  readonly now: string;
  /** Bumped when the size or rules change from outside the typed fields (a chip, a blueprint), so typed fields show the new value. */
  readonly chipPicks: number;
  /** Bumped when the base balance moves with the size or a blueprint, so the typed base field shows it. */
  readonly baseResets: number;
  /** "Show advanced" on the rules step; opened when a problem is behind it. */
  readonly advancedOpen: boolean;
  setAdvanced(open: boolean): void;
  /** True once anything was changed since the flow opened, for the leave guard. */
  readonly dirty: boolean;
  /** True once the base balance was changed by hand: the size no longer moves it. */
  readonly baseEdited: boolean;
  /** Steps whose Continue was pressed, so their problems show. */
  readonly checked: Readonly<Partial<Record<FlowStep, true>>>;
  readonly saving: boolean;
  readonly problem: string;
  /** A field the server refused (a taken name, a type gone), marked on its step until it changes. */
  readonly serverIssue: FormIssue | null;
  /** A field to focus when its step opens (after a refusal sends you back to it). */
  readonly pendingFocus: string | null;
  takePendingFocus(): string | null;
  /** Promote: the rules copied from the account, which carry no "typical values" note. */
  readonly copiedRules: readonly string[];
  readonly created: string | null;
  readonly announcement: string;
  choose(key: string): void;
  update(recipe: (f: AccountForm) => AccountForm): void;
  setSize(size: number, fromChip?: boolean): void;
  setBase(base: number): void;
  check(step: FlowStep): boolean;
  create(backend: FlowBackend): Promise<CreateResult>;
  /** Each returns the refusal, so its dialog can stay open and say why. */
  renameBlueprint(backend: FlowBackend, id: string, name: string): Promise<{ ok: boolean; message?: string }>;
  deleteBlueprint(backend: FlowBackend, id: string): Promise<{ ok: boolean; message?: string }>;
}

/** A blueprint's category for the chosen key, and whether its values are typical. */
export function chosenBlueprint(state: Pick<FlowState, "chosen" | "blueprints">): { readonly label: string; readonly category: AccountCategory; readonly typical: boolean } | null {
  const key = state.chosen;
  if (!key) return null;
  if (key.startsWith("system:")) {
    const b = SYSTEM_BLUEPRINTS.find((x) => systemKey(x) === key);
    return b ? { label: b.label, category: b.category, typical: b.typical } : null;
  }
  const mine = state.blueprints.find((x) => mineKey(x) === key);
  return mine ? { label: mine.name, category: mine.category, typical: false } : null;
}

export const issuesFor = (form: AccountForm, step: FlowStep): FormIssue[] => validateAccount(form).filter((i) => STEP_FIELDS[step].includes(i.field));

export function createFlowStore(init: FlowInit): StoreApi<FlowState> {
  return createStore<FlowState>((set, get) => ({
    mode: init.mode,
    form: init.account,
    types: init.types,
    blueprints: init.blueprints,
    chosen: init.chosen,
    from: init.from,
    maxRiskPct: init.maxRiskPct,
    dailyStopPct: init.dailyStopPct,
    now: init.now,
    chipPicks: 0,
    baseResets: 0,
    advancedOpen: init.account.baseBalance !== init.account.initialBalance || !!init.account.rules.source || !!init.account.rules.payoutDates || init.account.enforceNewsLockout,
    dirty: false,
    baseEdited: init.account.baseBalance > 0 && init.account.baseBalance !== init.account.initialBalance,
    checked: {},
    saving: false,
    problem: "",
    serverIssue: null,
    pendingFocus: null,
    copiedRules: init.mode === "promote" ? Object.keys(init.account.rules) : [],
    created: null,
    announcement: "",

    takePendingFocus() {
      const field = get().pendingFocus;
      if (field) set({ pendingFocus: null });
      return field;
    },

    choose(key) {
      const { form, types, blueprints } = get();
      if (key.startsWith("system:")) {
        const b = systemBlueprint(key.slice("system:".length) as SystemBlueprint["key"]);
        set((s) => ({ chosen: key, form: applyBlueprint(form, { category: b.category, rules: b.rules }, types), baseEdited: false, chipPicks: s.chipPicks + 1, baseResets: s.baseResets + 1, dirty: true, announcement: `${b.label} chosen.` }));
        return;
      }
      const mine = blueprints.find((x) => mineKey(x) === key);
      if (!mine) return;
      set((s) => ({
        chosen: key,
        form: applyBlueprint(form, { category: mine.category, rules: mine.rules, firm: mine.firm, currency: mine.currency, size: mine.size, breakevenR: mine.breakevenR }, types),
        baseEdited: false,
        chipPicks: s.chipPicks + 1,
        baseResets: s.baseResets + 1,
        dirty: true,
        announcement: `${mine.name} chosen.`,
      }));
    },

    update(recipe) {
      set((s) => ({ form: recipe(s.form), problem: "", serverIssue: null, dirty: true }));
    },

    setSize(size, fromChip = false) {
      set((s) => ({
        form: { ...s.form, initialBalance: size, baseBalance: s.baseEdited ? s.form.baseBalance : size },
        problem: "",
        serverIssue: null,
        dirty: true,
        chipPicks: fromChip ? s.chipPicks + 1 : s.chipPicks,
        baseResets: s.baseEdited ? s.baseResets : s.baseResets + 1,
      }));
    },

    setBase(base) {
      set((s) => ({ form: { ...s.form, baseBalance: base }, baseEdited: true, problem: "", serverIssue: null, dirty: true }));
    },

    setAdvanced(open) {
      set({ advancedOpen: open });
    },

    check(step) {
      set((s) => ({ checked: { ...s.checked, [step]: true } }));
      return issuesFor(get().form, step).every((i) => i.level !== "error");
    },

    async create(backend) {
      const { form, from, saving, created } = get();
      // One account per flow: a second click while saving, or after it was created, does nothing.
      if (saving || created) return created ? { ok: true, id: created } : { ok: false, message: "Already creating." };
      set({ checked: { size: true, rules: true } });
      const blocking = validateAccount(form).filter((i) => i.level === "error");
      if (blocking.length) {
        const message = "Fix the fields marked before creating the account.";
        set({ problem: message, pendingFocus: blocking[0]!.field, ...(ADVANCED_FIELDS.includes(blocking[0]!.field) && { advancedOpen: true }) });
        return { ok: false, message, field: blocking[0]!.field };
      }
      set({ saving: true, problem: "" });
      let result: CreateResult;
      try {
        result = await backend.create(form, from?.id ?? null);
      } catch {
        result = { ok: false, message: "That didn't save. Check your connection and try again." };
      }
      set(
        result.ok
          ? { saving: false, created: result.id, dirty: false, announcement: from ? `${form.name} created; ${from.name} archived.` : `${form.name} created.` }
          : {
              saving: false,
              problem: result.message,
              serverIssue: result.field ? { field: result.field, level: "error", message: result.message } : null,
              pendingFocus: result.field ?? null,
            },
      );
      return result;
    },

    async renameBlueprint(backend, id, name) {
      const result = await backend.renameBlueprint(id, name);
      if (result.ok) set((s) => ({ blueprints: s.blueprints.map((b) => (b.id === id ? { ...b, name: name.trim() } : b)), announcement: `Renamed to ${name.trim()}.` }));
      return result.ok ? { ok: true } : { ok: false, message: result.message ?? "That didn't rename. Try again." };
    },

    async deleteBlueprint(backend, id) {
      const b = get().blueprints.find((x) => x.id === id);
      const result = await backend.deleteBlueprint(id);
      if (result.ok)
        set((s) => ({
          blueprints: s.blueprints.filter((x) => x.id !== id),
          chosen: s.chosen === `mine:${id}` ? null : s.chosen,
          announcement: b ? `${b.name} deleted.` : "Deleted.",
        }));
      return result.ok ? { ok: true } : { ok: false, message: result.message ?? "That didn't delete. Try again." };
    },
  }));
}

const FlowContext = createContext<{ store: StoreApi<FlowState>; backend: FlowBackend } | null>(null);

/** Held by the flow's layout, so every step shares one store. */
export function AddFlowProvider({ init, backend, children }: { init: FlowInit; backend: FlowBackend; children: ReactNode }) {
  const [value] = useState(() => ({ store: createFlowStore(init), backend }));
  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
}

function useCtx() {
  const ctx = useContext(FlowContext);
  if (!ctx) throw new Error("The add flow needs an AddFlowProvider");
  return ctx;
}
export const useFlow = <T,>(select: (s: FlowState) => T): T => useStore(useCtx().store, select);
export const useFlowBackend = () => useCtx().backend;
export const useFlowStore = () => useCtx().store;

/** The chosen blueprint's label, category and whether it is typical, from stable store values. */
export function useChosenBlueprint() {
  const chosen = useFlow((s) => s.chosen);
  const blueprints = useFlow((s) => s.blueprints);
  return useMemo(() => chosenBlueprint({ chosen, blueprints }), [chosen, blueprints]);
}

/** A blueprint's rules as the form shows them (for the cards' summaries). */
export const blueprintFormRules = (b: SystemBlueprint | MyBlueprint) => rulesToForm(b.rules);
