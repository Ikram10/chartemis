/**
 * The debrief helper: rough lines about one trade in, suggestions out (docs/phases/v2-ai.md, step 2).
 * Pure text in, checked suggestions out. Nothing here grades: it can only suggest a rule that was missed,
 * tags from the user's own library, an emotion and a tidied note, and the user picks each one.
 */
import { activeGroups, REVIEW_EMOTIONS, type LibraryCategory, type TradingModel } from "../models";
import type { Emotion } from "../config/rules";

/** The most characters a debrief can have. */
export const DEBRIEF_MAX_CHARS = 2000;

export interface DebriefInput {
  readonly model: TradingModel;
  /** The tag categories this trade can carry (`tagsForTrade`). */
  readonly categories: readonly LibraryCategory[];
  /** The rules the panel can mark now. Leave rules that depend on the result out while results are hidden, so none hints at it. */
  readonly ruleIds?: ReadonlySet<string>;
}

export interface DebriefRequest {
  readonly prompt: string;
  /** JSON schema for the answer (Ollama's `format`). */
  readonly schema: Readonly<Record<string, unknown>>;
  /** Context window, in tokens, with room for the prompt, the lines and the answer. */
  readonly context: number;
  /** The ids the model sees, back to the user's own. */
  readonly rules: ReadonlyMap<string, string>;
  readonly tags: ReadonlyMap<string, string>;
}

export interface DebriefSuggestions {
  readonly note: string;
  /** Rules the lines say were missed, each with the words that say so. */
  readonly missed: readonly { readonly ruleId: string; readonly words: string }[];
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** Numbers in the note that aren't in the lines. */
  readonly unsaid: readonly string[];
}

const EMOTIONS: readonly string[] = REVIEW_EMOTIONS;

export function debriefRequest({ model, categories, ruleIds }: DebriefInput): DebriefRequest {
  const rules = new Map<string, string>();
  const ruleLines: string[] = [];
  for (const group of activeGroups(model))
    for (const rule of group.rules) {
      if (rule.kind === "info" || (ruleIds && !ruleIds.has(rule.id))) continue;
      const key = `R${rules.size + 1}`;
      rules.set(key, rule.id);
      ruleLines.push(`${key} (${group.title}${rule.kind === "hard" ? ", hard rule" : ""}): ${rule.text}`);
    }
  const tags = new Map<string, string>();
  const tagLines: string[] = [];
  for (const category of categories)
    for (const tag of category.tags) {
      const key = `${category.label}: ${tag.value}`;
      if (tags.has(key)) continue;
      tags.set(key, tag.id);
      tagLines.push(tag.description ? `${key} (${tag.description})` : key);
    }
  const prompt = [
    "You tidy a trader's rough debrief of one trade. Use only what the debrief says.",
    "Return JSON with:",
    "- note: the debrief as 2 to 5 clear sentences in the first person. Keep every fact and number. Add none. No advice, no praise.",
    "- missed_rules: only the rules below that the debrief clearly says were not followed. For each, give its id, and in words copy the exact words from the debrief that show it. If a rule was kept, or isn't mentioned, leave it out. An empty list is a good answer.",
    "- tags: only tags from the list below that the debrief supports.",
    "- emotion: the one emotion the debrief shows, or none.",
    "",
    `Model traded: ${model.name}`,
    "Rules:",
    ...ruleLines,
    "",
    "Tags:",
    ...tagLines,
    "",
    `Emotions: ${EMOTIONS.join(", ")}`,
  ].join("\n");
  const list = (keys: Iterable<string>) => {
    const values = [...keys];
    // An empty enum is not valid JSON schema; an array that must stay empty is.
    return values.length > 0 ? { items: { type: "string", enum: values } } : { items: { type: "string" }, maxItems: 0 };
  };
  const schema = {
    type: "object",
    properties: {
      note: { type: "string" },
      missed_rules: {
        type: "array",
        ...(rules.size > 0 ? {} : { maxItems: 0 }),
        items: { type: "object", properties: { rule: { type: "string", ...(rules.size > 0 ? { enum: [...rules.keys()] } : {}) }, words: { type: "string" } }, required: ["rule", "words"] },
      },
      tags: { type: "array", ...list(tags.keys()) },
      emotion: { type: "string", enum: [...EMOTIONS, "none"] },
    },
    required: ["note", "missed_rules", "tags", "emotion"],
  };
  // About three characters a token, plus the lines and the answer; in 8K steps, so the model rarely reloads.
  const needed = prompt.length / 3 + DEBRIEF_MAX_CHARS / 3 + 1500;
  return { prompt, schema, context: Math.max(1, Math.ceil(needed / 8192)) * 8192, rules, tags };
}

/** Lower case, straight quotes and single spaces, so a quote matches however it was typed. */
const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{N}.%']+/gu, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const numbers = (s: string): readonly string[] => (s.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((n) => n.replace(",", "."));

const record = (v: unknown): Readonly<Record<string, unknown>> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** The model's answer, checked against the user's lists and the lines typed. Null when it can't be used. */
export function readDebrief(raw: string, request: DebriefRequest, lines: string): DebriefSuggestions | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim().replace(/^```(?:json)?|```$/g, ""));
  } catch {
    return null;
  }
  const answer = record(parsed);
  if (!answer || typeof answer.note !== "string" || !Array.isArray(answer.missed_rules) || !Array.isArray(answer.tags)) return null;

  const said = ` ${plain(lines)} `;
  const missed = new Map<string, string>();
  for (const item of answer.missed_rules) {
    const row = record(item);
    const ruleId = typeof row?.rule === "string" ? request.rules.get(row.rule) : undefined;
    const words = typeof row?.words === "string" ? row.words.trim() : "";
    if (!ruleId || missed.has(ruleId) || !plain(words) || !said.includes(` ${plain(words)} `)) continue;
    missed.set(ruleId, words);
  }
  const tagIds = [...new Set(answer.tags.flatMap((t) => (typeof t === "string" ? (request.tags.get(t) ?? []) : [])))];
  const typed = new Set(numbers(lines));
  const note = answer.note.trim();
  return {
    note,
    missed: [...missed].map(([ruleId, words]) => ({ ruleId, words })),
    tagIds,
    emotion: typeof answer.emotion === "string" && EMOTIONS.includes(answer.emotion) ? (answer.emotion as Emotion) : null,
    unsaid: [...new Set(numbers(note).filter((n) => !typed.has(n)))],
  };
}
