/**
 * The Evidence sheet on the fixture month (N05 lab): the URL's `evidence=` resolved through the same
 * pure builder the live pages will use, on the trades the live Reports twin reads. Nothing is read.
 */
import type { EvidenceView } from "@/components/evidence/evidence-sheet";
import { isEmptyFilter } from "@chartemis/core";
import { carriedQuery, dateRangeFromParams, filterFromParams, tagIndexOf, type ParamsInput } from "@/lib/analytics/filter-params";
import { parseEvidenceParam } from "@/lib/evidence/evidence";
import { evidenceView } from "@/lib/evidence/view";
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
  const filtered = !dashboard && !isEmptyFilter(filterFromParams(read, TAG_INDEX));
  const scope = [dashboard ? "November 2026" : range.label, filtered ? "the header's filters" : null, FTMO_ACCOUNT.name].filter(Boolean).join(" · ");
  return evidenceView({
    ref,
    trades,
    grades: LAB_EVIDENCE_GRADES,
    models: LAB_MODELS_REPORT,
    mistakesCategory: MISTAKES,
    tagIndex: TAG_INDEX,
    scope,
    tradePage,
    tradesBase: TRADES_TABLE,
    carried: carriedQuery(read),
    screenshots: LAB_SCREENSHOTS,
  });
}
