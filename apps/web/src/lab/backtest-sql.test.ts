import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { BOOKMARK_LIMITS, BOOKMARK_PROBLEMS, EXIT_REASONS, SESSION_PROBLEMS, sessionProblems, type BacktestSessionPayload } from "@chartemis/core";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Migration 0027 (backtest sessions) on PGlite with Supabase's auth schema, Storage and roles stubbed:
 * backtest_rls.sql ends in ALL_CHECKS_PASSED, and core sessionProblems gives 0027
 * backtest_session_problem's first problem, word for word.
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

describe("backtest_rls.sql", () => {
  for (const file of ["backtest_rls.sql", "notebook_rls.sql"]) {
    it(`${file} ends in ALL_CHECKS_PASSED`, async () => {
      await expect(db.exec(readFileSync(path.join(ROOT, "tests", file), "utf8"))).rejects.toThrow(/^ALL_CHECKS_PASSED$/);
    }, 60_000);
  }
});

const GOOD: BacktestSessionPayload = {
  name: "Jan 2026 London",
  account_id: "11111111-1111-4111-8111-111111111111",
  model_id: "22222222-2222-4222-8222-222222222222",
  studied_on: "2026-12-02",
  range_from: "2026-01-05",
  range_to: "2026-01-30",
  symbol: "EURUSD",
  risk_pct: 1,
  commission_per_lot: 5,
  fx_rates: {},
  target_trades: 100,
  chart_zone: null,
};

const CASES: [string, Partial<Record<keyof BacktestSessionPayload, unknown>>][] = [
  ["good", {}],
  ["no limits", { symbol: null, risk_pct: null, target_trades: null }],
  ["blank name", { name: "   " }],
  ["padded name", { name: "  Jan  " }],
  ["name with a line break", { name: "a\nb" }],
  ["name with U+2028", { name: "a b" }],
  ["80 characters", { name: "é".repeat(80) }],
  ["81 characters", { name: "é".repeat(81) }],
  ["account upper case", { account_id: "11111111-1111-4111-8111-11111111111A" }],
  ["account not a uuid", { account_id: "x" }],
  ["model not a uuid", { model_id: "" }],
  ["31 Feb", { range_to: "2026-02-31" }],
  ["29 Feb leap", { range_from: "2024-02-29", range_to: "2024-03-01" }],
  ["29 Feb not leap", { range_to: "2026-02-29" }],
  ["1999", { studied_on: "1999-12-31" }],
  ["2100-12-31", { studied_on: "2100-12-31" }],
  ["2101", { range_to: "2101-01-01" }],
  ["short date", { range_from: "2026-1-5" }],
  ["backwards", { range_from: "2026-02-01" }],
  ["one day", { range_from: "2026-01-30" }],
  ["bad date beats backwards", { range_from: "2026-02-01", studied_on: "x" }],
  ["symbol with a dot", { symbol: "EURUSD.raw" }],
  ["symbol with a space", { symbol: "EUR USD" }],
  ["symbol 21", { symbol: "A".repeat(21) }],
  ["empty symbol", { symbol: "" }],
  ["risk 0", { risk_pct: 0 }],
  ["risk 0.01", { risk_pct: 0.01 }],
  ["risk 100", { risk_pct: 100 }],
  ["risk 100.01", { risk_pct: 100.01 }],
  ["risk 0.1+0.2", { risk_pct: 0.1 + 0.2 }],
  ["risk 3 decimals", { risk_pct: 1.005 }],
  ["risk negative", { risk_pct: -1 }],
  ["cost 0", { commission_per_lot: 0 }],
  ["cost 1000", { commission_per_lot: 1000 }],
  ["cost 1000.01", { commission_per_lot: 1000.01 }],
  ["cost 3.5", { commission_per_lot: 3.5 }],
  ["cost 3 decimals", { commission_per_lot: 3.125 }],
  ["cost 4 decimals (V1.2 P0-3)", { commission_per_lot: 0.0045 }],
  ["cost 5 decimals", { commission_per_lot: 0.00451 }],
  ["no cost: the instruments' own", { commission_per_lot: null }],
  ["rates", { fx_rates: { USD: 0.79, EUR: 0.851234 } }],
  ["rate 7 decimals", { fx_rates: { USD: 0.7912345 } }],
  ["rate lower case", { fx_rates: { usd: 0.79 } }],
  ["rate 0", { fx_rates: { USD: 0 } }],
  ["rate 1,000,001", { fx_rates: { USD: 1_000_001 } }],
  ["11 rates", { fx_rates: Object.fromEntries("ABCDEFGHIJK".split("").map((c) => [`US${c}`, 1])) }],
  ["rates as a list", { fx_rates: [] }],
  ["goal 1", { target_trades: 1 }],
  ["goal 0", { target_trades: 0 }],
  ["goal 10000", { target_trades: 10000 }],
  ["goal 10001", { target_trades: 10001 }],
  ["goal 2.5", { target_trades: 2.5 }],
  ["chart zone (0032)", { chart_zone: "America/New_York" }],
  ["chart zone three parts", { chart_zone: "America/Argentina/Buenos_Aires" }],
  ["chart zone UTC", { chart_zone: "UTC" }],
  ["chart zone unknown city", { chart_zone: "Europe/Nowhere" }],
  ["chart zone unknown area", { chart_zone: "Mars/Base" }],
  ["chart zone alias US/Eastern", { chart_zone: "US/Eastern" }],
  ["chart zone abbreviation", { chart_zone: "EST" }],
  ["chart zone blank", { chart_zone: "" }],
  ["chart zone 65 characters", { chart_zone: `America/${"A".repeat(57)}` }],
  ["chart zone as a number", { chart_zone: 3 }],
  ["every problem", { name: "", account_id: "x", model_id: "y", studied_on: "x", symbol: "a b", risk_pct: 0, commission_per_lot: -1, target_trades: 0 }],
];

describe("0027 backtest_session_problem = core sessionProblems", () => {
  it.each(CASES)("%s", async (_label, change) => {
    const p = { ...GOOD, ...change } as BacktestSessionPayload;
    const res = await db.query<{ problem: string | null }>("select public.backtest_session_problem($1::jsonb) as problem", [JSON.stringify(p)]);
    expect(res.rows[0]!.problem).toBe(sessionProblems(p)[0] ?? null);
  });
});

describe("0031 refusals are in core's words", () => {
  const sql = readFileSync(path.join(MIGRATIONS, "0031_session_rates_lock.sql"), "utf8");
  it.each([
    ["a rate on the account's own currency", SESSION_PROBLEMS.ownCurrency],
    ["a trade costed on stale rates", SESSION_PROBLEMS.ratesChanged],
  ])("%s", (_label, words) => {
    expect(sql).toContain(`'${words.replace(/'/g, "''")}'`);
  });
  it("0030's locked-rates refusal too", () => {
    expect(readFileSync(path.join(MIGRATIONS, "0030_instrument_markets.sql"), "utf8")).toContain(`'${SESSION_PROBLEMS.ratesLocked.replace(/'/g, "''")}'`);
  });
});

describe("0032 exit reasons = core EXIT_REASONS", () => {
  const sql = readFileSync(path.join(MIGRATIONS, "0032_exit_reason_chart_zone.sql"), "utf8");
  const list = EXIT_REASONS.map((r) => `'${r}'`).join(", ");
  it("the column check and the shape check name the same four", () => {
    expect(sql).toContain(`check (exit_reason in (${list}))`);
    expect(sql).toContain(`in (${list}))`);
  });
  it("the chart zone refusal is in core's words", () => {
    expect(sql).toContain(`'${SESSION_PROBLEMS.chartZone.replace(/'/g, "''")}'`);
  });
});

describe("0034 (Q190, Q199, Q200)", () => {
  const sql = readFileSync(path.join(MIGRATIONS, "0034_session_balance.sql"), "utf8");
  it("the sizing lock is in core's words", () => {
    expect(sql).toContain(`'${SESSION_PROBLEMS.sizingLocked.replace(/'/g, "''")}'`);
  });
  it("keeps 0031's stale-rates refusal for every new session trade", () => {
    expect(sql).toContain(`'${SESSION_PROBLEMS.ratesChanged.replace(/'/g, "''")}'`);
    expect(sql).toContain("    if not v_known then\n");
  });
});

describe("0040 (replay bookmarks, N06)", () => {
  const sql = readFileSync(path.join(MIGRATIONS, "0040_backtest_bookmarks.sql"), "utf8");
  it("refuses each problem in core's words", () => {
    for (const words of Object.values(BOOKMARK_PROBLEMS)) expect(sql).toContain(`'${words.replace(/'/g, "''")}'`);
  });
  it("keeps core's limits", () => {
    expect(sql).toContain(`octet_length(body::text) <= ${BOOKMARK_LIMITS.bodyBytes}`);
    expect(sql).toContain(`<= ${BOOKMARK_LIMITS.chartUrl}`);
    expect(sql).toContain(`> ${BOOKMARK_LIMITS.skipped} then`);
    expect(sql).toContain(`{1,${BOOKMARK_LIMITS.timeframe}}$'`);
    for (const max of [BOOKMARK_LIMITS.skippedNote, BOOKMARK_LIMITS.next, BOOKMARK_LIMITS.plan]) expect(sql).toContain(`, ${max})`);
  });
});
