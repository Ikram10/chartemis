/**
 * Tag taxonomy — copied from docs/trading/audit_rubric.md §4 (v3.5) and playbook.md §8.
 * Tag pickers in the app are limited to these values.
 * `wrong trigger`, `dual sweep violation` and `no dxy confirmation` were confirmed active by
 * Ikram on 15 Nov 2026 (the rubric still words them as "recommended new").
 */

import type { ModelId } from "./rules";

/** What a trade is tagged as: one of the three models, or a discretion trade with no model (Q29). */
export type TagScope = ModelId | "discretion";

export interface Tag {
  readonly value: string;
  readonly description?: string;
  /** Older tag names that map onto this one (rubric "recommended merges"). */
  readonly aliases?: readonly string[];
  /** For setup tags: the model the setup belongs to. */
  readonly model?: ModelId | "discretion";
  /**
   * For SLQ context tags in Setups (playbook §8): tags sharing a `pick` group are mutually
   * exclusive; `required` means every trade of that model carries one of the group.
   */
  readonly pick?: { readonly group: string; readonly required: boolean };
  /** Models whose trades may carry this tag; absent = every model the category applies to. */
  readonly models?: readonly TagScope[];
  /**
   * The tag's identity across taxonomy versions (Q103): kept when the tag is renamed or edited, new
   * for a new tag. Set on saved versions only (`tags.lineage_id`); the constants here have none.
   */
  readonly lineage?: string;
}

export interface TagCategory {
  readonly id: string;
  readonly label: string;
  readonly src: string;
  /** Category-level note, shown with the tags. */
  readonly description?: string;
  /** Models whose trades carry this category; absent = every model and discretion trades. */
  readonly models?: readonly TagScope[];
  readonly tags: readonly Tag[];
}

const a = (value: string, description?: string, extra: Partial<Tag> = {}): Tag => ({
  value,
  ...(description ? { description } : {}),
  ...extra,
});

export const TAXONOMY: readonly TagCategory[] = [
  {
    id: "model",
    label: "Model",
    src: "audit_rubric.md §4 Model",
    // A discretion trade has no model (Q29).
    models: ["slq", "smc", "smc 2.0"],
    tags: [
      a("slq", "Session Liquidity model"),
      a("smc", "Traditional SMC model"),
      a("smc 2.0", "SMC 2.0 model"),
    ],
  },
  {
    id: "trend",
    label: "Trend",
    src: "audit_rubric.md §4 Trend; playbook.md §3 M15 Trend Phases",
    models: ["smc", "smc 2.0"],
    tags: [
      a("change of character", "M15 swing range formed from a CHoCH (first phase of reversal)"),
      a("confirmed reversal", "First M15 BOS after the CHoCH"),
      a("trending", "After the second BOS"),
    ],
  },
  {
    id: "setups",
    label: "Setups",
    src: "audit_rubric.md §4 Setups; playbook.md §8",
    tags: [
      a("london sweep asia", "London sweeps the pullback side of Asia; M1 CHoCH in London", { model: "smc" }),
      a("frankfurt sweep continuation", "Frankfurt sweeps Asia + M1 CHoCH; M1 BOS entry during London", { model: "smc" }),
      a("frankfurt sweep reversal", "Frankfurt sweeps Asia; M1 CHoCH occurs in London", { model: "smc" }),
      a("lull continuation", "Lull sweeps London/Asia + M1 CHoCH; NY gives the continuation (M1 BOS)", { model: "smc" }),
      a("lull reversal", "Lull sweeps London/Asia; NY provides the M1 CHoCH", { model: "smc" }),
      a("ny continuation from london", "NY trade from a strong POI created between London open and NY open; M1 CHoCH", { model: "smc" }),
      a("ny sweep asia", "New York sweeps the pullback side of Asia; M1 CHoCH in NY", { model: "smc" }),
      a("ny sweep london", "New York sweeps the pullback side of London; M1 CHoCH in NY", { model: "smc" }),
      a("london poi continuation", "No Asia sweep; London trade from a strong M15 POI with no M5 swing taken; M1 CHoCH", { model: "smc" }),
      a("slq london sweep asia", "London V1 — Asia taken during London", { model: "slq" }),
      a("slq frankfurt sweep asia", "London V2 — Asia taken in Frankfurt (05:00–07:00), M5 manipulation after London opens", { model: "slq" }),
      a("slq ny sweep london", "NY V1 — London taken during New York", { model: "slq" }),
      a("slq lull sweep london", "NY V2 — London taken in the Lull (10:00–12:00, between London and New York), M5 manipulation after NY opens", { model: "slq" }),
      a("pro trend", "SLQ context: trade in the direction of the M15 structure, any phase", { model: "slq", pick: { group: "slq trend", required: true } }),
      a("counter trend", "SLQ context: trade against the M15 structure direction, any phase", { model: "slq", pick: { group: "slq trend", required: true } }),
      a("pd swept", "SLQ context: the session sweep also took PDH / PDL (PWH / PWL alone does not count); changes no rule or star", { model: "slq", pick: { group: "slq pd", required: false } }),
      a("smc 2.0 m5 liquidation", "No dual sweep (one side swept allowed); M15 `trending`; strong M15 POI; M5 liquidation at the POI + M1 MSS", { model: "smc 2.0" }),
      a("discretion", "Outside the playbook; full reasoning required; max 0.5% risk (more = ⭐ 4 fail)", { model: "discretion" }),
    ],
  },
  {
    id: "session",
    label: "Session",
    src: "audit_rubric.md §4 Session",
    tags: [a("london"), a("new york")],
  },
  {
    id: "premiumDiscount",
    label: "Premium/Discount",
    src: "audit_rubric.md §4 Premium/Discount",
    models: ["smc", "smc 2.0"],
    tags: [a("discount"), a("premium")],
  },
  {
    id: "poi",
    label: "Point of Interest",
    src: "audit_rubric.md §4 Point of Interest; playbook.md §3 POI Types",
    models: ["smc", "smc 2.0"],
    tags: [
      a("strong", "Formed from an area that caused a structural break (impact)"),
      a("broad", "Large auction range / previous cluster"),
      a("weak", "Formed from an area with no structural break (no impact)"),
      a("empty leg", "No POI"),
    ],
  },
  {
    id: "news",
    label: "News",
    src: "audit_rubric.md §4 News; risk_management.md §4",
    tags: [
      a("no news"),
      a("entered after news"),
      a("held through moderate news"),
      a("closed before high impact"),
    ],
  },
  {
    id: "executionWindow",
    label: "Execution Window",
    src: "audit_rubric.md §4 Execution Window; playbook.md §1",
    description:
      "Labels are normal-period UK times. During DST mismatch weeks (UK = NY + 4h), windows run 1 hour earlier in UK time — tag by the equivalent normal-period window (e.g. 06:15 UK entry = `7 - 8am`).",
    tags: [a("7 - 8am"), a("8 - 9am"), a("9 - 10am"), a("12 - 1pm"), a("1 - 2pm"), a("2 - 3pm"), a("3 - 4pm")],
  },
  {
    id: "mistakes",
    label: "Mistakes",
    src: "audit_rubric.md §4 Mistakes",
    tags: [
      a("counter htf fade", "SMC models: traded into an opposing Daily POI before 5R. SLQ: opposing Daily POI inside the 2R path."),
      a("market chased", "Market order instead of a resting limit"),
      a("entry can be refined", "Entry too wide; a refined entry would have given better R"),
      a("premature breakeven", "Moved to BE before the model's BE condition (SLQ: any BE except the Option 2 runner after the 4R partial; SMC: before an M5 BOS)", { aliases: ["moved stop loss to early"] }),
      a("pre-target exit", "Exited manually before the model target (2R SLQ / 5R partial SMC)", { aliases: ["sub 2r exit"] }),
      a("wrong trigger", "Trigger doesn't match the logged model"),
      // Only SLQ and SMC 2.0 can break the dual-sweep rule (its own description; Ikram, 21 Nov 2026, Q55).
      a("dual sweep violation", "SLQ or SMC 2.0 taken after both sides swept", { models: ["slq", "smc 2.0"] }),
      a("no dxy confirmation", "Entered before DXY's M15 close back inside"),
    ],
  },
] as const;

/** 2026-11-24.1: the Model category is scoped to the three models, so discretion trades carry none (Q29). */
export const TAXONOMY_VERSION = "2026-11-24.1";

export function tagsFor(categoryId: string): readonly Tag[] {
  return TAXONOMY.find((c) => c.id === categoryId)?.tags ?? [];
}

export interface TradeTag {
  readonly category: string;
  readonly value: string;
}

/**
 * Checks one trade's tags against the model scoping in playbook §8 (Ikram, 18 Nov 2026):
 * - every tag exists, and its category applies to the trade's model;
 * - exactly one setup tag of that model;
 * - per pick group of that model: at most one tag, and exactly one when required
 *   (SLQ: one of `pro trend` / `counter trend`; `pd swept` optional).
 * A discretion trade (Q29, Ikram 24 Nov 2026) has no model: it carries the `discretion` Setups tag
 * plus News, Execution Window, Session and Mistakes (every mistake but `dual sweep violation`).
 * Returns the problems found; an empty list means the tags are valid.
 */
export function checkTradeTags(model: TagScope, tags: readonly TradeTag[]): string[] {
  const problems: string[] = [];
  for (const tag of tags) {
    const category = TAXONOMY.find((c) => c.id === tag.category);
    if (!category) {
      problems.push(`unknown category: ${tag.category}`);
      continue;
    }
    if (category.models && !category.models.includes(model)) problems.push(`${category.label} is not tagged on ${model} trades`);
    const known = category.tags.find((t) => t.value === tag.value);
    if (!known) problems.push(`unknown ${category.label} tag: ${tag.value}`);
    else if (tag.category === "setups" && known.model !== model) problems.push(`${tag.value} belongs to ${known.model}, not ${model}`);
    else if (known.models && !known.models.includes(model)) problems.push(`${tag.value} is not tagged on ${model} trades`);
  }

  const setups = tags
    .filter((t) => t.category === "setups")
    .map((t) => tagsFor("setups").find((s) => s.value === t.value))
    .filter((t): t is Tag => t !== undefined && t.model === model);
  const plain = setups.filter((t) => !t.pick);
  if (plain.length !== 1) problems.push(`needs exactly one ${model} setup tag, has ${plain.length}`);

  const groups = new Map<string, boolean>();
  for (const t of tagsFor("setups")) if (t.model === model && t.pick) groups.set(t.pick.group, t.pick.required);
  for (const [group, required] of groups) {
    const count = setups.filter((t) => t.pick?.group === group).length;
    if (count > 1) problems.push(`only one ${group} tag allowed, has ${count}`);
    if (required && count === 0) problems.push(`needs one ${group} tag`);
  }
  return problems;
}
