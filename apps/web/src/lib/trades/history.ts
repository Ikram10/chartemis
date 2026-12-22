import type { Json } from "@/lib/supabase/database.types";

/**
 * Reads the three compact history functions of migration 0042 back into rows with the names and values the
 * tables hold. Pure and strict about the frame (a wrong one throws: figures never come from half a
 * history), and it leaves judging a grade's snapshot to its readers, as a direct read does.
 */

export interface HistoryTrade {
  readonly id: string;
  readonly account_id: string;
  readonly backtest_session_id: string | null;
  readonly instrument_id: string;
  readonly symbol: string;
  readonly opened_at: string;
  readonly closed_at: string;
  readonly net: number;
  readonly gross: number | null;
  readonly commission: number;
  readonly swap: number;
  readonly r: number | null;
  readonly risk: number | null;
  readonly lots: number | null;
  readonly pips: number | null;
  readonly direction: string;
  readonly planned_r: number | null;
  readonly model_id: string | null;
  readonly discretionary: boolean;
  readonly session: string | null;
  readonly window: string | null;
  readonly exit_reason: string | null;
  readonly entry: number;
  readonly stop: number | null;
  readonly stop_source: string | null;
  readonly mae: number | null;
  readonly mfe: number | null;
  readonly r_status: string;
  readonly result: string | null;
  readonly tagIds: readonly string[];
  readonly grade: HistoryGrade | null;
}

/** A grade's row, and the parts of its snapshot figures read. Snapshot parts are `unknown`: their reader checks them. */
export interface HistoryGrade {
  readonly verdict: string;
  readonly a_plus: boolean;
  readonly discretionary: boolean;
  readonly model_id: string | null;
  readonly graded_at: string;
  readonly emotion: string | null;
  readonly execution_stars: number | null;
  readonly schema: unknown;
  readonly r: unknown;
  readonly risk_pct: unknown;
  readonly risk_cap: unknown;
  readonly score: { readonly passed: unknown; readonly total: unknown };
  readonly snapshot_model_id: unknown;
  readonly pass_mark: unknown;
  /** Each group's id, title and graded flag, and each rule's id, text, kind and result, as graded. Null when the snapshot has no groups. */
  readonly groups: readonly { readonly id: unknown; readonly title: unknown; readonly graded: unknown; readonly rules: readonly { readonly id: unknown; readonly text: unknown; readonly kind: unknown; readonly result: unknown }[] | null }[] | null;
}

export interface BalanceTrade {
  readonly id: string;
  readonly account_id: string;
  readonly opened_at: string;
  readonly closed_at: string;
  readonly net: number;
  readonly gross: number | null;
  readonly commission: number;
  readonly swap: number;
  readonly r: number | null;
  readonly risk: number | null;
  readonly lots: number | null;
  readonly pips: number | null;
  readonly direction: string;
  readonly planned_r: number | null;
}

/** A fill, as the drawdown and the insights read it. */
export interface HistoryFill {
  readonly side: string;
  readonly at: string;
  readonly price: number;
  readonly lots: number;
  readonly sort: number;
}

/** In the order 0042 sends them. */
export const HISTORY_COLUMNS = [
  "id", "account_id", "backtest_session_id", "instrument_id", "symbol", "opened_at", "closed_at", "net", "gross", "commission", "swap", "r", "risk",
  "lots", "pips", "direction", "planned_r", "model_id", "discretionary", "session", "window", "exit_reason", "entry", "stop", "stop_source",
  "mae", "mfe", "r_status", "result",
] as const satisfies readonly (keyof HistoryTrade)[];
export const BALANCE_COLUMNS = ["id", "account_id", "opened_at", "closed_at", "net", "gross", "commission", "swap", "r", "risk", "lots", "pips", "direction", "planned_r"] as const satisfies readonly (keyof BalanceTrade)[];
const GRADE_COLUMNS = 17;

const RESULT: Readonly<Record<string, string>> = { m: "met", x: "missed", n: "na", u: "undecided" };

const bad = (): never => {
  throw new Error("Could not read your trades");
};
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : bad());

function frame(data: Json | null): { more: boolean; trades: readonly unknown[]; shapes: unknown } {
  const d = data as { more?: unknown; trades?: unknown; shapes?: unknown } | null;
  if (!d || typeof d !== "object" || typeof d.more !== "boolean") return bad();
  return { more: d.more, trades: list(d.trades), shapes: d.shapes };
}

function named<T>(row: readonly unknown[], columns: readonly string[]): T {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < columns.length; i++) out[columns[i]!] = row[i];
  return out as T;
}

function gradeOf(raw: unknown, shapes: readonly unknown[]): HistoryGrade | null {
  if (raw === null) return null;
  const g = list(raw);
  if (g.length !== GRADE_COLUMNS) return bad();
  const shape = g[15], codes = g[16];
  let groups: HistoryGrade["groups"] = null;
  // Null: the snapshot has no list of groups. −1: the list is empty.
  if (shape === -1) groups = [];
  else if (shape !== null) {
    const set = typeof shape === "number" && shapes[shape] !== undefined ? list(shapes[shape]) : bad();
    const letters = typeof codes === "string" ? codes : bad();
    let at = 0;
    groups = set.map((entry) => {
      const [id, title, graded, rules] = list(entry);
      return {
        id, title, graded,
        rules: rules === null ? null : list(rules).map((rule) => {
          const [ruleId, text, kind] = list(rule);
          const letter = letters[at++];
          return { id: ruleId, text, kind, result: letter === undefined ? bad() : (RESULT[letter] ?? null) };
        }),
      };
    });
    if (at !== letters.length) return bad();
  }
  return {
    verdict: g[0] as string, a_plus: g[1] as boolean, discretionary: g[2] as boolean, model_id: g[3] as string | null, graded_at: g[4] as string,
    emotion: g[5] as string | null, execution_stars: g[6] as number | null, schema: g[7], r: g[8], risk_pct: g[9], risk_cap: g[10],
    score: { passed: g[11], total: g[12] }, snapshot_model_id: g[13], pass_mark: g[14], groups,
  };
}

/** `history_trades`'s answer, newest trade first. `more`: there are older trades than the limit let through. */
export function readTradeHistory(data: Json | null): { readonly trades: readonly HistoryTrade[]; readonly more: boolean } {
  const { more, trades, shapes } = frame(data);
  const sets = list(shapes);
  return {
    more,
    trades: trades.map((raw) => {
      const row = list(raw);
      if (row.length !== HISTORY_COLUMNS.length + 2) return bad();
      return { ...named<HistoryTrade>(row, HISTORY_COLUMNS), tagIds: list(row[HISTORY_COLUMNS.length]) as string[], grade: gradeOf(row[HISTORY_COLUMNS.length + 1], sets) };
    }),
  };
}

/** `history_balances`'s answer, oldest trade first. A balance needs every trade, so callers refuse one with `more`. */
export function readBalanceHistory(data: Json | null): { readonly trades: readonly BalanceTrade[]; readonly more: boolean } {
  const { more, trades } = frame(data);
  return { more, trades: trades.map((raw) => (list(raw).length === BALANCE_COLUMNS.length ? named<BalanceTrade>(list(raw), BALANCE_COLUMNS) : bad())) };
}

/** `history_fills`'s answer: each trade's fills in time order, by trade id (an empty list when it has none). A trade past the limit has no entry, so callers check that every trade they need is here. */
export function readFillHistory(data: Json | null): ReadonlyMap<string, readonly HistoryFill[]> {
  return new Map(
    frame(data).trades.map((raw) => {
      const [id, fills] = list(raw);
      if (typeof id !== "string") return bad();
      return [id, list(fills).map((f) => {
        const [side, at, price, lots, sort] = list(f);
        return typeof side === "string" && typeof at === "string" && typeof price === "number" && typeof lots === "number" && typeof sort === "number" ? { side, at, price, lots, sort } : bad();
      })] as const;
    }),
  );
}
