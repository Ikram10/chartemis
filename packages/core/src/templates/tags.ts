/**
 * Ikram's tags as a tag-library template (Phase 3R), from audit_rubric §4 and playbook §8. Since
 * Phase 4A-ii this is the one place those tags live (the versioned taxonomy is retired); the doc
 * checks are in tags.test.ts. Changes from the versioned taxonomy, for Ikram's approval
 * at 3R-i-b:
 * - Model, Session and Execution Window are not tag categories: the model is chosen on the
 *   trade, and session and window are derived from the entry time and the user's settings.
 * - "Pick one" is a category property, so SLQ's pick groups become their own categories:
 *   "SLQ trend" (`pro trend` / `counter trend`, one required) and "SLQ context" (`pd swept`).
 * - `discretion` gets its own category ("Discretion", any trade, with or without a model), so a
 *   discretionary trade can carry it beside its model's setup tag (audit_rubric §4 v3.6); Setups
 *   stays pick-one. The trade's discretionary flag (Q101) is separate from the tag.
 * Scopes name model template keys; creating a model from a template maps them to its id.
 */
import type { LibraryCategory, LibraryTag, TagCategoryKind } from "../models/tags";

export interface TemplateCategory extends LibraryCategory {
  readonly src: string;
  readonly tags: readonly LibraryTag[];
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** A template tag's id: "<category>.<value slug>", e.g. "mistakes.no-dxy-confirmation". */
export const tagId = (categoryId: string, value: string) => `${categoryId}.${slug(value)}`;

interface TagSpec {
  readonly value: string;
  readonly description?: string;
  readonly aliases?: readonly string[];
  /** Model template keys the tag applies to; none = every model the category applies to. */
  readonly models?: readonly string[];
  readonly noModel?: boolean;
}

const tags = (categoryId: string, noModelDefault: boolean, specs: readonly TagSpec[]): LibraryTag[] =>
  specs.map(({ value, description, aliases, models = [], noModel = noModelDefault }) => ({
    id: tagId(categoryId, value),
    value,
    ...(description ? { description } : {}),
    ...(aliases ? { aliases } : {}),
    models,
    noModel,
    archived: false,
  }));

function category(
  id: string,
  label: string,
  kind: TagCategoryKind,
  options: { pickOne: boolean; required: boolean; models: readonly string[]; noModel: boolean; src: string; description?: string },
  specs: readonly TagSpec[],
): TemplateCategory {
  return { id, label, kind, ...options, archived: false, tags: tags(id, options.noModel, specs) };
}

export const TAG_LIBRARY_TEMPLATE: readonly TemplateCategory[] = [
  category(
    "setups",
    "Setups",
    "setups",
    { pickOne: true, required: true, models: [], noModel: false, src: "audit_rubric.md §4 Setups; playbook.md §8" },
    [
      { value: "london sweep asia", description: "London sweeps the pullback side of Asia; M1 CHoCH in London", models: ["smc"] },
      { value: "frankfurt sweep continuation", description: "Frankfurt sweeps Asia + M1 CHoCH; M1 BOS entry during London", models: ["smc"] },
      { value: "frankfurt sweep reversal", description: "Frankfurt sweeps Asia; M1 CHoCH occurs in London", models: ["smc"] },
      { value: "lull continuation", description: "Lull sweeps London/Asia + M1 CHoCH; NY gives the continuation (M1 BOS)", models: ["smc"] },
      { value: "lull reversal", description: "Lull sweeps London/Asia; NY provides the M1 CHoCH", models: ["smc"] },
      { value: "ny continuation from london", description: "NY trade from a strong POI created between London open and NY open; M1 CHoCH", models: ["smc"] },
      { value: "ny sweep asia", description: "New York sweeps the pullback side of Asia; M1 CHoCH in NY", models: ["smc"] },
      { value: "ny sweep london", description: "New York sweeps the pullback side of London; M1 CHoCH in NY", models: ["smc"] },
      { value: "london poi continuation", description: "No Asia sweep; London trade from a strong M15 POI with no M5 swing taken; M1 CHoCH", models: ["smc"] },
      { value: "slq london sweep asia", description: "London V1 — Asia taken during London", models: ["slq"] },
      { value: "slq frankfurt sweep asia", description: "London V2 — Asia taken in Frankfurt (05:00–07:00), M5 manipulation after London opens", models: ["slq"] },
      { value: "slq ny sweep london", description: "NY V1 — London taken during New York", models: ["slq"] },
      { value: "slq lull sweep london", description: "NY V2 — London taken in the Lull (10:00–12:00, between London and New York), M5 manipulation after NY opens", models: ["slq"] },
      { value: "smc 2.0 m5 liquidation", description: "No dual sweep (one side swept allowed); M15 `trending`; strong M15 POI; M5 liquidation at the POI + M1 MSS", models: ["smc-2-0"] },
    ],
  ),
  category(
    "slq-trend",
    "SLQ trend",
    "custom",
    { pickOne: true, required: true, models: ["slq"], noModel: false, src: "playbook.md §8 (pro trend / counter trend: pick one)" },
    [
      { value: "pro trend", description: "SLQ context: trade in the direction of the M15 structure, any phase", models: ["slq"] },
      { value: "counter trend", description: "SLQ context: trade against the M15 structure direction, any phase", models: ["slq"] },
    ],
  ),
  category(
    "slq-context",
    "SLQ context",
    "custom",
    { pickOne: true, required: false, models: ["slq"], noModel: false, src: "playbook.md §8 (pd swept: optional)" },
    [
      { value: "pd swept", description: "SLQ context: the session sweep also took PDH / PDL (PWH / PWL alone does not count); changes no rule or star", models: ["slq"] },
    ],
  ),
  category(
    "discretion",
    "Discretion",
    "custom",
    { pickOne: false, required: false, models: [], noModel: true, src: "audit_rubric.md §4 Setups (v3.6); playbook.md §8" },
    [
      { value: "discretion", description: "A trade that deliberately breaks part of a model's rules (for example entering early without confirmation), or an idea outside the playbook; full reasoning required; max 0.5% risk (more = star IV fail)." },
    ],
  ),
  category(
    "trend",
    "Trend",
    "custom",
    { pickOne: false, required: false, models: ["smc", "smc-2-0"], noModel: false, src: "audit_rubric.md §4 Trend; playbook.md §3 M15 Trend Phases" },
    [
      { value: "change of character", description: "M15 swing range formed from a CHoCH (first phase of reversal)" },
      { value: "confirmed reversal", description: "First M15 BOS after the CHoCH" },
      { value: "trending", description: "After the second BOS" },
    ],
  ),
  category(
    "premiumDiscount",
    "Premium/Discount",
    "custom",
    { pickOne: false, required: false, models: ["smc", "smc-2-0"], noModel: false, src: "audit_rubric.md §4 Premium/Discount" },
    [
      { value: "discount" },
      { value: "premium" },
    ],
  ),
  category(
    "poi",
    "Point of Interest",
    "custom",
    { pickOne: false, required: false, models: ["smc", "smc-2-0"], noModel: false, src: "audit_rubric.md §4 Point of Interest; playbook.md §3 POI Types" },
    [
      { value: "strong", description: "Formed from an area that caused a structural break (impact)" },
      { value: "broad", description: "Large auction range / previous cluster" },
      { value: "weak", description: "Formed from an area with no structural break (no impact)" },
      { value: "empty leg", description: "No POI" },
    ],
  ),
  category(
    "news",
    "News",
    "custom",
    { pickOne: false, required: false, models: [], noModel: true, src: "audit_rubric.md §4 News; risk_management.md §4" },
    [
      { value: "no news" },
      { value: "entered after news" },
      { value: "held through moderate news" },
      { value: "closed before high impact" },
    ],
  ),
  category(
    "mistakes",
    "Mistakes",
    "mistakes",
    { pickOne: false, required: false, models: [], noModel: true, src: "audit_rubric.md §4 Mistakes" },
    [
      { value: "counter htf fade", description: "SMC models: traded into an opposing Daily POI before 5R. SLQ: opposing Daily POI inside the 2R path." },
      { value: "market chased", description: "Market order instead of a resting limit" },
      { value: "entry can be refined", description: "Entry too wide; a refined entry would have given better R" },
      { value: "premature breakeven", description: "Moved to BE before the model's BE condition (SLQ: any BE except the Option 2 runner after the 4R partial; SMC: before an M5 BOS)", aliases: ["moved stop loss to early"] },
      { value: "pre-target exit", description: "Exited manually before the model target (2R SLQ / 5R partial SMC)", aliases: ["sub 2r exit"] },
      { value: "wrong trigger", description: "Trigger doesn't match the logged model" },
      { value: "dual sweep violation", description: "SLQ or SMC 2.0 taken after both sides swept", models: ["slq", "smc-2-0"], noModel: false },
      { value: "no dxy confirmation", description: "Entered before DXY's M15 close back inside" },
    ],
  ),
];
