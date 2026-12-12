import { cohorts, currentCohort, sessionRiskWarning, type Cohort, type Cohorts } from "@chartemis/core";
import type { BacktestHero, BacktestHomeProps } from "@/components/backtest/backtest-lab";
import type { BacktestData, LiveSession } from "./data";
import type { SessionFormValues } from "./input";
import { bucketOf, figuresOf, sessionRowOf, type BacktestTrade, type BtCohortCard, type BtSessionRow } from "./figures";

/**
 * The Backtesting pages' views from the reads (Phase 6B, 6C). Pure, so the lab twin and the tests build
 * the same views as the app. Each session's row has its figures; the headline is a model's current
 * rule set (cohort, 6C), the other sets are cards; discretionary trades (Q186), trades not graded yet
 * and trades with no session (Q181) are counted apart from every set.
 */

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_ONLY = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T00:00:00Z`);

/** "2 Dec 2026". */
export const dayLabel = (d: string) => DAY.format(at(d));

/** "5–30 Jan 2026", "28 Jan–3 Feb 2026", "20 Dec 2025–9 Jan 2026", or one day. */
export function rangeLabel(from: string, to: string): string {
  if (from === to) return dayLabel(from);
  const [fy, fm] = from.split("-");
  const [ty, tm] = to.split("-");
  if (fy !== ty) return `${dayLabel(from)}–${dayLabel(to)}`;
  if (fm !== tm) return `${DAY_MONTH.format(at(from))}–${dayLabel(to)}`;
  return `${DAY_ONLY.format(at(from))}–${dayLabel(to)}`;
}

export const sessionHref = (id: string) => `/backtest/${id}`;

export function sessionRow(s: LiveSession, trades: readonly BacktestTrade[], base = "/backtest"): BtSessionRow {
  return sessionRowOf(
    {
      id: s.id,
      name: s.name,
      model: s.modelName,
      account: s.accountName,
      studiedOn: dayLabel(s.studiedOn),
      range: rangeLabel(s.rangeFrom, s.rangeTo),
      goal: s.targetTrades,
      href: `${base}/${s.id}`,
      archived: s.archived,
    },
    trades.filter((t) => t.session === s.id),
  );
}

/** A cohort's Stats page: `<base>/stats?model=<id>&cohort=<rule_hash>`. */
export const cohortStatsHref = (base: string, modelId: string, hash: string) => `${base}/stats?model=${encodeURIComponent(modelId)}&cohort=${hash}`;

/** A rule set's link builder: the cohort Stats page, a session's Stats tab, or Compare. */
export type CohortHref = (modelId: string, hash: string) => string;

/** What the rule-set views read besides the trades: model names, each model's present-rules hash, your zone. */
export type CohortContext = Pick<BacktestData, "models" | "presentHashes" | "timeZone">;

type BtCohort = Cohort<BacktestTrade>;

/**
 * A model's **active** rule set (Q193, Ikram, 4 Dec 2026): the set graded on its present rules, found
 * by `presentRuleHash`. `known` is false when the model's present rules couldn't be read (an archived
 * or deleted model, or a failed read): the newest set graded stands in, labelled so.
 */
function activeOf(all: Cohorts<BacktestTrade>, modelId: string, present: CohortContext["presentHashes"]): { cohort: BtCohort | null; known: boolean } {
  const hash = present.get(modelId);
  if (hash === undefined) return { cohort: currentCohort(all, modelId), known: false };
  return { cohort: all.cohorts.find((c) => c.modelId === modelId && c.hash === hash) ?? null, known: true };
}

/**
 * `nameFrom`: the trades a set is named from ("rules as of" its first grade). A session passes every
 * backtest trade, so a set reads the same there as on /backtest (ux-reviewer, 4 Dec).
 */
function cohortParts(trades: readonly BacktestTrade[], ctx: CohortContext, nameFrom?: readonly BacktestTrade[]) {
  const all = cohorts(trades.filter((t) => t.session !== null));
  const named = nameFrom ? cohorts(nameFrom.filter((t) => t.session !== null)) : all;
  const firstAt = (c: BtCohort) => named.cohorts.find((x) => x.key === c.key)?.firstGradedAt ?? c.firstGradedAt;
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: ctx.timeZone });
  const at = (iso: string) => day.format(new Date(iso));
  const nameOf = (modelId: string) => ctx.models.find((m) => m.id === modelId)?.name ?? all.cohorts.find((c) => c.modelId === modelId)?.trades[0]?.snapshot?.model.name ?? "Model";
  const modelIds = [...new Set(all.cohorts.map((c) => c.modelId))];
  const active = new Map(modelIds.map((id) => [id, activeOf(all, id, ctx.presentHashes)]));
  const isActive = (c: BtCohort) => active.get(c.modelId)?.cohort?.key === c.key;
  /** The model graded most recently: its active set is the headline (Q193). */
  const leadModel = all.cohorts.reduce<BtCohort | null>((b, c) => (!b || Date.parse(c.lastGradedAt) > Date.parse(b.lastGradedAt) ? c : b), null)?.modelId ?? null;
  const labelOf = (c: BtCohort) => (isActive(c) ? `${nameOf(c.modelId)} · ${active.get(c.modelId)!.known ? "present rules" : "latest rules graded"}` : `${nameOf(c.modelId)} · rules as of ${at(firstAt(c))}`);
  const n = (c: BtCohort) => `${c.trades.length} ${c.trades.length === 1 ? "trade" : "trades"}`;
  // Newest first within a model; models in the order they were first graded (rules-auditor, 3 Dec).
  const firstOf = new Map<string, number>();
  for (const c of all.cohorts) firstOf.set(c.modelId, Math.min(firstOf.get(c.modelId) ?? Infinity, Date.parse(c.firstGradedAt)));
  const ordered = [...all.cohorts].sort((a, b) => firstOf.get(a.modelId)! - firstOf.get(b.modelId)! || a.modelId.localeCompare(b.modelId) || Date.parse(b.firstGradedAt) - Date.parse(a.firstGradedAt));
  return { all, at, nameOf, active, isActive, leadModel, labelOf, n, ordered };
}

export interface CohortsView {
  readonly hero: BacktestHero | null;
  readonly earlier: readonly BtCohortCard[];
  readonly earlierTitle: string;
}

/**
 * The rule sets on /backtest (6C): the sessions' graded rule-following trades grouped by model and
 * `rule_hash` (Q177, Q184). The hero is the **active** set (the model's present rules, Q193) of the
 * model graded most recently; with nothing graded on its present rules yet, the hero says so and shows
 * no figures. Every other set is a card linked to its Stats. One model's figures never mix two rule
 * sets, nor two models (rules-auditor, 3 Dec).
 */
export function cohortsView(trades: readonly BacktestTrade[], ctx: CohortContext, base = "/backtest", compareBase: string | null = null): CohortsView {
  const { all, at, nameOf, active, isActive, leadModel, labelOf, n, ordered } = cohortParts(trades, ctx);
  const compare = (c: BtCohort) => (compareBase ? `${compareBase}?model=${encodeURIComponent(c.modelId)}&cohort=${c.hash}` : null);
  const lead = leadModel ? active.get(leadModel)! : null;
  const others = (modelId: string) => all.cohorts.filter((c) => c.modelId === modelId && !isActive(c)).length;
  const earlierNote = (modelId: string) => {
    const k = others(modelId);
    return k ? ` ${k} earlier ${nameOf(modelId)} ${k === 1 ? "rule set is below, with its own Stats." : "rule sets are below, each with its own Stats."}` : "";
  };
  let hero: BacktestHero | null = null;
  if (leadModel && lead?.cohort) {
    const c = lead.cohort;
    hero = {
      title: `${labelOf(c)} (graded since ${at(c.firstGradedAt)})`,
      figures: figuresOf(c.trades),
      note: `Net R after costs, on the trades graded on these rules. Discretionary trades and trades not graded yet are counted apart.${earlierNote(leadModel)}`,
      compareHref: compare(c),
      statsHref: cohortStatsHref(base, c.modelId, c.hash),
    };
  } else if (leadModel) {
    hero = {
      title: `${nameOf(leadModel)} · present rules`,
      figures: null,
      note: `No trades graded on your present ${nameOf(leadModel)} rules yet: you changed the model since your last grade. Grade a session's trade to start this set.${earlierNote(leadModel)}`,
      compareHref: null,
      statsHref: null,
    };
  }
  const shown = hero?.figures && lead?.cohort ? lead.cohort.key : null;
  const earlier = ordered
    .filter((c) => c.key !== shown)
    .map(
      (c): BtCohortCard => ({
        key: c.key,
        hash: c.hash,
        label: `Rules as of ${at(c.firstGradedAt)} · ${n(c)}`,
        model: nameOf(c.modelId),
        since: at(c.firstGradedAt),
        current: isActive(c),
        figures: figuresOf(c.trades),
        note: isActive(c)
          ? active.get(c.modelId)!.known
            ? `${nameOf(c.modelId)}'s present rules.`
            : `${nameOf(c.modelId)}'s latest rules graded (its present rules couldn't be read).`
          : `Graded ${at(c.firstGradedAt)} to ${at(c.lastGradedAt)}; ${nameOf(c.modelId)}'s rules have changed since.`,
        statsHref: cohortStatsHref(base, c.modelId, c.hash),
        compareHref: compare(c),
      }),
    );
  const names = new Set(all.cohorts.map((c) => nameOf(c.modelId)));
  return { hero, earlier, earlierTitle: names.size === 1 ? `Earlier ${[...names][0]} rule sets` : "Other rule sets" };
}

export interface CohortPick {
  /** The rule set shown; null for "All rule sets" (pooled), or with no rule-following graded trade. */
  readonly cohort: BtCohort | null;
  /** The page title: "SLQ · present rules" or "SLQ · rules as of 10 Nov 2026". */
  readonly title: string;
  /** "Graded 23 Nov–1 Dec 2026 · 12 trades". */
  readonly description: string;
  /** Every rule set, newest first per model, as links ("All rule sets" first when pooling is offered). */
  readonly options: readonly { readonly key: string; readonly label: string; readonly href: string; readonly active: boolean }[];
  /** The URL named a rule set that isn't here (a stale or mistyped link): the page says so above the set it shows. */
  readonly missing: boolean;
  /** How many rule sets the trades span. */
  readonly sets: number;
}

/**
 * The rule set a Stats page shows (6C). With `allHref` (a session's Stats tab, Q194) the default is
 * every set pooled, and "All rule sets" leads the options; without it (the rule-set Stats page) the
 * default is the hero's: the active set of the model graded most recently, else its newest set. A URL
 * naming a model and hash picks that set; a model alone picks its active set.
 */
export function pickCohort(trades: readonly BacktestTrade[], ctx: CohortContext, params: { model?: string; cohort?: string }, hrefOf: CohortHref, allHref?: string, nameFrom?: readonly BacktestTrade[]): CohortPick {
  const { all, at, active, leadModel, labelOf, n, ordered } = cohortParts(trades, ctx, nameFrom);
  const activeOrNewest = (modelId: string) => active.get(modelId)?.cohort ?? currentCohort(all, modelId);
  const exact = all.cohorts.find((c) => c.modelId === params.model && c.hash === params.cohort) ?? null;
  const asked = Boolean(params.model || params.cohort);
  const byModel = params.model && !params.cohort ? (all.cohorts.some((c) => c.modelId === params.model) ? activeOrNewest(params.model) : null) : null;
  const found = exact ?? byModel;
  const pooled = allHref !== undefined && (!asked || !found);
  const chosen = pooled ? null : (found ?? (leadModel ? activeOrNewest(leadModel) : null));
  const total = all.cohorts.reduce((a, c) => a + c.trades.length, 0);
  const tradesN = (k: number) => `${k} ${k === 1 ? "trade" : "trades"}`;
  const options = ordered.map((c) => ({ key: c.key, label: `${labelOf(c)} · ${n(c)}`, href: hrefOf(c.modelId, c.hash), active: c.key === chosen?.key }));
  return {
    cohort: chosen,
    missing: asked && !found && (pooled || chosen !== null),
    title: chosen ? labelOf(chosen) : pooled ? "All rule sets" : "Rule sets",
    description: chosen ? `Graded ${at(chosen.firstGradedAt)} to ${at(chosen.lastGradedAt)} · ${n(chosen)}, rule-following only` : pooled ? `${tradesN(total)} on ${all.cohorts.length} rule ${all.cohorts.length === 1 ? "set" : "sets"}, pooled` : "",
    options: allHref !== undefined ? [{ key: "all", label: `All rule sets · ${tradesN(total)}`, href: allHref, active: pooled }, ...options] : options,
    sets: all.cohorts.length,
  };
}

/** The Backtesting home: sessions, rule sets (each linked to its Stats), and the trades counted apart. */
export function homeView(data: BacktestData, base = "/backtest", compareBase: string | null = null): BacktestHomeProps {
  const inSessions = data.trades.filter((t) => t.session !== null);
  const firstToGrade = inSessions.find((t) => !t.snapshot);
  const rule = cohortsView(data.trades, data, base, compareBase);
  // Nothing graded on the present rules yet (Q193): the hero's one next step is the newest open session,
  // else New session (which makes a backtest account if you have none, Q195).
  const open = data.sessions.find((s) => !s.archived);
  const hero = rule.hero && !rule.hero.figures ? { ...rule.hero, next: open ? { href: `${base}/${open.id}`, label: `Open ${open.name}` } : { href: `${base}/new`, label: "New session" } } : rule.hero;
  return {
    sessions: data.sessions.map((s) => sessionRow(s, data.trades, base)),
    ...rule,
    hero,
    discretionary: bucketOf(inSessions.filter((t) => t.snapshot?.discretionary)),
    notGraded: inSessions.filter((t) => !t.snapshot).length,
    notGradedHref: firstToGrade ? `${base}/${firstToGrade.session}` : null,
    noSession: bucketOf(data.trades.filter((t) => t.session === null)),
    // New session makes a backtest account when you have none (Q195), so it is always offered.
    newSessionHref: `${base}/new`,
  };
}

export interface SessionPageView {
  readonly session: LiveSession;
  readonly row: BtSessionRow;
  readonly trades: readonly BacktestTrade[];
  /** "SLQ on Backtest · 5–30 Jan 2026 · 1% risk, $5 per unit." */
  readonly description: string;
  /** The same with the cost per unit left out, for privacy (Q49). */
  readonly privateDescription: string;
  readonly riskWarning: string | null;
}

export function sessionView(data: BacktestData, id: string, base = "/backtest"): SessionPageView | null {
  const session = data.sessions.find((s) => s.id === id);
  if (!session) return null;
  const row = sessionRow(session, data.trades, base);
  const risk = session.riskPct === null ? "1 unit a trade (no risk %)" : `${session.riskPct}% risk a trade`;
  // Avoid repeating the model name when the session title or account name already includes it (P2-1).
  const modelInTitle = session.name.toLowerCase().includes(session.modelName.toLowerCase());
  const modelInAccount = session.accountName.toLowerCase().includes(session.modelName.toLowerCase());
  const prefix = modelInTitle || modelInAccount ? `Account ${session.accountName}` : `${session.modelName} · account ${session.accountName}`;
  return {
    session,
    row,
    trades: data.trades.filter((t) => t.session === id),
    description: `${prefix} · market ${row.range} · ${risk}, ${session.commissionPerLot === null ? "each instrument's own costs" : `${session.moneySymbol}${session.commissionPerLot} per unit in costs`}.`,
    privateDescription: `${prefix} · market ${row.range} · ${risk}, ${session.commissionPerLot === null ? "each instrument's own costs" : "the session's cost per unit"}.`,
    riskWarning: sessionRiskWarning(session.riskPct, data.yourRiskPct),
  };
}

/** The form's values for an existing session. */
export function formValuesOf(s: LiveSession): SessionFormValues {
  return {
    name: s.name,
    accountId: s.accountId,
    modelId: s.modelId,
    studiedOn: s.studiedOn,
    rangeFrom: s.rangeFrom,
    rangeTo: s.rangeTo,
    symbol: s.symbol ?? "",
    riskPct: s.riskPct === null ? "" : String(s.riskPct),
    commissionPerLot: s.commissionPerLot === null ? "" : String(s.commissionPerLot),
    targetTrades: s.targetTrades === null ? "" : String(s.targetTrades),
    chartZone: s.chartZone ?? "",
    rates: Object.fromEntries(Object.entries(s.fxRates).map(([k, x]) => [k, String(x)])),
  };
}

/**
 * A new session's values: the last session's model, account, sizing, symbol and goal (a run of
 * sessions usually shares them), today as the study day, and no name or range. With none before, the
 * only active backtest account and your Risk per trade.
 */
export function newFormValues(data: BacktestData, today: string): SessionFormValues {
  const active = data.accounts.filter((a) => a.active);
  const liveModels = data.models.filter((m) => !m.archived);
  const last = data.sessions.find((s) => active.some((a) => a.id === s.accountId) && liveModels.some((m) => m.id === s.modelId));
  // The last session's rates carry over too (the same currencies, usually the same study).
  if (last) return { ...formValuesOf(last), name: "", studiedOn: today, rangeFrom: "", rangeTo: "" };
  return {
    name: "",
    accountId: active.length === 1 ? active[0]!.id : "",
    modelId: liveModels.length === 1 ? liveModels[0]!.id : "",
    studiedOn: today,
    rangeFrom: "",
    rangeTo: "",
    symbol: "",
    riskPct: data.yourRiskPct === null ? "" : String(data.yourRiskPct),
    commissionPerLot: "",
    targetTrades: "",
    chartZone: "",
    rates: {},
  };
}

/** A session's links: Add trade and Import into it, Edit, and its trades' pages. */
export const sessionLinks = (sid: string) => ({ addTrade: `/add-trade?session=${sid}`, importCsv: `/import?session=${sid}`, edit: `/backtest/${sid}/edit`, tradeBase: "/trades", compareBase: "/backtest/compare" });
