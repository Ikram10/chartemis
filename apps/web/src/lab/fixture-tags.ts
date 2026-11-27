/**
 * The tag categories the fixture screens show (Trade page, Notebook, Reports tag tabs), built from
 * the London/NY FX tag library and the trading settings template (Phase 4A-ii; the versioned
 * taxonomy is retired). They keep the shape of the fixtures.md "Tags" table: SLQ's pick tags
 * (`pro trend` / `counter trend`, `pd swept`) and `discretion` sit under Setups, and Execution
 * Window and Session are derived from the open time (design-direction §4).
 */
import { TAG_LIBRARY_TEMPLATE } from "@chartemis/core";
import { TEMPLATE_KEY_OF, type FixtureModelName } from "./fixture-review";
import { LAB_SETTINGS } from "./trading-settings";

export interface DisplayTag {
  readonly value: string;
  readonly description?: string;
  /** Fixture models whose trades may carry it; null = every model the category applies to. */
  readonly models: readonly FixtureModelName[] | null;
}

export interface DisplayCategory {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  /** Fixture models whose trades carry the category; null = every trade. */
  readonly models: readonly FixtureModelName[] | null;
  /** Derived from the open time, never tagged by hand. */
  readonly derived: boolean;
  readonly tags: readonly DisplayTag[];
}

const NAMES = Object.entries(TEMPLATE_KEY_OF) as [FixtureModelName, string][];
const modelsOf = (keys: readonly string[]): FixtureModelName[] | null => (keys.length ? NAMES.filter(([, k]) => keys.includes(k)).map(([n]) => n) : null);
const library = (id: string) => {
  const c = TAG_LIBRARY_TEMPLATE.find((x) => x.id === id);
  if (!c) throw new Error(`No tag library category ${id}`);
  return c;
};
const fromLibrary = (id: string): DisplayCategory => {
  const c = library(id);
  return {
    id,
    label: c.label,
    ...(c.description ? { description: c.description } : {}),
    models: modelsOf(c.models),
    derived: false,
    tags: c.tags.map((t) => ({ value: t.value, ...(t.description ? { description: t.description } : {}), models: modelsOf(t.models) })),
  };
};

/** Setups as the fixtures list them: the setups, SLQ's picks and discretion. */
const setups: DisplayCategory = {
  id: "setups",
  label: "Setups",
  models: null,
  derived: false,
  tags: ["setups", "slq-trend", "slq-context", "discretion"].flatMap((id) => fromLibrary(id).tags.map((t) => ({ ...t, models: t.models ?? fromLibrary(id).models }))),
};

const traded = new Set(LAB_SETTINGS.executionWindows.map((w) => w.sessionId));

/** Shown with derived Execution Window tags (audit_rubric §4 Execution Window; playbook §1). */
export const WINDOW_NOTE =
  "Labels are normal-period UK times. During DST mismatch weeks (UK = NY + 4h), windows run 1 hour earlier in UK time — tag by the equivalent normal-period window (e.g. 06:15 UK entry = `7 - 8am`).";

/** In the order the fixture screens list them (Model is a field of its own). */
export const FIXTURE_TAG_CATEGORIES: readonly DisplayCategory[] = [
  fromLibrary("trend"),
  setups,
  {
    id: "session",
    label: "Session",
    models: null,
    derived: true,
    tags: LAB_SETTINGS.sessions.filter((s) => traded.has(s.id)).map((s) => ({ value: s.label.toLowerCase(), models: null })),
  },
  fromLibrary("premiumDiscount"),
  fromLibrary("poi"),
  fromLibrary("news"),
  { id: "executionWindow", label: "Execution Window", description: WINDOW_NOTE, models: null, derived: true, tags: LAB_SETTINGS.executionWindows.map((w) => ({ value: w.label, models: null })) },
  fromLibrary("mistakes"),
];

export const fixtureCategory = (id: string) => FIXTURE_TAG_CATEGORIES.find((c) => c.id === id);
export const fixtureTagValues = (id: string) => fixtureCategory(id)?.tags.map((t) => t.value) ?? [];

/** A category (or tag) applies to a fixture model's trades. */
export const appliesTo = (scope: { readonly models: readonly FixtureModelName[] | null }, model: FixtureModelName) => scope.models === null || scope.models.includes(model);

/** The playbook description of a fixture tag, else its category's note. */
export function fixtureTagDescription(categoryId: string, value: string): string | undefined {
  const c = fixtureCategory(categoryId);
  return c?.tags.find((t) => t.value === value)?.description ?? c?.description;
}

/** The tag library id of a fixture tag (for core `checkTags`); null for a derived tag. */
export function libraryTagId(categoryId: string, value: string): string | null {
  const ids = categoryId === "setups" ? ["setups", "slq-trend", "slq-context", "discretion"] : [categoryId];
  for (const id of ids) {
    const t = TAG_LIBRARY_TEMPLATE.find((c) => c.id === id)?.tags.find((x) => x.value === value);
    if (t) return t.id;
  }
  return null;
}
