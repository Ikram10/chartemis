/** What the review pack says about a week's or a recap's trades. Server-safe: the action builds it and the browser turns it into text. */
import { verdictLabel } from "@/lib/grading/labels";
import type { LiveGrade } from "@/lib/trades/trade-page";

/** A note longer than this is cut in a week's or a recap's pack (a trade's own pack keeps it whole). */
export const NOTE_MAX = 1500;

/** What a pack says about a stored grade. */
export interface PackGrade {
  /** "Rule break (hard rule missed) · 3/5 sections". */
  readonly verdict: string;
  readonly model: string | null;
  readonly missed: readonly { readonly text: string; readonly section: string; readonly hard: boolean; readonly reason: string | null }[];
  readonly tags: readonly { readonly category: string; readonly value: string }[];
  readonly emotion: string | null;
  readonly stars: number | null;
  /** A discretionary trade above the risk cap: its verdict stays Discretionary (Q120), so the pack says it. */
  readonly overCap: boolean;
}

/** One trade of a week or a recap. */
export interface PackTrade {
  /** "9 Nov · EUR/USD short · SLQ". */
  readonly title: string;
  readonly r: number | null;
  /** Its account's breakeven band in R; ±0.1R when not given. */
  readonly breakevenR?: number;
  readonly discretionary: boolean;
  /** Null when it isn't graded yet. */
  readonly grade: PackGrade | null;
  /** "8–9am · London". */
  readonly context: string | null;
  readonly note: string | null;
}

export interface PeriodPack {
  readonly trades: readonly PackTrade[];
  /** False when your notes couldn't be read. */
  readonly notesRead: boolean;
  /** Privacy mode: your typed words were held back on the server. */
  readonly hidden?: boolean;
}

export function packGrade(g: Pick<LiveGrade, "view" | "verdict" | "tags" | "emotion" | "executionStars">): PackGrade {
  const v = g.view;
  const causes = [v?.automaticFail && "hard rule missed", v?.overRiskCap && "risk above the cap"].filter(Boolean).join(", ");
  const why = causes ? ` (${causes})` : "";
  const label = g.verdict === "rule-break" ? `Rule break${why}` : verdictLabel(v?.stored.open ? "open" : g.verdict, v?.stored);
  const score = v && v.stored.total > 0 ? ` · ${v.stored.passed}/${v.stored.total} ${v.stored.basis}` : "";
  return {
    verdict: `${label}${score}`,
    model: v?.modelName ?? null,
    missed: (v?.missed ?? []).map((r) => ({ text: r.text, section: r.section, hard: r.kind === "hard", reason: r.reason })),
    tags: g.tags.map((t) => ({ category: t.category, value: t.value })),
    emotion: g.emotion,
    stars: g.executionStars,
    overCap: g.verdict === "discretionary" && Boolean(v?.overRiskCap),
  };
}
