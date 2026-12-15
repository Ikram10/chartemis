import { isDayKey, weekdayOf } from "@chartemis/core";
import type { ParamsInput } from "@/lib/analytics/filter-params";

export const REVIEW_PRIVACY = "chartemis_review_privacy";

export function mistakeHref(tag: string, from: string, to: string) {
  const params = new URLSearchParams({ range: "custom", from, to, tag, graded: "yes", disc: "exclude", scope: "journal" });
  return `/trades?${params}`;
}

/** Only a weekly review link can override the header. Never interpret a URL as a backtest scope. */
export function journalTag(params: ParamsInput): string | null {
  const one = (key: string) => {
    const value = params instanceof URLSearchParams ? params.getAll(key) : params[key];
    return typeof value === "string" ? value : value?.length === 1 ? value[0] : undefined;
  };
  const from = one("from"), to = one("to");
  if (one("scope") !== "journal" || one("range") !== "custom" || one("graded") !== "yes" || one("disc") !== "exclude") return null;
  if (!from || !to || !isDayKey(from) || !isDayKey(to) || weekdayOf(from) !== 0) return null;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  return days === 4 || days === 25 ? one("tag") || null : null;
}

export function tradeTab(value: string | string[] | undefined) {
  return value === "notes" || value === "attachments" || value === "strategy" || value === "running" ? value : "stats";
}
