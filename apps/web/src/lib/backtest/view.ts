import { cohorts, currentCohort, sessionRiskWarning, type Cohort } from "@chartemis/core";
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

export interface CohortsView {
  readonly hero: BacktestHero | null;
  readonly earlier: readonly BtCohortCard[];
  readonly earlierTitle: string;
}

/**
 * The rule sets on /backtest (6C): the sessions' graded rule-following trades grouped by model and
 * `rule_hash` (Q177, Q184). The hero is the current set (newest grade) of the model graded most
 * recently; every other set, earlier ones and other models' current ones, is a card. One model's
 * figures never mix two rule sets, nor two models (rules-auditor, 3 Dec).
 */
export function cohortsView(trades: readonly BacktestTrade[], models: BacktestData["models"], timeZone: string, base = "/backtest", compareBase: string | null = null): CohortsView {
  const all = cohorts(trades.filter((t) => t.session !== null));
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });
  const at = (iso: string) => day.format(new Date(iso));
  const nameOf = (c: Cohort<BacktestTrade>) => models.find((m) => m.id === c.modelId)?.name ?? c.trades[0]?.snapshot?.model.name ?? "Model";
  const modelIds = [...new Set(all.cohorts.map((c) => c.modelId))];
  const currents = modelIds.flatMap((id) => {
    const c = currentCohort(all, id);
    return c ? [c] : [];
  });
  const lead = currents.reduce<Cohort<BacktestTrade> | null>((best, c) => (!best || Date.parse(c.lastGradedAt) > Date.parse(best.lastGradedAt) ? c : best), null);
  const compare = (c: Cohort<BacktestTrade>) => (compareBase ? `${compareBase}?model=${encodeURIComponent(c.modelId)}&cohort=${c.hash}` : null);
  const hero: BacktestHero | null = lead
    ? {
        title: `${nameOf(lead)} · latest rules (graded since ${at(lead.firstGradedAt)})`,
        figures: figuresOf(lead.trades),
        note: "Net R after costs, on the trades graded on these rules. Discretionary trades and trades not graded yet are counted apart.",
        compareHref: compare(lead),
        statsHref: cohortStatsHref(base, lead.modelId, lead.hash),
      }
    : null;
  const isCurrent = new Set(currents.map((c) => c.key));
  const earlier = all.cohorts
    .filter((c) => c.key !== lead?.key)
    .map(
      (c): BtCohortCard => ({
        key: c.key,
        hash: c.hash,
        label: `Rules as of ${at(c.firstGradedAt)} · ${c.trades.length} ${c.trades.length === 1 ? "trade" : "trades"}`,
        model: nameOf(c),
        since: at(c.firstGradedAt),
        current: isCurrent.has(c.key),
        figures: figuresOf(c.trades),
        note: isCurrent.has(c.key) ? `${nameOf(c)}'s latest rules (its newest grade).` : `Graded ${at(c.firstGradedAt)} to ${at(c.lastGradedAt)}; ${nameOf(c)}'s rules have changed since.`,
        statsHref: cohortStatsHref(base, c.modelId, c.hash),
        compareHref: compare(c),
      }),
    );
  const names = new Set(all.cohorts.map(nameOf));
  return { hero, earlier, earlierTitle: names.size === 1 ? `Earlier ${[...names][0]} rule sets` : "Other rule sets" };
}

export interface CohortPick {
  /** The rule set shown; null with no rule-following graded trade in any session. */
  readonly cohort: Cohort<BacktestTrade> | null;
  /** The page title: "SLQ · latest rules" or "SLQ · rules as of 10 Nov 2026". */
  readonly title: string;
  /** "Graded 23 Nov–1 Dec 2026 · 12 trades". */
  readonly description: string;
  /** Every rule set, newest first per model, as links. */
  readonly options: readonly { readonly key: string; readonly label: string; readonly href: string; readonly active: boolean }[];
  /** The URL named a rule set that isn't here (a stale or mistyped link): the page says so above the set it shows. */
  readonly missing: boolean;
}

/**
 * The rule set a cohort Stats page shows (6C): the URL's model and hash, else that model's current
 * set, else the hero's (the model graded most recently). Only sessions' trades, as on /backtest.
 */
export function pickCohort(trades: readonly BacktestTrade[], models: BacktestData["models"], timeZone: string, params: { model?: string; cohort?: string }, base = "/backtest"): CohortPick {
  const all = cohorts(trades.filter((t) => t.session !== null));
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });
  const at = (iso: string) => day.format(new Date(iso));
  const nameOf = (c: Cohort<BacktestTrade>) => models.find((m) => m.id === c.modelId)?.name ?? c.trades[0]?.snapshot?.model.name ?? "Model";
  const currentKeys = new Set([...new Set(all.cohorts.map((c) => c.modelId))].flatMap((id) => currentCohort(all, id)?.key ?? []));
  const lead = all.cohorts.filter((c) => currentKeys.has(c.key)).reduce<Cohort<BacktestTrade> | null>((b, c) => (!b || Date.parse(c.lastGradedAt) > Date.parse(b.lastGradedAt) ? c : b), null);
  const exact = all.cohorts.find((c) => c.modelId === params.model && c.hash === params.cohort) ?? null;
  const asked = Boolean(params.model || params.cohort);
  const missing = asked && !(exact ?? (params.model && !params.cohort ? currentCohort(all, params.model) : null));
  const chosen =
    exact ??
    (params.model ? currentCohort(all, params.model) : null) ??
    lead;
  const labelOf = (c: Cohort<BacktestTrade>) => (currentKeys.has(c.key) ? `${nameOf(c)} · latest rules` : `${nameOf(c)} · rules as of ${at(c.firstGradedAt)}`);
  const n = (c: Cohort<BacktestTrade>) => `${c.trades.length} ${c.trades.length === 1 ? "trade" : "trades"}`;
  // Newest first within a model; models in the order they were first graded (rules-auditor, 3 Dec).
  const firstOf = new Map<string, number>();
  for (const c of all.cohorts) firstOf.set(c.modelId, Math.min(firstOf.get(c.modelId) ?? Infinity, Date.parse(c.firstGradedAt)));
  const ordered = [...all.cohorts].sort((a, b) => firstOf.get(a.modelId)! - firstOf.get(b.modelId)! || a.modelId.localeCompare(b.modelId) || Date.parse(b.firstGradedAt) - Date.parse(a.firstGradedAt));
  return {
    cohort: chosen,
    missing: Boolean(missing && chosen),
    title: chosen ? labelOf(chosen) : "Rule sets",
    description: chosen ? `Graded ${at(chosen.firstGradedAt)} to ${at(chosen.lastGradedAt)} · ${n(chosen)}, rule-following only` : "",
    options: ordered.map((c) => ({ key: c.key, label: `${labelOf(c)} · ${n(c)}`, href: cohortStatsHref(base, c.modelId, c.hash), active: c.key === chosen?.key })),
  };
}

/** The Backtesting home: sessions, rule sets (each linked to its Stats), and the trades counted apart. */
export function homeView(data: BacktestData, base = "/backtest", compareBase: string | null = null): BacktestHomeProps & { readonly hasAccount: boolean } {
  const inSessions = data.trades.filter((t) => t.session !== null);
  const firstToGrade = inSessions.find((t) => !t.snapshot);
  return {
    hasAccount: data.accounts.length > 0,
    sessions: data.sessions.map((s) => sessionRow(s, data.trades, base)),
    ...cohortsView(data.trades, data.models, data.timeZone, base, compareBase),
    discretionary: bucketOf(inSessions.filter((t) => t.snapshot?.discretionary)),
    notGraded: inSessions.filter((t) => !t.snapshot).length,
    notGradedHref: firstToGrade ? `${base}/${firstToGrade.session}` : null,
    noSession: bucketOf(data.trades.filter((t) => t.session === null)),
    newSessionHref: data.accounts.some((a) => a.active) ? `${base}/new` : null,
  };
}

export interface SessionPageView {
  readonly session: LiveSession;
  readonly row: BtSessionRow;
  readonly trades: readonly BacktestTrade[];
  /** "SLQ on Backtest · 5–30 Jan 2026 · 1% risk, $5 per lot." */
  readonly description: string;
  readonly riskWarning: string | null;
}

export function sessionView(data: BacktestData, id: string, base = "/backtest"): SessionPageView | null {
  const session = data.sessions.find((s) => s.id === id);
  if (!session) return null;
  const row = sessionRow(session, data.trades, base);
  const risk = session.riskPct === null ? "1.00 lot a trade (no risk %)" : `${session.riskPct}% risk a trade`;
  return {
    session,
    row,
    trades: data.trades.filter((t) => t.session === id),
    description: `${session.modelName} · account ${session.accountName} · market ${row.range} · ${risk}, ${session.moneySymbol}${session.commissionPerLot} per lot in costs.`,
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
    commissionPerLot: String(s.commissionPerLot),
    targetTrades: s.targetTrades === null ? "" : String(s.targetTrades),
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
  };
}

/** A session's links: Add trade and Import into it, Edit, and its trades' pages. */
export const sessionLinks = (sid: string) => ({ addTrade: `/add-trade?session=${sid}`, importCsv: `/import?session=${sid}`, edit: `/backtest/${sid}/edit`, tradeBase: "/trades" });
