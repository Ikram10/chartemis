import type { ModelId, StarNumber, Tag } from "@chartemis/core";
import type { ModelSlug } from "@/lib/models/slugs";
// Types only: the shapes of the figures. The lab fills them from the fixtures; the real pages pass null.
import type { ModelStats } from "@/lab/models-data";
import type { PeriodStats, TradeRow } from "@/lab/trades-data";

/** One rubric star as a rule. `follow` is null until there are reviewed trades. */
export interface StarView {
  readonly star: StarNumber;
  readonly numeral: string;
  readonly name: string;
  readonly criterion: string;
  readonly follow: { readonly reviewed: number; readonly followed: number; readonly followRatePct: number | null; readonly ofFollowed: PeriodStats } | null;
}

/** One automatic fail of the model. `follow` is null until there are reviewed trades. */
export interface FailView {
  readonly key: string;
  readonly label: string;
  readonly follow: { readonly reviewed: number; readonly flagged: number; readonly ofFlagged: PeriodStats } | null;
}

export interface VersionsView {
  /** The columns between Published and Reviews (the lab: Rubric, Taxonomy, Rules; the app: Rubric, Change note). */
  readonly headers: readonly string[];
  readonly rows: readonly {
    readonly id: string;
    readonly number: number;
    readonly current: boolean;
    /** ISO date (YYYY-MM-DD). */
    readonly published: string;
    readonly cells: readonly string[];
    readonly reviews: number;
    /** The version's own page (its diff), where there is one. */
    readonly href?: string;
  }[];
}

/** Everything a model's detail page shows. Built from the fixtures in the lab, from the database in the app. */
export interface ModelDetailView {
  readonly slug: ModelSlug;
  readonly model: ModelId;
  readonly name: string;
  /** e.g. "Version 1 · rubric v3.4". */
  readonly versionLabel: string;
  /** null = no trades yet: every figure shows "—". */
  readonly stats: ModelStats | null;
  readonly facts: {
    readonly minR: { readonly value: number; readonly src: string };
    readonly maxRiskPct: { readonly value: number; readonly src: string };
    readonly setups: readonly Tag[];
  };
  readonly stars: readonly StarView[];
  readonly fails: readonly FailView[];
  readonly taxonomy: readonly { readonly id: string; readonly label: string; readonly tags: readonly Tag[] }[];
  /** The saved taxonomy's version and date, e.g. "Taxonomy version 1 · published 24 Nov 2026". The lab shows none. */
  readonly taxonomyLabel?: string;
  readonly versions: VersionsView;
  /** null = no trades yet. */
  readonly trades: readonly TradeRow[] | null;
  /** The model's open draft (UK date it was started); absent when there is none or in the lab. */
  readonly draft?: { readonly started: string } | null;
  /** `/lab/strategies` in the lab, `/models` in the app. */
  readonly basePath: string;
  /** The signed-in app: actions that need trades show disabled with "Soon". */
  readonly app: boolean;
}
