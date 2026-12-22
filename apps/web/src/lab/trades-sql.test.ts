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

describe("the staging speed data (readiness plan 3.3)", () => {
  const ACC = "5beed000-0000-4000-8000-000000000001", MDL = "5beed000-0000-4000-8000-000000000002", CAT = "5beed000-0000-4000-8000-000000000004";
  const run = (action: "add" | "remove", staging = true) =>
    db.exec(`set chartemis.speed_data = '${staging ? "staging" : ""}';\n${readFileSync(path.join(ROOT, "scripts", `speed_data_${action}.sql`), "utf8")}`);
  /** Every row of every table, as a fingerprint. */
  const everything = async () => {
    const out: Record<string, string> = {};
    for (const { t } of (await db.query<{ t: string }>("select tablename t from pg_tables where schemaname = 'public' order by 1")).rows)
      out[t] = (await db.query<{ h: string }>(`select count(*) || coalesce(md5(string_agg(md5(x::text), '' order by md5(x::text))), '') h from public.${t} x`)).rows[0]!.h;
    return out;
  };

  it("adds to one user's data and takes away only what it added", async () => {
    // One user with accounts, whatever the checks above left behind.
    await db.exec("delete from auth.users");
    const user = "99999999-9999-4999-8999-999999999999", other = "88888888-8888-4888-8888-888888888888";
    await db.query("insert into auth.users (id, email) values ($1, 'speed@example.invalid')", [user]);
    await expect(run("add")).rejects.toThrow(/exactly one user/);
    await db.query("insert into public.account_types (id, user_id, name, is_backtest, sort) values ($1, $2, 'Check', false, 90)", [other, user]);
    await db.query("insert into public.accounts (id, user_id, account_type_id, name, currency, initial_balance, base_balance, start_date) values ($1, $2, $1, 'Mine', 'GBP', 100, 100, '2026-01-01')", [other, user]);
    await expect(run("add", false)).rejects.toThrow(/speed-data\.mjs/);
    await expect(run("remove", false)).rejects.toThrow(/speed-data\.mjs/);
    await expect(run("remove")).rejects.toThrow(/no speed test data/);

    // Codex, #267: an archived namesake of yours stops it before it starts, and is never deleted.
    await db.query("insert into public.tag_categories (id, user_id, label, kind, archived_at) values ($1, $2, 'Speed test', 'custom', now())", [other, user]);
    await expect(run("add")).rejects.toThrow(/already called/);
    await db.query("update public.tag_categories set label = 'Mine' where id = $1", [other]);

    const before = await everything();
    await run("add");
    await expect(run("add")).rejects.toThrow(/already there/);
    expect((await db.query<{ n: number }>("select count(*)::int n from public.trades where account_id = $1", [ACC])).rows[0]!.n).toBe(5000);

    // Anything added since stops the removal, and stays.
    const extra: readonly [string, string][] = [
      ["trades.account_id", `insert into public.trades select (jsonb_populate_record(t, '{"id": "${other}"}')).* from public.trades t where t.account_id = '${ACC}' limit 1`],
      // Codex, #267: one more fill on a sample trade.
      ["trade_legs.trade_id", `insert into public.trade_legs select (jsonb_populate_record(l, '{"id": "${other}", "sort": 2}')).* from public.trade_legs l where l.account_id = '${ACC}' and l.side = 'sell' limit 1`],
      ["rule_groups.model_id", `insert into public.rule_groups (id, user_id, model_id, title) values ('${other}', '${user}', '${MDL}', 'Mine')`],
      ["tags.category_id", `insert into public.tags (id, user_id, category_id, value) values ('${other}', '${user}', '${CAT}', 'mine')`],
    ];
    for (const [where, sql] of extra) {
      const n = (await everything())[where.split(".")[0]!];
      await db.exec(sql);
      const kept = await everything();
      await expect(run("remove")).rejects.toThrow(/were added since; nothing was removed/);
      expect(kept[where.split(".")[0]!]).not.toBe(n);
      expect(await everything()).toEqual(kept);
      await db.exec(`delete from public.${where.split(".")[0]} where id = '${other}'`);
    }
    // A namesake made since is yours, and survives.
    await db.query("insert into public.tag_categories (id, user_id, label, kind, archived_at) values (gen_random_uuid(), $1, 'Speed test', 'custom', now())", [user]);
    await run("remove");
    expect((await db.query("select 1 from public.tag_categories where label = 'Speed test'")).rows).toHaveLength(1);
    await db.exec("delete from public.tag_categories where label = 'Speed test'");
    expect(await everything()).toEqual(before);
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
