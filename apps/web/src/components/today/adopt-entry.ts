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
