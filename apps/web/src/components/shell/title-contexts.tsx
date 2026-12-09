import "server-only";
import { unstable_rethrow } from "next/navigation";
import { scopedTrades } from "@/lib/analytics/scope";
import type { ParamsInput } from "@/lib/analytics/filter-params";
import { countToGradeOnce } from "@/lib/grading/count";
import { loadJournal } from "@/lib/journal/data";

/**
 * The live pages' title context lines (Ikram, 9 Dec 2026: "Icon tile + live context line"). Each says
 * what the page covers without repeating its hero figure, and reads through the same cached loaders as
 * the page, so it adds no fetch of its own beyond the to-grade count. A line that can't be read is left
 * blank: it is never worth taking the page down. Wrap each in `StreamedContext`.
 */

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** "Wednesday 9 December" for a `YYYY-MM-DD` day key (already in the user's zone). */
export function longDay(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

async function guarded(read: () => Promise<string | null>): Promise<string | null> {
  try {
    return await read();
  } catch (e) {
    unstable_rethrow(e);
    console.error("Title context line could not be read:", e instanceof Error ? e.message : "unknown error");
    return null;
  }
}

const toGradeText = (n: number | null) => (n === null ? null : n ? `${n.toLocaleString("en-GB")} to grade` : "nothing to grade");

/** Dashboard: today, the period in view and its trades, and the grading count (the queue's own). */
export async function DashboardContext({ searchParams }: { searchParams: Promise<ParamsInput> }) {
  const line = await guarded(async () => {
    const s = await scopedTrades("/", searchParams);
    if (!s.dataset.accounts.length) return longDay(s.today);
    const waiting = await countToGradeOnce(s.dataset.accounts.map((a) => a.id));
    return [longDay(s.today), `${plural(s.trades.length, "trade")} in view`, toGradeText(waiting)].filter(Boolean).join(" · ");
  });
  return line;
}

/** Trades: the period in view, its trading days and the grading count. */
export async function TradesContext({ pathname, searchParams }: { pathname: string; searchParams: Promise<ParamsInput> }) {
  return guarded(async () => {
    const s = await scopedTrades(pathname, searchParams);
    const days = new Set(s.trades.map((t) => t.day)).size;
    const waiting = s.dataset.accounts.length ? await countToGradeOnce(s.dataset.accounts.map((a) => a.id)) : null;
    return [`${plural(days, "trading day")} in view`, toGradeText(waiting)].filter(Boolean).join(" · ");
  });
}

/** Reports: the period in view and how many of its trades are graded (the figures behind rules and Discipline). */
export async function ReportsContext({ pathname, searchParams }: { pathname: string; searchParams: Promise<ParamsInput> }) {
  return guarded(async () => {
    const s = await scopedTrades(pathname, searchParams);
    const graded = s.trades.filter((t) => t.graded).length;
    return `${plural(s.trades.length, "trade")} in view, ${graded.toLocaleString("en-GB")} graded`;
  });
}

/** Today: the day itself, its trades so far and what waits to be graded. */
export async function TodayContext({ pathname }: { pathname: string }) {
  return guarded(async () => {
    const d = await loadJournal(pathname);
    if (!d.settings) return null;
    const traded = d.summary.trades ? plural(d.summary.trades, "trade") + " so far" : "no trades yet";
    return [longDay(d.today), traded, d.summary.ungraded ? toGradeText(d.summary.ungraded) : null].filter(Boolean).join(" · ");
  });
}

/** Progress: what the scores cover, not the streak (the page's hero). */
export async function ProgressContext({ pathname }: { pathname: string }) {
  return guarded(async () => {
    const data = await loadJournal(pathname);
    if (!data.settings || !data.progress) return null;
    const v = data.progress;
    return `${v.periodLabel} · ${plural(v.summary.scoredDays, "day")} scored · ${plural(v.summaries.length, "rule")} in force`;
  });
}
