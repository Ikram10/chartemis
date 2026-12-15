/**
 * The Evidence sheet's view (N05) from a figure's trades: shared by the lab (fixture month) and the
 * live Reports and Dashboard, so both resolve `evidence=` the same way. Pure.
 */
import type { AnalyticsTrade } from "@chartemis/core";
import type { EvidenceView } from "@/components/evidence/evidence-sheet";
import type { ModelReportLine } from "@/lib/reports/models";
import { tagLabel } from "@/lib/tags/label";
import { evidenceParam, mistakeEvidence, ruleEvidence, type EvidenceGrade, type EvidenceRef } from "./evidence";

export interface EvidenceViewInput {
  readonly ref: EvidenceRef;
  /** The trades the figure reads (the page's filters and dates), in close order. */
  readonly trades: readonly AnalyticsTrade[];
  readonly grades: ReadonlyMap<string, EvidenceGrade>;
  /** The Models report the rule figure comes from: the rule's text, its model and whether it is retired. */
  readonly models: readonly ModelReportLine[];
  /** The Mistakes category's id (the tags' `category`), or null when there is none. */
  readonly mistakesCategory: string | null;
  /** Tag id → category and value (the `tag=` index). */
  readonly tagIndex: ReadonlyMap<string, { readonly category: string; readonly value: string }>;
  /** What the figure read: "1–30 Nov 2026 · the header's filters · FTMO 100k". */
  readonly scope: string;
  /** A trade's Strategy tab. */
  readonly tradePage: (id: string) => string;
  /** The Trades table's path. */
  readonly tradesBase: string;
  /** The page's own filters and dates as a query string (`carriedQuery`), carried to the table. */
  readonly carried: string;
  readonly screenshots?: Readonly<Record<string, number>>;
}

/**
 * The sheet for `ref`, or null for an id the figures don't show (an unknown rule, a tag outside the
 * Mistakes category). "Open in Trades" keeps the page's filters and dates and adds `evidence=`, which
 * the table intersects with them, so it never lists a trade the sheet doesn't.
 */
export function evidenceView(input: EvidenceViewInput): EvidenceView | null {
  const { ref } = input;
  const table = new URLSearchParams(input.carried);
  table.set("evidence", evidenceParam(ref));
  const shared = {
    param: evidenceParam(ref),
    tradesHref: `${input.tradesBase}?${table}`,
    scope: input.scope,
    ...(input.screenshots ? { screenshots: input.screenshots } : {}),
  };
  const hrefs = (rows: readonly { id: string }[]) => Object.fromEntries(rows.map((r) => [r.id, input.tradePage(r.id)]));

  if (ref.kind === "rule") {
    const model = input.models.find((m) => m.rules.some((r) => r.id === ref.id));
    const rule = model?.rules.find((r) => r.id === ref.id);
    if (!model || !rule) return null;
    const evidence = ruleEvidence(input.trades, input.grades, ref.id, input.mistakesCategory ?? "");
    return {
      ...shared,
      name: rule.text,
      context: `${model.name}${rule.retired ? " · no longer in the model" : ""} · rule cost`,
      scopeNote: "Discretionary trades left out",
      evidence,
      tradeHref: hrefs(evidence.rows),
    };
  }

  const tag = input.tagIndex.get(ref.id);
  if (!tag || input.mistakesCategory === null || tag.category !== input.mistakesCategory) return null;
  const evidence = mistakeEvidence(input.trades, input.grades, input.mistakesCategory, tag.value);
  return { ...shared, name: tagLabel(tag.value), context: "Mistakes · difference vs clean", evidence, tradeHref: hrefs(evidence.rows) };
}
