/**
 * User-owned models (Phase 3R, docs/phases/phase-3r.md). A model is a list of rule groups; a group
 * may be a graded section; each rule is one line with a kind and an outcome scope. Ids are plain
 * strings: database uuids in the app, template keys in templates and the lab. Order is array order.
 */

/** Check = graded; Hard rule = a miss makes the verdict "Rule break"; Info = shown, never graded. */
export type RuleKind = "check" | "hard" | "info";
export const RULE_KINDS: readonly RuleKind[] = ["check", "hard", "info"];
export const RULE_KIND_LABELS: Readonly<Record<RuleKind, string>> = { check: "Check", hard: "Hard rule", info: "Info" };

/** Which trades a rule is checked on (Q99). */
export type AppliesTo = "always" | "winner" | "loser" | "breakeven";
export const APPLIES_TO: readonly AppliesTo[] = ["always", "winner", "loser", "breakeven"];
export const APPLIES_TO_LABELS: Readonly<Record<AppliesTo, string>> = {
  always: "Every trade",
  winner: "Winners",
  loser: "Losers",
  breakeven: "Breakevens",
};

/** A closed trade's outcome, decided on unrounded net R with the account's breakeven band. */
export type Outcome = "winner" | "loser" | "breakeven";

export interface ModelRule {
  readonly id: string;
  /** One line (no line break), 1–200 characters. */
  readonly text: string;
  /** Optional longer explanation, shown under the rule. */
  readonly detail?: string;
  readonly kind: RuleKind;
  readonly appliesTo: AppliesTo;
  /** A Mistakes tag added when the rule is missed. Never on an Info rule. */
  readonly mistakeTagId: string | null;
  /** Archived rules stay for history (Q-D) but are no longer graded. */
  readonly archived: boolean;
  /**
   * A fact the grading panel checks for you (V1.1 P1-10, 0028): it pre-fills Met or Missed, and you
   * confirm. Absent or null = checked by hand. Never kept in a grade's snapshot.
   */
  readonly autoCheck?: AutoCheck | null;
}

/** What an auto-checked rule reads: a usable stop, risk within your cap, opened inside an execution window. */
export type AutoCheck = "stop" | "risk-cap" | "window";

export const AUTO_CHECK_LABELS: Readonly<Record<AutoCheck, string>> = {
  stop: "The trade has a usable stop",
  "risk-cap": "Risk is within your cap",
  window: "Opened inside one of your execution windows",
};

export interface ModelRuleGroup {
  readonly id: string;
  readonly title: string;
  /** A graded section passes only when every applicable rule in it is met (Q-B). */
  readonly graded: boolean;
  readonly archived: boolean;
  readonly rules: readonly ModelRule[];
}

export interface TradingModel {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /**
   * The lowest passing score as a fraction (0–1], or null for none. Below it the verdict is
   * "Rule break". Ikram's templates use 0.8, i.e. 4 of 5 sections (audit_rubric "Rating scale").
   */
  readonly passMark: number | null;
  /** The model's minimum reward in R (risk_management §2), or null. */
  readonly minR: number | null;
  readonly archived: boolean;
  readonly groups: readonly ModelRuleGroup[];
}

/** Any line break, Unicode's included; names, titles, rules and tags are one line (0015 checks the same). */
export const LINE_BREAK = /[\r\n\v\f\u0085\u2028\u2029]/;

/** The text on one line: each run of line breaks becomes a space. */
export function oneLine(text: string): string {
  return text.replace(/[\r\n\v\f\u0085\u2028\u2029]+/g, " ");
}

/** Active groups, each with only its active rules. */
export function activeGroups(model: TradingModel): readonly ModelRuleGroup[] {
  return model.groups.filter((g) => !g.archived).map((g) => ({ ...g, rules: g.rules.filter((r) => !r.archived) }));
}

/** Every active rule in order, with the group it sits in. */
export function activeRules(model: TradingModel): readonly { readonly group: ModelRuleGroup; readonly rule: ModelRule }[] {
  return activeGroups(model).flatMap((group) => group.rules.map((rule) => ({ group, rule })));
}
