/**
 * What a model must satisfy to be saved. The database checks the same (Phase 3R-i-c), so the
 * editor can show a problem beside its field before a save is refused.
 */
import { inScope, mistakesCategory, type TagLibrary } from "./tags";
import { APPLIES_TO, LINE_BREAK, RULE_KINDS, type TradingModel } from "./types";

export const MODEL_LIMITS = { name: 60, description: 1000, groupTitle: 80, ruleText: 200, ruleDetail: 2000 } as const;

export function modelProblems(model: TradingModel, library?: TagLibrary): string[] {
  const problems: string[] = [];
  const name = model.name.trim();
  if (!name) problems.push("The model needs a name.");
  if (name.length > MODEL_LIMITS.name) problems.push(`The name is longer than ${MODEL_LIMITS.name} characters.`);
  if (model.description.length > MODEL_LIMITS.description) problems.push(`The description is longer than ${MODEL_LIMITS.description} characters.`);
  if (model.passMark !== null && !(model.passMark > 0 && model.passMark <= 1)) problems.push("The pass mark must be above 0 and at most 100%.");
  if (model.minR !== null && !(Number.isFinite(model.minR) && model.minR > 0)) problems.push("The minimum reward must be above 0R.");

  const mistakes = library ? mistakesCategory(library) : undefined;
  const seen = new Set<string>();
  model.groups.forEach((group, gi) => {
    const where = `Group ${gi + 1}`;
    const title = group.title.trim();
    if (!title) problems.push(`${where} needs a title.`);
    else if (title.length > MODEL_LIMITS.groupTitle) problems.push(`${where}: the title is longer than ${MODEL_LIMITS.groupTitle} characters.`);
    else if (!group.archived) {
      if (seen.has(title.toLowerCase())) problems.push(`${where}: another group has this title.`);
      seen.add(title.toLowerCase());
    }
    group.rules.forEach((rule, ri) => {
      const at = `${group.title.trim() || where}, rule ${ri + 1}`;
      const text = rule.text.trim();
      if (!text) problems.push(`${at} is empty.`);
      if (LINE_BREAK.test(rule.text)) problems.push(`${at}: a rule is one line.`);
      if (text.length > MODEL_LIMITS.ruleText) problems.push(`${at} is longer than ${MODEL_LIMITS.ruleText} characters.`);
      if ((rule.detail ?? "").length > MODEL_LIMITS.ruleDetail) problems.push(`${at}: the detail is longer than ${MODEL_LIMITS.ruleDetail} characters.`);
      if (!RULE_KINDS.includes(rule.kind)) problems.push(`${at}: unknown kind.`);
      if (!APPLIES_TO.includes(rule.appliesTo)) problems.push(`${at}: unknown "applies to".`);
      if (rule.kind === "info" && rule.mistakeTagId) problems.push(`${at}: an Info rule is never graded, so it can't add a Mistakes tag.`);
      // As 0015: only rules that are active, in an active group; a rule keeps a tag archived since.
      if (rule.mistakeTagId && library && !rule.archived && !group.archived) {
        const tag = mistakes?.tags.find((t) => t.id === rule.mistakeTagId);
        if (!tag) problems.push(`${at}: its tag is not in your Mistakes category.`);
        else if (!inScope(tag, model.id) || !inScope(mistakes!, model.id)) problems.push(`${at}: the Mistakes tag "${tag.value}" doesn't apply to this model.`);
      }
    });
  });
  return problems;
}
