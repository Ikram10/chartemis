import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { tradeProblems, type TradePayload } from "@chartemis/core";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Migration 0018 on PGlite with Supabase's auth schema and roles stubbed: every migration applies,
 * and the staging checks (supabase/tests/*_rls.sql) end in ALL_CHECKS_PASSED.
 */
const ROOT = fileURLToPath(new URL("../../../../supabase/", import.meta.url));
const MIGRATIONS = path.join(ROOT, "migrations");

const STUBS = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;
grant anon, authenticated, service_role to postgres;
create schema auth;
create table auth.users (id uuid primary key, email text);
-- Supabase Storage, as far as 0025 uses it.
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text not null, owner_id text, metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to anon, authenticated;
grant select, insert, delete on storage.objects to authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
`;

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort()) await db.exec(readFileSync(path.join(MIGRATIONS, f), "utf8"));
}, 120_000);

describe("the staging checks pass on PGlite with every migration, 0018 included", () => {
  for (const file of ["history_rls.sql", "weekly_rls.sql", "polish_rls.sql", "recaps_rls.sql", "calendar_rls.sql", "trades_rls.sql", "reviews_rls.sql", "journal_rls.sql", "models_rls.sql", "settings_rls.sql", "accounts_rls.sql"]) {
    it(`${file} ends in ALL_CHECKS_PASSED`, async () => {
      const check = readFileSync(path.join(ROOT, "tests", file), "utf8");
      await expect(db.exec(check)).rejects.toThrow(/^ALL_CHECKS_PASSED$/);
    }, 60_000);
  }
});

describe("0043 reads each grade, tag and fill once", () => {
  const script = readFileSync(path.join(ROOT, "scripts", "history_speed.sql"), "utf8").replaceAll("\r\n", "\n");
  /** The speed script's trades, grades, tags and fills for a throwaway user, kept, without its timings. */
  const seed = (n: number) => script.replace("n constant integer := 5000", `n constant integer := ${n}`).replace(/ {2}perform set_config\('role'[\s\S]*?end;\n\$speed\$;/, "end;\n$speed$;");
  const TABLES = ["trade_reviews", "trade_tags", "trade_legs"] as const;

  it("whatever the statistics say, and answers as 0042 did", async () => {
    // PGlite turns sequential scans off; Supabase doesn't.
    await db.exec("set enable_seqscan = on");
    // Statistics that say the tables are all but empty, then a large import: a rolled back run leaves its pages.
    await expect(db.exec(script)).rejects.toThrow(/^HISTORY_SPEED/);
    await db.exec("analyze");
    const old = readFileSync(path.join(MIGRATIONS, "0042_compact_history.sql"), "utf8").replaceAll("\r\n", "\n");
    for (const fn of ["history_trades", "history_fills"]) {
      const from = old.indexOf(`create function public.${fn}(`);
      await db.exec(old.slice(from, old.indexOf("\n$$;", from) + 4).replace(`public.${fn}(`, `public.${fn}_0042(`));
      await db.exec(`grant execute on function public.${fn}_0042(uuid[], uuid, integer) to authenticated`);
    }
    const n = 2000;
    await db.exec(seed(n));
    // Some trades with no grade, no tags or no fills, in different mixes.
    await db.exec("delete from public.trade_reviews where ('x' || left(md5(trade_id::text), 2))::bit(8)::int % 7 = 0");
    await db.exec("delete from public.trade_tags where ('x' || left(md5(trade_id::text), 2))::bit(8)::int % 5 = 0");
    await db.exec("delete from public.trade_legs where ('x' || left(md5(trade_id::text), 2))::bit(8)::int % 11 = 0");
    const [{ account_id, user_id }] = (await db.query("select account_id, user_id from public.trades group by 1, 2 order by count(*) desc limit 1")).rows as [{ account_id: string; user_id: string }];
    const read = (fn: string) =>
      db.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user_id })]);
        // The counts can still hold earlier statements' reads, so compare before with after.
        const count = async () =>
          Object.fromEntries((await tx.query<{ t: string; n: number }>("select relname t, (coalesce(seq_tup_read, 0) + coalesce(idx_tup_fetch, 0))::int n from pg_stat_xact_user_tables where relname = any ($1)", [[...TABLES]])).rows.map((x) => [x.t, x.n]));
        const from = await count();
        const { rows } = await tx.query<{ h: string }>(`select public.${fn}(array[$1::uuid])::text h`, [account_id]);
        const to = await count();
        return { h: rows[0]!.h, reads: Object.fromEntries(TABLES.map((x) => [x, to[x]! - from[x]!])) as Record<(typeof TABLES)[number], number> };
      });
    const trades = await read("history_trades"), fills = await read("history_fills");
    const tradesBefore = await read("history_trades_0042"), fillsBefore = await read("history_fills_0042");
    expect(JSON.parse(trades.h).trades).toHaveLength(n);
    expect(trades.h).toBe(tradesBefore.h);
    expect(fills.h).toBe(fillsBefore.h);
    // A grade, two tags and two fills a trade, each read once.
    expect(trades.reads.trade_reviews).toBeLessThan(2 * n);
    expect(trades.reads.trade_tags).toBeLessThan(3 * n);
    expect(fills.reads.trade_legs).toBeLessThan(3 * n);
    // The fault is real here, or this test would prove nothing.
    expect(tradesBefore.reads.trade_reviews).toBeGreaterThan(50 * n);
  }, 60_000);
});

describe("0037 stop provenance", () => {
  const migration = readFileSync(path.join(MIGRATIONS, "0037_stop_provenance.sql"), "utf8").replaceAll("\r\n", "\n");

  it("backfills only manual stops as typed, even when an import was edited", async () => {
    const prior = new PGlite();
    try {
      await prior.exec(STUBS);
      await prior.exec(`
        create table public.trades (id integer, source text, hand_edited boolean, stop numeric);
        insert into public.trades values (1, 'manual', false, 1.1), (2, 'ctrader', true, 1.1),
          (3, 'ctrader', false, 1.1), (4, 'manual', true, null);
      `);
      await prior.exec(migration);
      const result = await prior.query<{ stop_source: string | null }>("select stop_source from public.trades order by id");
      expect(result.rows.map((r) => r.stop_source)).toEqual(["typed", "inferred", "inferred", null]);
    } finally {
      await prior.close();
    }
  }, 30_000);

  it("reconciles staging with the same confirmation function as a fresh migration", () => {
    const script = readFileSync(path.join(ROOT, "scripts/reconcile_0037_staging.sql"), "utf8").replaceAll("\r\n", "\n");
    const rpc = migration.slice(migration.indexOf("create function public.confirm_trade_stops"), migration.indexOf("-- Correct an imported")).trim();
    expect(rpc).toContain("jsonb_to_recordset");
    expect(script).toContain(rpc);
  });
});

const ID = "00000000-0000-4000-8000-000000000001";
const GOOD: TradePayload = {
  id: ID,
  accountId: ID,
  instrumentId: ID,
  modelId: ID,
  discretionary: false,
  direction: "short",
  tradeType: "live",
  noStop: false,
  stop: 1.08525,
  target: 1.08225,
  entry: null,
  openedAt: null,
  gross: 2000,
  net: 1950,
  risk: 1000,
  r: 1.95,
  rStatus: "ok",
  plannedR: 2,
  pips: 20,
  session: "london",
  window: "8 - 9am",
  legs: [
    { side: "sell", at: "2026-11-19T08:42:00.000Z", price: 1.08425, lots: 10, commission: 25, swap: 0 },
    { side: "buy", at: "2026-11-19T09:57:00.000Z", price: 1.08225, lots: 10, commission: 25, swap: 0 },
  ],
};
const MISSED: TradePayload = { ...GOOD, tradeType: "missed", entry: 1.08425, openedAt: "2026-11-19T08:20:00.000Z", gross: null, net: null, risk: null, r: null, rStatus: "missed", pips: null, legs: [] };

const DRIFT: [string, TradePayload][] = [
  ["good", GOOD],
  ["missed", MISSED],
  ["discretionary, no model", { ...GOOD, modelId: null, discretionary: true }],
  ["no model", { ...GOOD, modelId: null, stop: 1.08325 }],
  ["no exit", { ...GOOD, legs: [GOOD.legs[0]!] }],
  ["exit first", { ...GOOD, legs: [{ ...GOOD.legs[1]!, at: "2026-11-19T08:00:00.000Z" }, GOOD.legs[0]!] }],
  ["lots", { ...GOOD, legs: [GOOD.legs[0]!, { ...GOOD.legs[1]!, lots: 6 }] }],
  ["no stop", { ...GOOD, stop: null }],
  ["stop equals entry", { ...GOOD, stop: 1.08425 }],
  ["stop side", { ...GOOD, stop: 1.08325 }],
  ["no stop ticked", { ...GOOD, noStop: true, stop: null, risk: null, r: null, rStatus: "no-stop" }],
  ["target side", { ...GOOD, target: 1.08525 }],
  ["net", { ...GOOD, net: 2000 }],
  ["net within a cent", { ...GOOD, net: 1950.004 }],
  ["r", { ...GOOD, r: 2 }],
  ["r with no stop", { ...GOOD, noStop: true, stop: null, rStatus: "no-stop" }],
  ["no pip value", { ...GOOD, risk: null, r: null, rStatus: "no-pip-value" }],
  ["missed with fills", { ...MISSED, legs: GOOD.legs }],
  ["missed without time", { ...MISSED, openedAt: null }],
  ["missed with money", { ...MISSED, net: 10 }],
  ["valid stop marked no-stop", { ...GOOD, risk: null, r: null, rStatus: "no-stop" }],
  ["invalid-stop status", { ...GOOD, risk: null, r: null, rStatus: "invalid-stop" }],
  ["no-stop with a risk", { ...GOOD, noStop: true, stop: null, r: null, rStatus: "no-stop" }],
  ["negative risk", { ...GOOD, risk: -1000 }],
  ["missed with a risk", { ...MISSED, risk: 1000 }],
  ["missed with pips", { ...MISSED, pips: 20 }],
  ["imported, no model yet", { ...GOOD, modelId: null, positionId: "7000001" }],
  ["long", { ...GOOD, direction: "long", stop: 1.08325, target: 1.08525, legs: [{ ...GOOD.legs[0]!, side: "buy" }, { ...GOOD.legs[1]!, side: "sell" }] }],
];

describe("core tradeProblems says what 0018's trade_problem says", () => {
  it.each(DRIFT)("%s", async (_name, payload) => {
    const sql = await db.query<{ p: string | null }>("select public.trade_problem($1::jsonb) as p", [JSON.stringify(payload)]);
    expect(tradeProblems(payload)[0] ?? null).toBe(sql.rows[0]!.p);
  });
});
