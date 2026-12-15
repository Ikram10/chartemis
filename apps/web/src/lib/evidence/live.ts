import "server-only";
import type { EvidenceView } from "@/components/evidence/evidence-sheet";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import type { TagLibrary } from "@chartemis/core";
import type { ModelReportLine } from "@/lib/reports/models";
import { mistakeEvidence, parseEvidenceParam, ruleEvidence, type EvidenceRef } from "./evidence";
import { screenshotCounts } from "./screenshot-counts";
import { evidenceView } from "./view";

/** The live Trades table and a trade's Strategy tab (grade and rule results, `tradeTab` since #198). */
export const LIVE_TRADES_TABLE = "/trades";
export const liveTradePage = (id: string) => `/trades/${id}?tab=strategy`;

/** Your Mistakes category's id, or null when the library has none. */
export const mistakesCategoryOf = (library: TagLibrary): string | null => library.find((c) => c.kind === "mistakes")?.id ?? null;

/** Every tag by id, archived ones too (a past trade keeps its tags); the filter's index when not read. */
const tagsOf = (dataset: Pick<Dataset, "tagIndex" | "historicalTags">) => dataset.historicalTags ?? dataset.tagIndex;

/**
 * The Mistakes tags' ids by value, for the cost buttons (`EvidenceLinks`): archived tags included, so
 * a historical Mistake's cost opens its evidence too. An active tag wins over an archived one of the
 * same value.
 */
export function mistakeIdsOf(dataset: Pick<Dataset, "sources" | "tagIndex" | "historicalTags">, mistakesCategory: string | null): Readonly<Record<string, string>> {
  if (mistakesCategory === null) return {};
  const out: Record<string, string> = {};
  for (const [id, t] of tagsOf(dataset)) if (t.category === mistakesCategory && !(t.value in out)) out[t.value] = id;
  for (const [id, t] of dataset.tagIndex) if (t.category === mistakesCategory) out[t.value] = id;
  return out;
}

/** What the figure read, for the sheet's footer: "1–30 Nov 2026 · the header's filters · FTMO 100k". */
export function liveEvidenceScope(dataset: Pick<Dataset, "accounts">, period: string, filtered: boolean): string {
  const accounts = dataset.accounts.length === 1 ? dataset.accounts[0]!.name : `${dataset.accounts.length} live accounts`;
  return [period, filtered ? "the header's filters" : null, accounts].filter(Boolean).join(" · ");
}

export const evidenceRefOf = (params: Readonly<Record<string, string | readonly string[] | undefined>> | URLSearchParams): EvidenceRef | null =>
  parseEvidenceParam(params instanceof URLSearchParams ? params.get("evidence") : params.evidence);

/**
 * The live Evidence sheet for the URL's `evidence=` (N05), on the trades the figure itself read, with
 * screenshot counts read for its rows only. Null when nothing is asked or the id isn't a figure there.
 */
export async function liveEvidenceView(input: {
  readonly ref: EvidenceRef | null;
  readonly dataset: Pick<Dataset, "grades" | "tagIndex" | "historicalTags" | "accounts">;
  readonly trades: readonly LiveTrade[];
  readonly models: readonly ModelReportLine[];
  readonly mistakesCategory: string | null;
  readonly scope: string;
  readonly carried: string;
}): Promise<EvidenceView | null> {
  if (!input.ref) return null;
  const view = evidenceView({
    ref: input.ref,
    trades: input.trades,
    grades: input.dataset.grades,
    models: input.models,
    mistakesCategory: input.mistakesCategory,
    tagIndex: tagsOf(input.dataset),
    scope: input.scope,
    tradePage: liveTradePage,
    tradesBase: LIVE_TRADES_TABLE,
    carried: input.carried,
  });
  if (!view) return null;
  const screenshots = await screenshotCounts(view.evidence.rows.map((r) => r.id));
  return screenshots ? { ...view, screenshots } : view;
}

/**
 * The trade ids behind `ref` among `trades` (the Trades table's "Open in Trades"): the same builder
 * as the sheet, so the table lists exactly its rows within the page's filters. An id that isn't a
 * rule or a Mistakes tag lists none.
 */
export function evidenceTradeIds(ref: EvidenceRef, trades: readonly LiveTrade[], dataset: Pick<Dataset, "grades" | "tagIndex" | "historicalTags">, mistakesCategory: string | null): Set<string> {
  if (ref.kind === "rule") return new Set(ruleEvidence(trades, dataset.grades, ref.id, mistakesCategory ?? "").rows.map((r) => r.id));
  const tag = tagsOf(dataset).get(ref.id);
  if (!tag || mistakesCategory === null || tag.category !== mistakesCategory) return new Set();
  return new Set(mistakeEvidence(trades, dataset.grades, mistakesCategory, tag.value).rows.map((r) => r.id));
}
