/**
 * Filters and the date range in the URL (Phase 5A, docs/phases/phase-5.md "Filter categories").
 *
 * The Filters panel works on keys ("Group:Option", "Group ≥ value"); the URL holds short params
 * (`symbol=EUR/USD`, `side=long`, `tag=<tag id>`, `r_min=1` …), so a filtered view can be shared,
 * reloaded and reached with Back. The spec built from the user's own data maps one to the other
 * (non-negotiable 1: no hard-coded list). Pure, shared by server pages and the client header.
 */
import { tagLabel } from "@/lib/tags/label";
import { addDays, DAY_INSIGHT_KEYS, INSIGHTS, PROCESS_OUTCOME_LABELS, PROCESS_OUTCOME_ORDER, TRADE_INSIGHT_KEYS, type ProcessOutcome, type TradeFilter } from "@chartemis/core";

export interface SpecOption {
  readonly label: string;
  readonly value: string;
}

export interface SpecGroup {
  /**
   * The group's own key, never its label (labels are yours, so a tag category called "Model" must
   * not tick the Model filter; ui-reviewer, 29 Nov): the param, or `tag:<category id>`.
   */
  readonly id: string;
  readonly label: string;
  /** The URL param; a range uses `<param>_min` and `<param>_max`. */
  readonly param: string;
  readonly options?: readonly SpecOption[];
  readonly range?: { readonly unit?: string };
  /** Shown when the group has nothing to pick yet. */
  readonly note?: string;
  /** One option at most (picking one clears the others): yes/no pairs, Discretionary, pick-one tag categories. */
  readonly single?: boolean;
}

export interface SpecCategory {
  readonly id: string;
  readonly label: string;
  readonly groups: readonly SpecGroup[];
}

export interface FilterSources {
  /** Symbols as shown, from your instruments and trades. */
  readonly symbols: readonly string[];
  readonly models: readonly { readonly id: string; readonly name: string }[];
  /** Your tag library (active categories and tags). */
  readonly tagCategories: readonly { readonly id: string; readonly label: string; readonly pickOne?: boolean; readonly tags: readonly { readonly id: string; readonly value: string }[] }[];
  /** Session and execution-window labels from your settings. */
  readonly sessions: readonly string[];
  readonly windows: readonly string[];
  /**
   * Rules graded on your trades (N05, `rule_missed=`), labelled "Model · rule". Optional: without it the
   * Model category has no "Rule missed" group, and a `rule_missed` param still filters but shows no chip.
   */
  readonly rules?: readonly { readonly id: string; readonly label: string }[];
}

/** "Outside every session / window", "No model": never a label a user can type (server-code-reviewer L2). */
const NONE = "~none";
/** At most this many values per param (a crafted URL can repeat one without end). */
const MAX_VALUES = 50;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const yesNo = (yes: string, no: string): SpecOption[] => [
  { label: yes, value: "yes" },
  { label: no, value: "no" },
];

/** The Filters panel's categories and groups, from the user's own data. */
export function buildFilterSpec(src: FilterSources): SpecCategory[] {
  const g = (param: string, label: string, rest: Omit<SpecGroup, "id" | "param" | "label">): SpecGroup => ({ id: param, param, label, ...rest });
  return [
    {
      id: "general",
      label: "General",
      groups: [
        g("symbol", "Symbol", { options: src.symbols.map((s) => ({ label: s, value: s })), note: "No instruments yet" }),
        g("side", "Side", { options: [{ label: "Long", value: "long" }, { label: "Short", value: "short" }], single: true }),
        g("result", "Result", { options: [{ label: "Win", value: "win" }, { label: "Breakeven", value: "breakeven" }, { label: "Loss", value: "loss" }] }),
        g("has_r", "R", { options: yesNo("Has R", "No R (no stop)"), single: true }),
        g("hold", "Intraday / Multiday", { options: [{ label: "Intraday", value: "intraday" }, { label: "Multiday", value: "multiday" }], single: true }),
        g("graded", "Graded", { options: yesNo("Graded", "Not graded"), single: true }),
        g("r", "R-multiple", { range: { unit: "R" } }),
        g("lots", "Position size", { range: { unit: "lots" } }),
      ],
    },
    {
      id: "tags",
      label: "Tags",
      groups: src.tagCategories.length
        ? src.tagCategories.map((c) => ({ id: `tag:${c.id}`, label: c.label, param: "tag", options: c.tags.map((t) => ({ label: tagLabel(t.value), value: t.id })), note: "No tags in this category", single: c.pickOne }))
        : [{ id: "tag", label: "Tags", param: "tag", note: "No tags yet" }],
    },
    {
      id: "day-time",
      label: "Day & Time",
      groups: [
        g("weekday", "Weekday", { options: WEEKDAYS.map((d, i) => ({ label: d, value: String(i) })) }),
        g("session", "Session", { options: [...src.sessions.map((s) => ({ label: s, value: s })), { label: "Outside every session", value: NONE }] }),
        g("window", "Execution window", { options: [...src.windows.map((w) => ({ label: w, value: w })), { label: "Outside every window", value: NONE }] }),
        g("hour", "Hour opened, your time zone (0–23)", { range: { unit: "h" } }),
      ],
    },
    {
      id: "model",
      label: "Model",
      groups: [
        g("model", "Model", { options: [...src.models.map((m) => ({ label: m.name, value: m.id })), { label: "No model", value: NONE }] }),
        g("disc", "Discretionary", { options: [{ label: "Leave out discretionary", value: "exclude" }, { label: "Only discretionary", value: "only" }], single: true }),
        g("rule_break", "Rule break", { options: yesNo("Rule break", "No rule break"), single: true }),
        g("hard_miss", "Hard rule missed", { options: yesNo("Hard rule missed", "No hard rule missed"), single: true }),
        g("a_plus", "A+", { options: yesNo("A+", "Not A+"), single: true }),
        g("stars", "Execution stars", { options: [...[5, 4, 3, 2, 1].map((n) => ({ label: `${n} ${n === 1 ? "star" : "stars"}`, value: String(n) })), { label: "Not rated", value: "none" }] }),
        g("outcome", "Rules vs results", { options: PROCESS_OUTCOME_ORDER.map((o) => ({ label: PROCESS_OUTCOME_LABELS[o].label, value: o })) }),
        ...(src.rules?.length ? [g("rule_missed", "Rule missed", { options: src.rules.map((r) => ({ label: r.label, value: r.id })) })] : []),
      ],
    },
    {
      // The app's own insights (5E), not a user rule: the same list for everyone. A day insight finds every trade of its day.
      id: "insights",
      label: "Insights",
      groups: [
        { id: "insight:trade", label: "On the trade", param: "insight", options: TRADE_INSIGHT_KEYS.map((k) => ({ label: INSIGHTS[k].label, value: k })) },
        { id: "insight:day", label: "On the day", param: "insight", options: DAY_INSIGHT_KEYS.map((k) => ({ label: INSIGHTS[k].label, value: k })) },
      ],
    },
  ];
}

/** Every param a filter can set (the date range is separate). */
export const FILTER_PARAMS = ["symbol", "side", "result", "has_r", "hold", "graded", "r_min", "r_max", "lots_min", "lots_max", "tag", "weekday", "session", "window", "hour_min", "hour_max", "model", "disc", "rule_break", "hard_miss", "a_plus", "outcome", "stars", "insight"] as const;

/**
 * Lab-only filter params (N05): read, detected and carried only when a caller opts in
 * (`FilterParamOptions`), so a live URL that names one behaves as if it didn't.
 */
export const LAB_FILTER_PARAMS = ["rule_missed"] as const;

const paramsFor = (options: FilterParamOptions): readonly string[] => (options.rulesMissed ? [...FILTER_PARAMS, ...LAB_FILTER_PARAMS] : FILTER_PARAMS);

export type ParamsInput = URLSearchParams | Readonly<Record<string, string | readonly string[] | undefined>>;

function toSearch(input: ParamsInput): URLSearchParams {
  if (input instanceof URLSearchParams) return input;
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    for (const x of typeof v === "string" ? [v] : v) out.append(k, x);
  }
  return out;
}

const boundSymbol = (bound: "min" | "max") => (bound === "min" ? "≥" : "≤");
/** A range key, by group id: "r ≥ 1.5". */
export const rangeKey = (group: string, bound: "min" | "max", value: string) => `${group} ${boundSymbol(bound)} ${value}`;
/** An option key, by group id: "side:Short", "tag:<category id>:market chased". */
const optionKey = (group: string, option: string) => `${group}:${option}`;

/** A plain decimal ("1.5", "-2"); anything else (hex, commas, words) is no bound. */
const finite = (s: string | null) => {
  if (s === null || !/^\s*-?\d+(\.\d+)?\s*$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

/** The panel keys the URL selects (unknown values are dropped). */
export function keysFromParams(input: ParamsInput, spec: readonly SpecCategory[]): string[] {
  const p = toSearch(input);
  const keys: string[] = [];
  for (const g of spec.flatMap((c) => c.groups)) {
    if (g.range) {
      for (const bound of ["min", "max"] as const) {
        const v = finite(p.get(`${g.param}_${bound}`));
        if (v !== undefined) keys.push(rangeKey(g.id, bound, String(v)));
      }
      continue;
    }
    const values = p.getAll(g.param);
    for (const o of g.options ?? []) if (values.includes(o.value)) keys.push(optionKey(g.id, o.label));
  }
  return keys;
}

/** The URL with the filter params replaced by these keys; other params (date range, view) are kept. */
export function paramsFromKeys(keys: readonly string[], spec: readonly SpecCategory[], current: ParamsInput = {}): URLSearchParams {
  const out = new URLSearchParams(toSearch(current));
  for (const name of FILTER_PARAMS) out.delete(name);
  // A spec's own groups are replaced too (the lab's Rule missed, which isn't in FILTER_PARAMS).
  for (const g of spec.flatMap((c) => c.groups)) for (const name of g.range ? [`${g.param}_min`, `${g.param}_max`] : [g.param]) out.delete(name);
  for (const g of spec.flatMap((c) => c.groups)) {
    if (g.range) {
      for (const bound of ["min", "max"] as const) {
        const prefix = rangeKey(g.id, bound, "");
        const v = finite(keys.find((k) => k.startsWith(prefix))?.slice(prefix.length) ?? null);
        if (v !== undefined) out.set(`${g.param}_${bound}`, String(v));
      }
      continue;
    }
    for (const o of g.options ?? []) if (keys.includes(optionKey(g.id, o.label))) out.append(g.param, o.value);
  }
  return out;
}

/** The URL's filters and date range as a query string, to carry across tabs (other params, such as `month`, stay behind). */
export function carriedQuery(input: ParamsInput, options: FilterParamOptions = {}): string {
  const p = toSearch(input);
  const out = new URLSearchParams();
  for (const k of [...paramsFor(options), "range", "from", "to"]) for (const v of p.getAll(k)) out.append(k, v);
  return out.toString();
}

/** The URL sets a filter or a date range. */
export function asksForFilters(input: ParamsInput, options: FilterParamOptions = {}): boolean {
  const p = toSearch(input);
  return [...paramsFor(options), "range", "from", "to"].some((k) => p.has(k));
}

/** A key as its chip reads: "Side: Short", "Mistakes: market chased", "R-multiple ≥ 1.5 R". */
export function chipLabel(key: string, spec: readonly SpecCategory[]): string {
  for (const g of spec.flatMap((c) => c.groups)) {
    if (g.range) {
      for (const bound of ["min", "max"] as const) {
        const prefix = rangeKey(g.id, bound, "");
        if (key.startsWith(prefix)) return `${g.label.replace(/,.*$/, "")} ${boundSymbol(bound)} ${key.slice(prefix.length)}${g.range.unit ? ` ${g.range.unit}` : ""}`;
      }
    } else if (key.startsWith(`${g.id}:`)) return `${g.label}: ${key.slice(g.id.length + 1)}`;
  }
  return key;
}

/** Yes, no, or absent when both or neither are picked. */
function flag(values: readonly string[]): boolean | undefined {
  const yes = values.includes("yes");
  const no = values.includes("no");
  return yes === no ? undefined : yes;
}

/**
 * The filter the URL describes. Tag params are tag ids, turned into category → values through the
 * spec's tag groups (`tagIndex`: tag id → category id and value).
 */
export interface FilterParamOptions {
  /**
   * Read `rule_missed=` (N05). Lab only until the live dataset carries each grade's missed rules:
   * a live trade has no `missedRuleIds`, so the filter would drop every trade.
   */
  readonly rulesMissed?: boolean;
}

export function filterFromParams(input: ParamsInput, tagIndex: ReadonlyMap<string, { readonly category: string; readonly value: string }> = new Map(), options: FilterParamOptions = {}): TradeFilter {
  const p = toSearch(input);
  const list = (name: string) => [...new Set(p.getAll(name).filter((v) => v !== ""))].slice(0, MAX_VALUES);
  const nullable = (values: readonly string[]) => values.map((v) => (v === NONE ? null : v));
  const ints = (values: readonly string[], max: number) => values.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= max);
  const holds = list("hold");
  const disc = p.get("disc");
  const tags: Record<string, string[]> = {};
  for (const id of list("tag")) {
    const t = tagIndex.get(id);
    if (t) tags[t.category] = [...(tags[t.category] ?? []), t.value];
  }
  const range = (name: string) => {
    const min = finite(p.get(`${name}_min`));
    const max = finite(p.get(`${name}_max`));
    return min === undefined && max === undefined ? undefined : { min, max };
  };
  return {
    symbols: list("symbol"),
    sides: list("side").filter((s): s is "long" | "short" => s === "long" || s === "short"),
    results: list("result").filter((s): s is "win" | "breakeven" | "loss" => s === "win" || s === "breakeven" || s === "loss"),
    hasR: flag(list("has_r")),
    intraday: holds.includes("intraday") === holds.includes("multiday") ? undefined : holds.includes("intraday"),
    graded: flag(list("graded")),
    r: range("r"),
    lots: range("lots"),
    tags,
    weekdays: ints(list("weekday"), 6),
    hours: hourRange(finite(p.get("hour_min")), finite(p.get("hour_max"))),
    sessions: nullable(list("session")),
    windows: nullable(list("window")),
    models: nullable(list("model")),
    discretionary: disc === "exclude" || disc === "only" ? disc : "include",
    ruleBreak: flag(list("rule_break")),
    hardRuleMissed: flag(list("hard_miss")),
    aPlus: flag(list("a_plus")),
    outcomes: list("outcome").filter((o): o is ProcessOutcome => (PROCESS_OUTCOME_ORDER as readonly string[]).includes(o)),
    stars: list("stars").flatMap((v): (number | "none")[] => (v === "none" ? ["none"] : /^[1-5]$/.test(v) ? [Number(v)] : [])),
    insights: list("insight").filter((k) => Object.hasOwn(INSIGHTS, k)),
    rulesMissed: options.rulesMissed ? list("rule_missed") : [],
  };
}

/** The hours a from/to range covers (0–23, both included); none when neither bound is set. */
function hourRange(min: number | undefined, max: number | undefined): number[] {
  if (min === undefined && max === undefined) return [];
  const lo = Math.max(0, Math.ceil(min ?? 0));
  const hi = Math.min(23, Math.floor(max ?? 23));
  // An impossible range matches nothing, never everything.
  return lo <= hi ? Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) : [-1];
}

/** tag id → its category id and value, from the spec sources. */
export const tagIndexOf = (src: Pick<FilterSources, "tagCategories">) =>
  new Map(src.tagCategories.flatMap((c) => c.tags.map((t) => [t.id, { category: c.id, value: t.value }] as const)));

/* --------------------------------------------------------------- Date range --------------------------------------------------------------- */

export type RangePreset = "this-month" | "last-month" | "this-year" | "all" | "custom";

export const RANGE_PRESETS: readonly { readonly id: Exclude<RangePreset, "custom">; readonly label: string }[] = [
  { id: "all", label: "All time" },
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "this-year", label: "This year" },
];

export interface DateRange {
  readonly preset: RangePreset;
  /** Day keys in the user's zone, both included; absent = open. */
  readonly from?: string;
  readonly to?: string;
  readonly label: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (s: string | null): s is string => s !== null && DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const shortDate = (key: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));

/** "2–13 Nov 2026", "28 Oct – 13 Nov 2026", "29 Dec 2026 – 2 Jan 2027": the shared month or year once. */
function spanLabel(from: string, to: string): string {
  if (from === to) return shortDate(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))}–${shortDate(to)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) {
    const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${from}T00:00:00Z`));
    return `${dayMonth} – ${shortDate(to)}`;
  }
  return `${shortDate(from)} – ${shortDate(to)}`;
}

/** The date range the URL asks for, worked out against `today` (a day key in the user's zone). */
export function dateRangeFromParams(input: ParamsInput, today: string, fallback: Exclude<RangePreset, "custom"> = "all"): DateRange {
  const p = toSearch(input);
  const raw = p.get("range");
  const preset: RangePreset = raw === "this-month" || raw === "last-month" || raw === "this-year" || raw === "all" || raw === "custom" ? raw : fallback;
  const month = today.slice(0, 7);
  switch (preset) {
    case "all":
      return { preset, label: "All time" };
    case "this-month":
      return { preset, from: `${month}-01`, to: today, label: "This month" };
    case "last-month": {
      const lastDay = addDays(`${month}-01`, -1);
      return { preset, from: `${lastDay.slice(0, 7)}-01`, to: lastDay, label: "Last month" };
    }
    case "this-year":
      return { preset, from: `${today.slice(0, 4)}-01-01`, to: today, label: "This year" };
    case "custom": {
      const f = p.get("from");
      const t = p.get("to");
      let from = isDay(f) ? f : undefined;
      let to = isDay(t) ? t : undefined;
      if (from && to && from > to) [from, to] = [to, from];
      if (!from && !to) return { preset: "all", label: "All time" };
      return { preset, from, to, label: from && to ? spanLabel(from, to) : from ? `From ${shortDate(from)}` : `To ${shortDate(to!)}` };
    }
  }
}

/** The URL with the date range set (the default preset leaves no param). */
export function paramsWithRange(current: ParamsInput, range: { preset: RangePreset; from?: string; to?: string }, fallback: Exclude<RangePreset, "custom"> = "all"): URLSearchParams {
  const out = new URLSearchParams(toSearch(current));
  out.delete("range");
  out.delete("from");
  out.delete("to");
  if (range.preset !== fallback) out.set("range", range.preset);
  if (range.preset === "custom") {
    if (range.from) out.set("from", range.from);
    if (range.to) out.set("to", range.to);
  }
  return out;
}
