import type { GradeSnapshot } from "@chartemis/core";
import { BALANCE_COLUMNS, HISTORY_COLUMNS } from "../src/lib/trades/history";

/** Migration 0042's three history reads over a stub's rows, in the shape and order the database sends. No limit: only e2e/real-db proves the real ones. */
type Row = object;
const at = (row: Row | undefined, key: string): unknown => (row ? (Reflect.get(row, key) ?? null) : null);
/** Ascending by each key in turn. */
const by = (...keys: string[]) => (a: Row, b: Row) => keys.map((k) => String(at(a, k)).localeCompare(String(at(b, k)))).find((n) => n) ?? 0;
const LETTERS: Readonly<Record<string, string>> = { met: "m", missed: "x", na: "n", undecided: "u" };

export function historyAnswer(name: string, args: { p_accounts: string[]; p_session?: string }, tables: { trades: readonly Row[]; trade_reviews?: readonly Row[]; trade_tags?: readonly Row[]; trade_legs?: readonly Row[] }) {
  const picked = tables.trades
    .filter((t) => args.p_accounts.includes(String(at(t, "account_id"))) && (!args.p_session || at(t, "backtest_session_id") === args.p_session) && at(t, "closed_at") !== null && at(t, "net") !== null && at(t, "trade_type") === "live" && at(t, "archived_at") === null)
    .sort((a, b) => String(at(b, "closed_at")).localeCompare(String(at(a, "closed_at"))) || String(at(a, "id")).localeCompare(String(at(b, "id"))));
  const own = (rows: readonly Row[] | undefined, t: Row) => (rows ?? []).filter((r) => at(r, "trade_id") === at(t, "id"));
  if (name === "history_balances") return { more: false, trades: picked.sort(by("closed_at", "id")).map((t) => BALANCE_COLUMNS.map((c) => at(t, c))) };
  if (name === "history_fills") return { more: false, trades: picked.map((t) => [at(t, "id"), own(tables.trade_legs, t).sort(by("at", "sort", "id")).map((l) => ["side", "at", "price", "lots", "sort"].map((c) => at(l, c)))]) };
  const shapes: unknown[] = [];
  const grade = (review: Row | undefined) => {
    if (!review) return null;
    const s = at(review, "snapshot") as GradeSnapshot | null;
    if (s) shapes.push(s.groups.map((g) => [g.id, g.title, g.graded, g.rules.map((r) => [r.id, r.text, r.kind])]));
    return [
      at(review, "verdict"), at(review, "a_plus") ?? false, at(review, "discretionary") ?? false, at(review, "model_id"), at(review, "graded_at"), at(review, "emotion"), at(review, "execution_stars"),
      s?.schema ?? null, s?.r ?? null, s?.riskPct ?? null, s?.riskCapPct ?? null, s?.score.passed ?? null, s?.score.total ?? null, s?.model.id ?? null, s?.model.passMark ?? null,
      s ? shapes.length - 1 : null, s ? s.groups.flatMap((g) => g.rules.map((r) => LETTERS[r.result] ?? "?")).join("") : null,
    ];
  };
  const trades = picked.map((t) => [...HISTORY_COLUMNS.map((c) => at(t, c)), own(tables.trade_tags, t).map((x) => at(x, "tag_id")).sort(), grade(own(tables.trade_reviews, t)[0])]);
  return { more: false, shapes, trades };
}
