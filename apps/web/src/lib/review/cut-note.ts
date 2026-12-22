import { addDays } from "./week";

/**
 * What a week's review leaves out when your history is longer than one read holds. `oldest` is the first
 * day read, itself cut part-way; null when every trade was read.
 */
export function cutNote(week: string, oldest: string | null, limit: number): string | null {
  if (!oldest || addDays(week, -21) > oldest) return null;
  const read = `Only your newest ${limit.toLocaleString("en-GB")} closed trades are read`;
  return week > oldest ? `${read}, so the comparisons with earlier weeks leave some out.` : `${read}, so this week's figures are incomplete.`;
}
