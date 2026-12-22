import type { PGlite } from "@electric-sql/pglite";
import { setupPayload, snapshotOf, type RuleResult, type TradingModel } from "@chartemis/core";
import { asUser } from "./database";
import type { TestUser } from "./server";

/** Made-up data only. Set-up goes through the app's own functions, as the user; history is loaded in bulk. */

const DAY = 86_400_000;
const isWeekend = (at: number) => [0, 6].includes(new Date(at).getUTCDay());
/** The newest weekday before today (UTC midnight), so no seeded trade is ever in the future. */
export function lastWeekday(before = Date.now()): number {
  let at = Math.floor(before / DAY) * DAY - DAY;
  while (isWeekend(at)) at -= DAY;
  return at;
}
export const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

export const tradeId = (user: TestUser, n: number) => `a${user.id.slice(-1)}000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The columns of a cTrader history export. */
export const CTRADER_HEADER = "Position ID,Symbol,Side,Volume,Open time,Open price,Close time,Close price,Profit,Commission,Swap,Net profit,Stop loss,Take profit,Exit reason,Opened via,EA,Platform";

export interface Seeded {
  readonly user: TestUser;
  readonly live: string;
  readonly replay: string;
}

const run = <T>(db: PGlite, user: TestUser, sql: string, args: unknown[] = []) =>
  asUser(db, { sub: user.id, email: user.email }, async (tx) => (await tx.query<T>(sql, args)).rows);

export async function saveAccount(db: PGlite, user: TestUser, name: string, category: string, rules: object = {}): Promise<string> {
  const [type] = await run<{ id: string }>(db, user, "select id from public.account_types where category = $1 limit 1", [category]);
  const account = { account_type_id: type!.id, name, firm: "", stage: "", currency: "USD", initial_balance: 100_000, base_balance: 100_000, start_date: "2015-01-01", breakeven_r: 0.1 };
  const [saved] = await run<{ id: string }>(db, user, "select public.save_account($1::jsonb, $2::jsonb) id", [JSON.stringify(account), JSON.stringify(rules)]);
  return saved!.id;
}

/** The London/NY FX setup and two accounts, as a new user would make them. */
export async function seedUser(db: PGlite, user: TestUser): Promise<Seeded> {
  await run(db, user, "select public.seed_account_types()");
  await run(db, user, "select public.apply_setup($1::jsonb)", [JSON.stringify(setupPayload("london-ny-fx"))]);
  for (const fn of ["ensure_user_defaults", "ensure_progress_rules", "ensure_notebook"]) await run(db, user, `select public.${fn}()`);
  return { user, live: await saveAccount(db, user, "Live 100k", "personal"), replay: await saveAccount(db, user, "Replay", "backtest") };
}

interface Rule {
  readonly id: string;
  readonly group_id: string;
  readonly text: string;
  readonly kind: "check" | "hard" | "info";
  readonly applies_to: "always" | "winner" | "loser" | "breakeven";
  readonly mistake_tag_id: string | null;
}

/**
 * `trades` closed EUR/USD trades, newest first (trade 1 is the newest), two a weekday. All are graded
 * except the newest `newUngraded` and the oldest `oldUngraded`. Every tenth is an import with an unconfirmed stop.
 */
export async function seedHistory(db: PGlite, { user, live }: Seeded, opts: { trades: number; newUngraded: number; oldUngraded?: number }): Promise<void> {
  const [instrument] = await run<{ id: string }>(db, user, "select id from public.instruments where symbol = 'EURUSD'");
  const [model] = await run<{ id: string; name: string; pass_mark: number }>(db, user, "select id, name, pass_mark from public.models order by sort limit 1");
  const groups = await run<{ id: string; title: string; graded: boolean }>(db, user, "select id, title, graded from public.rule_groups where model_id = $1 order by sort", [model!.id]);
  const rules = await run<Rule>(db, user, "select id, group_id, text, kind, applies_to, mistake_tag_id from public.rules where model_id = $1 order by sort", [model!.id]);
  // The two tags this model needs before a grade can be saved.
  const picks = await run<{ id: string }>(db, user, "select id from public.tags where value in ('slq london sweep asia', 'pro trend')");
  const graded: TradingModel = {
    id: model!.id, name: model!.name, passMark: Number(model!.pass_mark),
    groups: groups.map((g) => ({
      id: g.id, title: g.title, graded: g.graded, archived: false,
      rules: rules.filter((r) => r.group_id === g.id).map((r) => ({ id: r.id, text: r.text, kind: r.kind, appliesTo: r.applies_to, mistakeTagId: r.mistake_tag_id, archived: false })),
    })),
  } as unknown as TradingModel;

  // A fixed sequence, so every run seeds the same trades.
  let state = 7;
  const random = () => (state = (state * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
  const trades: object[] = [], legs: object[] = [], reviews: object[] = [], results: object[] = [], tags: object[] = [];
  let day = lastWeekday();
  for (let n = 1; n <= opts.trades; n++) {
    if (n > 1 && n % 2 === 1) day = lastWeekday(day);
    const opened = day + (n % 2 === 1 ? 14 : 8) * 3_600_000 + Math.floor(random() * 60) * 60_000;
    const closed = opened + (5 + Math.floor(random() * 90)) * 60_000;
    const long = random() < 0.5, sign = long ? 1 : -1;
    const entry = Number((1.08 + random() * 0.02).toFixed(5));
    const stopPips = 5 + Math.floor(random() * 10), lots = 5, commission = 25;
    const pips = Math.round((random() < 0.45 ? 1 + random() * 2 : -1) * stopPips);
    const gross = pips * 10 * lots, net = gross - commission, risk = stopPips * 10 * lots, r = net / risk;
    const id = tradeId(user, n), imported = n % 10 === 0;
    const at = (t: number) => new Date(t).toISOString();
    const exit = Number((entry + sign * pips * 1e-4).toFixed(5));
    const owner = { user_id: user.id, trade_id: id };
    trades.push({
      id, user_id: user.id, account_id: live, instrument_id: instrument!.id, symbol: "EURUSD", model_id: model!.id, discretionary: false, direction: long ? "long" : "short", trade_type: "live",
      opened_at: at(opened), closed_at: at(closed), entry, exit, lots, stop: Number((entry - sign * stopPips * 1e-4).toFixed(5)), target: Number((entry + sign * stopPips * 2e-4).toFixed(5)),
      no_stop: false, risk, gross, commission, swap: 0, net, r, r_status: "ok", result: r > 0 ? "win" : "loss", pips, planned_r: 1.9, session: "london", window: "8 - 9am",
      source: imported ? "ctrader" : "manual", stop_source: imported ? "inferred" : "typed", position_id: imported ? `seed-${n}` : null, hand_edited: false, rev: 1,
    });
    for (const [sort, [side, time, price]] of ([[long ? "buy" : "sell", opened, entry], [long ? "sell" : "buy", closed, exit]] as const).entries()) {
      legs.push({ id: id.replace(/^a/, sort ? "c" : "b"), ...owner, account_id: live, side, at: at(time), price, lots, commission: commission / 2, swap: 0, sort });
    }
    if (n <= opts.newUngraded || n > opts.trades - (opts.oldUngraded ?? 0)) continue;
    const answers = Object.fromEntries(rules.filter((x) => x.kind !== "info").map((x) => [x.id, (random() < 0.93 ? "met" : "missed") as RuleResult]));
    const gradedAt = at(closed + 3_600_000);
    const snapshot = snapshotOf({ model: graded, results: answers, reasons: {}, outcome: r > 0 ? "winner" : "loser", discretionary: false, gradedAt, riskCapPct: 1, riskPct: risk / 1000, r, tagValue: () => "tag" });
    reviews.push({
      ...owner, model_id: model!.id, discretionary: false, snapshot, score_passed: snapshot.score.passed, score_total: snapshot.score.total, score_basis: snapshot.score.basis, verdict: snapshot.verdict,
      a_plus: false, emotion: "Calm", seconds: 40, graded_at: gradedAt, graded_r: r, graded_net: net, graded_lots: lots, graded_closed_at: at(closed),
    });
    for (const rule of snapshot.groups.flatMap((g) => g.rules)) {
      if (rule.kind !== "info" && ["met", "missed", "na"].includes(rule.result)) results.push({ ...owner, rule_id: rule.id, result: rule.result, reason: null });
    }
    for (const pick of picks) tags.push({ ...owner, tag_id: pick.id });
  }
  // Replica mode skips triggers and foreign keys for the bulk load; every check constraint still applies.
  await db.exec("set session_replication_role = replica");
  for (const [table, rows] of Object.entries({ trades, trade_legs: legs, trade_reviews: reviews, trade_rule_results: results, trade_tags: tags })) {
    for (let i = 0; i < rows.length; i += 2000) {
      const part = rows.slice(i, i + 2000);
      const columns = Object.keys(part[0]!).map((c) => `"${c}"`).join(", ");
      await db.query(`insert into public.${table} (${columns}) select ${columns} from json_populate_recordset(null::public.${table}, $1::json)`, [JSON.stringify(part)]);
    }
  }
  await db.exec("set session_replication_role = default; analyze;");
}
