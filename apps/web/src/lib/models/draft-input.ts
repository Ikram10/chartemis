/**
 * A model draft as it arrives from the browser, rebuilt into core `StrategyContent` (Phase 3C-i).
 * Every server action parses its input here first: nothing the browser sends is passed on as is.
 * Shape only; the rules (`strategyProblems`, and 0013's `save_draft` / `publish_draft`) come after.
 */

import { AUTOMATIC_FAILS, OUTCOME_SCOPES, RUBRIC_STARS, type AutomaticFailId, type ModelId, type OutcomeScope, type StarNumber, type StrategyContent } from "@chartemis/core";

/** The column limits of migration 0012, so an over-long value is refused before the database. */
export const LIMITS = { criterion: 2000, failLabel: 200, groupTitle: 120, ruleTitle: 200, groups: 50, rulesPerGroup: 50, note: 1000 } as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const FAIL_KEYS = AUTOMATIC_FAILS.map((f) => f.id);

/** The draft, or null when anything is missing, extra-long or of the wrong kind. */
export function parseStrategyContent(input: unknown, model: ModelId): StrategyContent | null {
  if (!isRecord(input) || (input.model !== undefined && input.model !== model)) return null;

  const rawCriteria = input.criteria;
  if (!isRecord(rawCriteria)) return null;
  const criteria = {} as Record<StarNumber, string>;
  for (const { star } of RUBRIC_STARS) {
    const c = text(rawCriteria[String(star)], LIMITS.criterion);
    if (c === null) return null;
    criteria[star] = c.trim();
  }

  if (!Array.isArray(input.automaticFails) || input.automaticFails.length > FAIL_KEYS.length) return null;
  const automaticFails: { key: AutomaticFailId; label: string; mistakeTag: string }[] = [];
  for (const f of input.automaticFails) {
    if (!isRecord(f) || typeof f.key !== "string" || !(FAIL_KEYS as readonly string[]).includes(f.key)) return null;
    const label = text(f.label, LIMITS.failLabel);
    const mistakeTag = text(f.mistakeTag, 80);
    if (label === null || mistakeTag === null) return null;
    automaticFails.push({ key: f.key as AutomaticFailId, label: label.trim(), mistakeTag: mistakeTag.trim() });
  }

  if (!Array.isArray(input.checklist) || input.checklist.length > LIMITS.groups) return null;
  const checklist: { title: string; rules: { title: string; scope: OutcomeScope }[] }[] = [];
  for (const g of input.checklist) {
    if (!isRecord(g) || !Array.isArray(g.rules) || g.rules.length > LIMITS.rulesPerGroup) return null;
    const title = text(g.title, LIMITS.groupTitle);
    if (title === null) return null;
    const rules: { title: string; scope: OutcomeScope }[] = [];
    for (const r of g.rules) {
      if (!isRecord(r) || typeof r.scope !== "string" || !(OUTCOME_SCOPES as readonly string[]).includes(r.scope)) return null;
      const ruleTitle = text(r.title, LIMITS.ruleTitle);
      if (ruleTitle === null) return null;
      rules.push({ title: ruleTitle.trim(), scope: r.scope as OutcomeScope });
    }
    checklist.push({ title: title.trim(), rules });
  }

  return { model, criteria, automaticFails, checklist };
}

/** A change note: trimmed, required, within the column limit. */
export function parseNote(input: unknown): string | null {
  const note = text(input, LIMITS.note + 200)?.trim();
  return note && note.length <= LIMITS.note ? note : null;
}
