import type { GradeSnapshot } from "@chartemis/core";
import { gradeView, ratingOf } from "../../src/lib/grading/view";
import { ratingOfHistory } from "../../src/lib/trades/list-rows";
import type { PGlite } from "@electric-sql/pglite";
import { BALANCE_COLUMNS, HISTORY_COLUMNS, readBalanceHistory, readFillHistory, readTradeHistory, type HistoryGrade } from "../../src/lib/trades/history";
import { asUser, createDatabase } from "./database";
import { expect, test } from "@playwright/test";
import { saveAccount, seedHistory, seedUser, tradeId } from "./seed";

/** Migration 0042 (readiness plan 3.2): one compact read gives what the tables hold, row for row. */
const ana = { id: "11111111-1111-4111-8111-111111111111", email: "ana@example.test" };
const ben = { id: "22222222-2222-4222-8222-222222222222", email: "ben@example.test" };
type User = Parameters<typeof seedUser>[1];
const TRADES = 1000;

let db: PGlite;
let live: string;
let other: string;
const as = <T>(user: typeof ana | null, sql: string, params: unknown[] = []) => asUser(db, user && { sub: user.id, email: user.email }, async (tx) => (await tx.query<T>(sql, params)).rows);
const history = async (user: typeof ana, accounts: string[], limit?: number) =>
  readTradeHistory((await as<{ x: never }>(user, "select public.history_trades($1::uuid[], null, $2::int) x", [accounts, limit ?? null]))[0]!.x);

test.beforeAll(async () => {
  test.setTimeout(120_000);
  db = await createDatabase();
  await db.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [ana.id, ana.email, ben.id, ben.email]);
  const seeded = await seedUser(db, ana as User);
  live = seeded.live;
  await seedHistory(db, seeded, { trades: TRADES, newUngraded: 3, oldUngraded: 5 });
  const bens = await seedUser(db, ben as User);
  await seedHistory(db, bens, { trades: 20, newUngraded: 0 });
  other = bens.live;
  // Grades of every unusual kind: other wording, a reason, and snapshots no reader should trust.
  await db.exec("set session_replication_role = replica");
  const set = (n: number, sql: string) => db.query(`update public.trade_reviews set snapshot = ${sql} where trade_id = $1`, [tradeId(ana as User, n)]);
  await set(10, `jsonb_set(snapshot, '{groups,0,rules,0,text}', '"Reworded, with \\"quotes\\", [brackets] and ❤"')`);
  await set(11, `jsonb_set(snapshot, '{groups,0,rules,0,result}', '"undecided"')`);
  await set(12, `jsonb_set(snapshot, '{groups,0,rules,0,result}', '"maybe"')`);
  await set(13, `snapshot - 'groups'`);
  await set(14, `jsonb_set(snapshot, '{groups}', '[]')`);
  await set(15, `jsonb_set(snapshot, '{groups,0,rules}', '"none"')`);
  await set(16, `jsonb_set(snapshot, '{groups,0,rules}', '[]')`);
  await set(17, `jsonb_set(snapshot, '{groups,0}', '7')`);
  await set(18, `jsonb_set(snapshot, '{groups,0,rules,0}', 'null')`);
  await set(19, `jsonb_set(jsonb_set(snapshot, '{schema}', '2'), '{score}', '"high"')`);
  await set(20, `jsonb_set(jsonb_set(snapshot, '{r}', 'null'), '{groups,0,rules,0,id}', '5')`);
  // A discretionary grade with no model has no snapshot at all.
  await db.query("update public.trade_reviews set snapshot = null, model_id = null, discretionary = true, verdict = 'discretionary', a_plus = false where trade_id = $1", [tradeId(ana as User, 21)]);
  await db.query("update public.trades set archived_at = now() where id = $1", [tradeId(ana as User, 30)]);
  await db.query("update public.trades set net = 0.1 + 0.2, mae = 1.08333, mfe = 1.09 where id = $1", [tradeId(ana as User, 31)]);
  // Two trades closing at the same instant keep a stable order.
  await db.query("update public.trades set closed_at = (select closed_at from public.trades where id = $1) where id = $2", [tradeId(ana as User, 40), tradeId(ana as User, 41)]);
  await db.exec("set session_replication_role = default");
});
test.afterAll(() => db.close());

/** A stored snapshot's groups as the compact read keeps them: the fields figures use, nothing else. */
function groupsOf(groups: unknown): HistoryGrade["groups"] {
  if (!Array.isArray(groups)) return null;
  const known = ["met", "missed", "na", "undecided"];
  return groups.map((g) => ({
    id: g?.id ?? null, title: g?.title ?? null, graded: g?.graded ?? null,
    rules: Array.isArray(g?.rules) ? g.rules.map((r: Record<string, unknown> | null) => ({ id: r?.id ?? null, text: r?.text ?? null, kind: r?.kind ?? null, result: known.includes(r?.result as string) ? r!.result : null })) : null,
  }));
}

test("every trade, tag and grade comes back exactly as the tables hold it", async () => {
  const { trades, more } = await history(ana, [live]);
  const wanted = "account_id = $1 and archived_at is null and trade_type = 'live' and closed_at is not null and net is not null";
  const rows = await as<{ x: Record<string, unknown> }>(ana, `select to_jsonb(t) x from public.trades t where ${wanted} order by closed_at desc, id`, [live]);
  const tags = await as<{ trade_id: string; ids: string[] }>(ana, "select trade_id, jsonb_agg(tag_id order by tag_id) ids from public.trade_tags group by 1");
  const reviews = await as<{ x: Record<string, unknown> & { snapshot: Record<string, never> } }>(ana, "select to_jsonb(r) x from public.trade_reviews r");
  const tagsOf = new Map(tags.map((t) => [t.trade_id, t.ids]));
  const reviewOf = new Map(reviews.map((r) => [r.x.trade_id as string, r.x]));

  expect(more).toBe(false);
  expect(trades.length).toBe(TRADES - 1);
  expect(trades.filter((t) => t.grade).length).toBeGreaterThan(900);
  expect(trades).toEqual(
    rows.map(({ x }) => {
      const g = reviewOf.get(x.id as string);
      const s = (g?.snapshot ?? {}) as Record<string, unknown>;
      const score = s?.score as { passed?: unknown; total?: unknown } | undefined;
      return {
        ...Object.fromEntries(HISTORY_COLUMNS.map((c) => [c, x[c]])),
        tagIds: tagsOf.get(x.id as string) ?? [],
        grade: g
          ? {
              verdict: g.verdict, a_plus: g.a_plus, discretionary: g.discretionary, model_id: g.model_id, graded_at: g.graded_at, emotion: g.emotion, execution_stars: g.execution_stars,
              schema: s.schema ?? null, r: s.r ?? null, risk_pct: s.riskPct ?? null, risk_cap: s.riskCapPct ?? null, score: { passed: score?.passed ?? null, total: score?.total ?? null },
              snapshot_model_id: (s.model as { id: string } | undefined)?.id ?? null, pass_mark: (s.model as { passMark: number } | undefined)?.passMark ?? null, groups: groupsOf(s.groups),
            }
          : null,
      };
    }),
  );
});

test("the balance read has every closed trade, oldest first", async () => {
  const { trades, more } = readBalanceHistory((await as<{ x: never }>(ana, "select public.history_balances($1::uuid[]) x", [[live]]))[0]!.x);
  const rows = await as<{ x: Record<string, unknown> }>(ana, "select to_jsonb(t) x from public.trades t where account_id = $1 and archived_at is null and trade_type = 'live' and closed_at is not null order by closed_at, id", [live]);
  expect(more).toBe(false);
  expect(trades).toEqual(rows.map(({ x }) => Object.fromEntries(BALANCE_COLUMNS.map((c) => [c, x[c]]))));
});

test("each trade's fills come back in time order", async () => {
  const fills = readFillHistory((await as<{ x: never }>(ana, "select public.history_fills($1::uuid[]) x", [[live]]))[0]!.x);
  const rows = await as<{ trade_id: string; x: object }>(ana, "select l.trade_id, jsonb_build_object('side', side, 'at', at, 'price', price, 'lots', l.lots, 'sort', sort) x from public.trade_legs l join public.trades t on t.id = l.trade_id where t.account_id = $1 and t.archived_at is null order by at, sort, l.id", [live]);
  const wanted = new Map<string, object[]>();
  for (const r of rows) wanted.set(r.trade_id, [...(wanted.get(r.trade_id) ?? []), r.x]);
  expect(fills.size).toBe(TRADES - 1);
  expect(fills).toEqual(wanted);
});

test("a history past the limit says so, and keeps the newest", async () => {
  const all = await history(ana, [live]);
  const some = await history(ana, [live], 100);
  expect(some.more).toBe(true);
  expect(some.trades).toEqual(all.trades.slice(0, 100));
  expect((await history(ana, [live], TRADES - 1)).more).toBe(false);
});

test("only your own accounts, whatever is asked for", async () => {
  expect((await history(ana, [other])).trades).toEqual([]);
  expect((await history(ana, [live, other])).trades.length).toBe(TRADES - 1);
  expect((await history(ben, [live])).trades).toEqual([]);
  expect((await history(ben, [other])).trades.length).toBe(20);
  expect((await history(ana, [])).trades).toEqual([]);
  const empty = await saveAccount(db, ana as User, "Empty", "personal");
  expect(await history(ana, [empty])).toEqual({ trades: [], more: false });
  await expect(as(null, "select public.history_trades($1::uuid[])", [[live]])).rejects.toThrow("permission denied");
  await expect(as(null, "select public.history_balances($1::uuid[])", [[live]])).rejects.toThrow("permission denied");
  await expect(as(null, "select public.history_fills($1::uuid[])", [[live]])).rejects.toThrow("permission denied");
});

test("one session's history holds that session's trades only", async () => {
  const session = "33333333-3333-4333-8333-333333333333";
  const ids = [50, 51].map((n) => tradeId(ana as User, n));
  await db.exec("set session_replication_role = replica");
  await db.query("update public.trades set backtest_session_id = $1 where id = any ($2::uuid[])", [session, ids]);
  const got = readTradeHistory((await as<{ x: never }>(ana, "select public.history_trades($1::uuid[], $2::uuid) x", [[live], session]))[0]!.x);
  await db.query("update public.trades set backtest_session_id = null where id = any ($1::uuid[])", [ids]);
  await db.exec("set session_replication_role = default");
  expect(got.trades.map((t) => t.id).sort()).toEqual([...ids].sort());
  expect(got.trades.every((t) => t.backtest_session_id === session)).toBe(true);
});

test("a damaged answer is refused, never read as part of a history", () => {
  for (const data of [null, [], {}, { more: false, trades: [["x"]], shapes: [] }, { more: false, trades: "none", shapes: [] }, { trades: [], shapes: [] }]) expect(() => readTradeHistory(data as never)).toThrow("Could not read your trades");
});

test("a grade from the compact read draws exactly as its whole snapshot does, typed reasons included", async () => {
  const missed = await as<{ trade_id: string; rule_id: string }>(ana, "select trade_id, rule_id from trade_rule_results where result = 'missed' order by trade_id, rule_id limit 40");
  expect(missed.length).toBeGreaterThan(10);
  const { trades } = await history(ana, [live]);
  const snapshots = new Map((await as<{ trade_id: string; snapshot: GradeSnapshot | null; execution_stars: number | null; verdict: "ok" | "rule-break" | "discretionary"; a_plus: boolean }>(ana, "select trade_id, snapshot, execution_stars, verdict, a_plus from trade_reviews")).map((r) => [r.trade_id, r]));
  const reasons = new Map<string, Record<string, string>>();
  for (const m of missed) reasons.set(m.trade_id, { ...reasons.get(m.trade_id), [m.rule_id]: `why ${m.rule_id.slice(0, 4)}` });
  const odd = new Set(Array.from({ length: 11 }, (_, i) => tradeId(ana as User, i + 11)));
  let compared = 0;
  for (const t of trades.filter((x) => x.grade && !odd.has(x.id))) {
    const saved = snapshots.get(t.id)!;
    const own = reasons.get(t.id);
    const whole = { ...saved.snapshot!, groups: saved.snapshot!.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (own?.[r.id] ? { ...r, reason: own[r.id]! } : r)) })) };
    expect(ratingOfHistory(t.grade!, own, true)).toEqual(ratingOf(gradeView(whole, { verdict: saved.verdict, aPlus: saved.a_plus }), true, saved.execution_stars));
    compared++;
  }
  expect(compared).toBeGreaterThan(900);
});
