/**
 * The Evidence sheet on the fixture month (N05 lab): the URL's `evidence=` resolved through the same
 * pure builder the live pages will use, on the trades the live Reports twin reads. Nothing is read.
 */
import type { EvidenceView } from "@/components/evidence/evidence-sheet";
import { isEmptyFilter } from "@chartemis/core";
import { carriedQuery, dateRangeFromParams, filterFromParams, tagIndexOf, type ParamsInput } from "@/lib/analytics/filter-params";
import { evidenceParam, mistakeEvidence, parseEvidenceParam, ruleEvidence } from "@/lib/evidence/evidence";
import { tagLabel } from "@/lib/tags/label";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "./filter-data";
import { LAB_EVIDENCE_GRADES, LAB_MODELS_REPORT, labEvidenceTrades } from "./reports-figures";
import { FTMO_ACCOUNT } from "./settings-data";

const MISTAKES = "mistakes";
const TAG_INDEX = tagIndexOf(LAB_FILTER_SOURCES);

/** The Mistakes tags' filter ids by value, for the cost buttons. */
export const LAB_MISTAKE_IDS: Readonly<Record<string, string>> = Object.fromEntries(
  (LAB_FILTER_SOURCES.tagCategories.find((c) => c.id === MISTAKES)?.tags ?? []).map((t) => [t.value, t.id]),
);

/** Sample screenshot counts (the live sheet reads them from attachments, ids only): a mix of none, one and two. */
const LAB_SCREENSHOTS: Readonly<Record<string, number>> = { "16-nov": 2, "3-nov": 1, "11-nov": 1, "2-nov": 0 };

const TRADES_TABLE = "/lab/app-shell/trades/table";
const tradePage = (id: string) => `/lab/app-shell/trade/${id}/strategy`;

/**
 * `params` are the page's URL params. On the Dashboard (`dashboard: true`) the rule figures are this
 * month's on every trade, so the evidence ignores the header's filters there, as the card does.
 */
export function labEvidenceView(params: ParamsInput, { dashboard = false }: { dashboard?: boolean } = {}): EvidenceView | null {
  const raw = params instanceof URLSearchParams ? params.get("evidence") : params.evidence;
  const ref = parseEvidenceParam(raw);
  if (!ref) return null;
  const read: ParamsInput = dashboard ? {} : params;
  const trades = labEvidenceTrades(read);
  const range = dateRangeFromParams(read, LAB_FILTER_TODAY);
  const filtered = !dashboard && !isEmptyFilter(filterFromParams(read, TAG_INDEX, { rulesMissed: true }));
  const scope = [dashboard ? "November 2026" : range.label, filtered ? "the header's filters" : null, FTMO_ACCOUNT.name].filter(Boolean).join(" · ");
  // "Open in Trades" keeps the page's own filters and dates and adds the evidence itself, which the
  // table intersects with them (never a `rule_missed` or `tag` choice, which would OR with the URL's own).
  const table = new URLSearchParams(carriedQuery(read, { rulesMissed: true }));
  table.set("evidence", evidenceParam(ref));

  if (ref.kind === "rule") {
    const model = LAB_MODELS_REPORT.find((m) => m.rules.some((r) => r.id === ref.id));
    const rule = model?.rules.find((r) => r.id === ref.id);
    if (!model || !rule) return null;
    const evidence = ruleEvidence(trades, LAB_EVIDENCE_GRADES, ref.id, MISTAKES);
    return {
      param: `rule:${ref.id}`,
      name: rule.text,
      context: `${model.name}${rule.retired ? " · no longer in the model" : ""} · rule cost`,
      scopeNote: "Discretionary trades left out",
      evidence,
      tradeHref: Object.fromEntries(evidence.rows.map((r) => [r.id, tradePage(r.id)])),
      tradesHref: `${TRADES_TABLE}?${table}`,
      scope,
      screenshots: LAB_SCREENSHOTS,
    };
  }

  const tag = TAG_INDEX.get(ref.id);
  if (!tag || tag.category !== MISTAKES) return null;
  const evidence = mistakeEvidence(trades, LAB_EVIDENCE_GRADES, MISTAKES, tag.value);
  return {
    param: `tag:${ref.id}`,
    name: tagLabel(tag.value),
    context: "Mistakes · difference vs clean",
    evidence,
    tradeHref: Object.fromEntries(evidence.rows.map((r) => [r.id, tradePage(r.id)])),
    tradesHref: `${TRADES_TABLE}?${table}`,
    scope,
    screenshots: LAB_SCREENSHOTS,
  };
}
