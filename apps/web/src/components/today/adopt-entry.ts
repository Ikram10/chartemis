/** The day's fields that Today edits. */
export interface DayFields {
  readonly plan: string;
  readonly mood: number | null;
  readonly sleep: number | null;
  readonly confidence: number | null;
  readonly note: string;
  readonly tomorrow: string;
}

/**
 * A newer saved entry reached Today (Reload after "Changed elsewhere", or a refresh after another
 * device saved). Each field you haven't changed here takes the newer saved value; a field you changed
 * keeps your text (premium plan N3, 17 Dec 2026). The caller also takes the newer rev.
 */
export function adoptEntry(local: DayFields, lastSaved: DayFields, incoming: DayFields): DayFields {
  const pick = <K extends keyof DayFields>(k: K): DayFields[K] => (local[k] === lastSaved[k] ? incoming[k] : local[k]);
  return {
    plan: pick("plan"),
    mood: pick("mood"),
    sleep: pick("sleep"),
    confidence: pick("confidence"),
    note: pick("note"),
    tomorrow: pick("tomorrow"),
  };
}

/** Close's own fields (the plan is Prepare's). */
export type CloseFields = Omit<DayFields, "plan">;
const CLOSE_KEYS = ["mood", "sleep", "confidence", "note", "tomorrow"] as const;

/**
 * A browser draft keeps the saved values it was typed against (`base`), so a later restore can tell
 * a field changed here from one that was only copied along. Without the base, a Close draft left
 * while you were on Prepare would bring back every stale field over a newer remote save (N3).
 */
export interface StoredDraft<T> {
  readonly v: 2;
  readonly base: T;
  readonly fields: T;
}

export function encodeDraft<T>(fields: T, base: T): string {
  return JSON.stringify({ v: 2, base, fields } satisfies StoredDraft<T>);
}

const isScore = (x: unknown): x is number | null => x === null || (typeof x === "number" && Number.isFinite(x));

function readClose(x: unknown): CloseFields | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!isScore(o.mood) || !isScore(o.sleep) || !isScore(o.confidence) || typeof o.note !== "string" || typeof o.tomorrow !== "string") return null;
  return { mood: o.mood, sleep: o.sleep, confidence: o.confidence, note: o.note, tomorrow: o.tomorrow };
}

/**
 * The Close fields to show after restoring a stored draft over the current saved entry: each field
 * you changed in the draft keeps your value; every other field takes the current saved value. An
 * unreadable draft, or one from before bases were stored (v1), keeps only the fields that differ
 * from the current saved values, which is what v1 restored anyway for those. Null: nothing to restore.
 */
export function restoreCloseDraft(raw: string | null, saved: CloseFields): CloseFields | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const p = parsed as Partial<StoredDraft<unknown>> | null;
  const fields = p && p.v === 2 ? readClose(p.fields) : readClose(parsed);
  if (!fields) return null;
  const base = (p && p.v === 2 ? readClose(p.base) : null) ?? saved;
  const out = { ...saved } as Record<(typeof CLOSE_KEYS)[number], unknown>;
  for (const k of CLOSE_KEYS) if (fields[k] !== base[k]) out[k] = fields[k];
  return out as unknown as CloseFields;
}

/** The plan to show after restoring a stored Prepare draft (same rule as Close). Null: keep the saved plan. */
export function restorePlanDraft(raw: string | null, saved: string): string | null {
  if (raw === null) return null;
  try {
    const p = JSON.parse(raw) as Partial<StoredDraft<unknown>>;
    if (p && p.v === 2 && typeof p.fields === "string" && typeof p.base === "string") return p.fields !== p.base && p.fields !== saved ? p.fields : null;
  } catch {}
  // A v1 draft is the plan text itself.
  return raw !== saved ? raw : null;
}
