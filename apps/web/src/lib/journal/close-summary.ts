/**
 * What the day meant, for Today → Close (audit P1-3; Ikram, 9 Dec 2026). Pure, so the lab and the
 * app share it and it is tested without a database. Every figure comes from today's trades and their
 * stored grades (non-negotiable 3: a grade keeps its snapshot); nothing is judged that the rules
 * don't judge.
 *
 * - Within the rules: graded, rule-following trades whose saved verdict is within the rules.
 *   Discretionary trades are counted apart (Q101, Q140), never as rule breaks.
 * - Discipline: pooled over today's graded sections (Q139), rule-following trades only.
 * - Rule breaks: how many, and their net R as graded (a trade with no R is counted, not added as 0R).
 * - Rules missed: each rule missed today, by its text as graded, worst first (most missed, then the
 *   most R on the trades that missed it).
 * - Plan against outcome: the plan's "Bias" line, beside today's trades by side. No verdict on it.
 */
import { disciplineOf } from "@/lib/grading/figures";
import type { StoredReview } from "@/lib/grading/stored";

export interface CloseTrade {
  readonly id: string;
  readonly direction: "long" | "short";
  readonly r: number | null;
}

export interface CloseSummary {
  readonly graded: number;
  /** Graded, rule-following trades (the ones a verdict judges). */
  readonly ruled: number;
  readonly within: number;
  readonly discretionary: number;
  readonly aPlus: number;
  /** Pooled section pass rate, %; null with no graded section decided. */
  readonly discipline: number | null;
  readonly ruleBreaks: { readonly count: number; readonly netR: number | null; readonly withR: number };
  readonly missed: readonly { readonly text: string; readonly times: number; readonly r: number | null }[];
  readonly bias: string | null;
  readonly sides: readonly { readonly side: "long" | "short"; readonly trades: number; readonly netR: number | null }[];
}

/** The plan's bias line: the first line that starts with "Bias" (any case), its blanks left as typed. */
export function biasLine(plan: string | null): string | null {
  if (!plan) return null;
  for (const raw of plan.split(/\r?\n/)) {
    const line = raw.trim();
    const m = /^bias\b\s*[:\-–—]?\s*(.*)$/i.exec(line);
    if (!m) continue;
    const text = m[1]!.trim();
    // A template blank left empty ("[long / short / no trade]") is no bias yet.
    if (!text || /^\[[^\]]*\]$/.test(text)) return null;
    return text;
  }
  return null;
}

const sumR = (rs: readonly (number | null)[]) => {
  const known = rs.filter((r): r is number => r !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};

export function closeSummary(trades: readonly CloseTrade[], reviews: ReadonlyMap<string, StoredReview>, plan: string | null): CloseSummary {
  const graded = trades.flatMap((t) => {
    const g = reviews.get(t.id);
    return g ? [{ trade: t, g }] : [];
  });
  const ruled = graded.filter((x) => x.g.verdict !== "discretionary");
  const breaks = ruled.filter((x) => x.g.verdict === "rule-break");
  // R as graded (Q121), never a later figure; the trade's R when the snapshot has none (a no-model grade).
  const rOf = (x: (typeof graded)[number]) => (x.g.snapshot ? x.g.snapshot.r : x.trade.r);
  const missed = new Map<string, { text: string; times: number; rs: (number | null)[] }>();
  for (const x of ruled) {
    for (const group of x.g.snapshot?.groups ?? [])
      for (const rule of group.rules) {
        if (rule.result !== "missed") continue;
        const cur = missed.get(rule.id) ?? { text: rule.text, times: 0, rs: [] };
        missed.set(rule.id, { text: cur.text, times: cur.times + 1, rs: [...cur.rs, rOf(x)] });
      }
  }
  const sides = (["long", "short"] as const)
    .map((side) => {
      const own = trades.filter((t) => t.direction === side);
      return { side, trades: own.length, netR: sumR(own.map((t) => t.r)) };
    })
    .filter((s) => s.trades > 0);
  return {
    graded: graded.length,
    ruled: ruled.length,
    within: ruled.filter((x) => x.g.verdict === "ok").length,
    discretionary: graded.length - ruled.length,
    aPlus: ruled.filter((x) => x.g.aPlus).length,
    discipline: disciplineOf(ruled.flatMap((x) => (x.g.snapshot ? [{ snapshot: x.g.snapshot }] : []))).score,
    ruleBreaks: { count: breaks.length, netR: sumR(breaks.map(rOf)), withR: breaks.filter((x) => rOf(x) !== null).length },
    missed: [...missed.values()]
      .map((m) => ({ text: m.text, times: m.times, r: sumR(m.rs) }))
      .sort((a, b) => b.times - a.times || (a.r ?? 0) - (b.r ?? 0) || a.text.localeCompare(b.text)),
    bias: biasLine(plan),
    sides,
  };
}
