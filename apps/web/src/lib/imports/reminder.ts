/**
 * "Last import 3 days ago" (V1.1 P1-12, v1-trader-review F9): shown on the Today banner once your
 * newest import is two or more days old. Nothing when you have never imported (you may log by hand).
 */
export function importReminder(lastIso: string | null, now: Date): string | null {
  if (!lastIso) return null;
  const days = Math.floor((now.getTime() - new Date(lastIso).getTime()) / 86_400_000);
  return days >= 2 ? `Last import ${days} days ago` : null;
}
