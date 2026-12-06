import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import {
  emptyTradingSettings,
  INSTRUMENTS_TEMPLATE_LONDON_NY,
  instrumentIssues,
  instrumentPayload,
  NEWS_CATALOGUE,
  SETTINGS_LIMITS,
  settingsIssues,
  settingsPayload,
  setupPayload,
  TRADING_TEMPLATE_LONDON_NY,
  type TradingSettings,
} from "@chartemis/core";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * 0016 mirrors core's settings checks in SQL (`settings_problem`, `instrument_problem`). The
 * migrations run on PGlite with Supabase's auth schema and roles stubbed, and each case must give
 * the same first problem, in the same words, as core.
 */
const MIGRATIONS = fileURLToPath(new URL("../../../../supabase/migrations/", import.meta.url));
const sql = readFileSync(path.join(MIGRATIONS, "0016_trading_settings.sql"), "utf8");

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

describe("0016 lists core's news catalogue and limits", () => {
  it("lists every news catalogue release with its label, and nothing else", () => {
    const fn = sql.split("create function public.settings_news_label")[1]!.split("$$;")[0]!;
    const pairs = [...fn.matchAll(/when '([^']+)' then '([^']+)'/g)].map((m) => [m[1], m[2]]);
    expect(pairs).toEqual(NEWS_CATALOGUE.map((e) => [e.key, e.label]));
  });

  it("uses core's limits", () => {
    expect(sql).toContain(`'At most ${SETTINGS_LIMITS.sessions} sessions.'`);
    expect(sql).toContain(`'At most ${SETTINGS_LIMITS.windows} execution windows.'`);
    expect(sql).toContain(`'At most ${SETTINGS_LIMITS.instruments} instruments.'`);
    expect(sql).toContain(`longer than ${SETTINGS_LIMITS.label} characters`);
    expect(sql).toContain(`{1,${SETTINGS_LIMITS.symbol}}`);
  });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cases corrupt a JSON copy on purpose
type Doc = any;
const T = settingsPayload(TRADING_TEMPLATE_LONDON_NY);
const set = (f: (s: Doc) => void): TradingSettings => {
  const s = JSON.parse(JSON.stringify(T));
  f(s);
  return s;
};

const CASES: [string, TradingSettings][] = [
  ["template", T],
  ["empty", emptyTradingSettings("Asia/Tokyo")],
  ["max 0", set((s) => (s.risk.maxRiskPct = 0))],
  ["max 0.01 (lowest)", set((s) => { s.risk.maxRiskPct = 0.01; s.risk.discretionRiskPct = null; s.risk.drawdown = null; })],
  ["max 100 (highest)", set((s) => (s.risk.maxRiskPct = 100))],
  ["max 101", set((s) => (s.risk.maxRiskPct = 101))],
  ["disc > max", set((s) => (s.risk.discretionRiskPct = 1.5))],
  ["disc = max", set((s) => (s.risk.discretionRiskPct = 1))],
  ["disc 0", set((s) => (s.risk.discretionRiskPct = 0))],
  ["stop +1", set((s) => (s.risk.dailyStopPct = 1))],
  ["stop -0.01", set((s) => (s.risk.dailyStopPct = -0.01))],
  ["stop -100", set((s) => (s.risk.dailyStopPct = -100))],
  ["trades 0", set((s) => (s.risk.maxTradesPerDay = 0))],
  ["trades 1", set((s) => (s.risk.maxTradesPerDay = 1))],
  ["trades 100", set((s) => (s.risk.maxTradesPerDay = 100))],
  ["trades 1.5", set((s) => (s.risk.maxTradesPerDay = 1.5))],
  ["open 0", set((s) => (s.risk.maxOpenRiskPct = 0))],
  ["dd no max", set((s) => { s.risk.maxRiskPct = null; s.risk.discretionRiskPct = null; })],
  ["dd trigger", set((s) => (s.risk.drawdown.triggerPct = 5))],
  ["dd reduced 0", set((s) => (s.risk.drawdown.reducedRiskPct = 0))],
  ["dd reduced = max", set((s) => (s.risk.drawdown.reducedRiskPct = 1))],
  ["dd restore 1", set((s) => (s.risk.drawdown.restoreFraction = 1))],
  ["dd restore 1.5", set((s) => (s.risk.drawdown.restoreFraction = 1.5))],
  ["zone bad", set((s) => (s.timeZone = "Mars/Base"))],
  ["zone posix", set((s) => (s.timeZone = "posix/Europe/London"))],
  ["anchor bad", set((s) => (s.anchorZone = "Nowhere"))],
  ["anchor same", set((s) => (s.anchorZone = "Europe/London"))],
  ["Q114 Sydney", set((s) => (s.timeZone = "Australia/Sydney"))],
  ["Q114 both", set((s) => { s.timeZone = "Australia/Sydney"; s.anchorZone = "America/Santiago"; })],
  ["no anchor Tokyo", set((s) => { s.timeZone = "Asia/Tokyo"; s.anchorZone = null; })],
  ["session blank", set((s) => (s.sessions[2].label = " "))],
  ["session tab only", set((s) => (s.sessions[2].label = "\t"))],
  ["session nbsp only", set((s) => (s.sessions[2].label = " "))],
  ["session line separator only", set((s) => (s.sessions[2].label = " "))],
  ["session long", set((s) => (s.sessions[2].label = "y".repeat(41)))],
  ["session newline", set((s) => (s.sessions[2].label = "a\nb"))],
  ["session dup id", set((s) => (s.sessions[3].id = "london"))],
  ["session dup name", set((s) => (s.sessions[3].label = "LONDON "))],
  ["session 1440", set((s) => (s.sessions[0].end = 1440))],
  ["session 1439", set((s) => (s.sessions[4].end = 1439))],
  ["session frac", set((s) => (s.sessions[0].start = 60.5))],
  ["session equal", set((s) => (s.sessions[0].end = s.sessions[0].start))],
  ["session overlap", set((s) => (s.sessions[1].start = 200))],
  ["session midnight overlap", set((s) => { s.sessions[0].start = 1380; s.sessions[0].end = 120; })],
  ["too many sessions", set((s) => { for (let i = 0; i < 9; i++) s.sessions.push({ id: `x${i}`, label: `X${i}`, start: 1000 + i * 10, end: 1005 + i * 10, entriesAllowed: false }); })],
  ["window blank", set((s) => (s.executionWindows[0].label = ""))],
  ["window dup", set((s) => (s.executionWindows[1].id = "7 - 8am"))],
  ["window dup label", set((s) => (s.executionWindows[1].label = "7 - 8AM"))],
  ["window no session", set((s) => (s.executionWindows[0].sessionId = "x"))],
  ["window equal", set((s) => (s.executionWindows[0].end = s.executionWindows[0].start))],
  ["window outside", set((s) => (s.executionWindows[0].end = 700))],
  ["window overlap", set((s) => (s.executionWindows[1].start = 450))],
  ["news unknown", set((s) => (s.news.releases[0].key = "uk-cpi"))],
  ["news dup", set((s) => (s.news.releases[1].key = "us-cpi"))],
  ["news mode", set((s) => (s.news.releases[0].mode = "block"))],
  ["news minutes null", set((s) => (s.news.releases[3].minutes = null))],
  ["news minutes 1", set((s) => (s.news.releases[3].minutes = 1))],
  ["news minutes 240", set((s) => (s.news.releases[3].minutes = 240))],
  ["news minutes 241", set((s) => (s.news.releases[3].minutes = 241))],
  ["news minutes 2.5", set((s) => (s.news.releases[3].minutes = 2.5))],
  ["cancel -1", set((s) => (s.news.cancelPendingMinutesBefore = -1))],
  ["cancel 0", set((s) => (s.news.cancelPendingMinutesBefore = 0))],
  ["cancel 240", set((s) => (s.news.cancelPendingMinutesBefore = 240))],
  ["late from missing", set((s) => (s.news.lateRelease.fromSessionId = "x"))],
  ["late blocks missing", set((s) => (s.news.lateRelease.blocksSessionId = "x"))],
  ["late no entries", set((s) => (s.news.lateRelease.blocksSessionId = "lull"))],
  ["late first", set((s) => (s.news.lateRelease.blocksSessionId = "london"))],
  ["late off", set((s) => (s.news.lateRelease = null))],
];

describe("0016 settings_problem gives core settingsIssues' first problem, in its words", () => {
  it.each(CASES)("%s", async (_name, s) => {
    const core = settingsIssues(s)[0]?.message ?? null;
    const doc = JSON.stringify(s);
    const shape = await db.query<{ ok: boolean }>("select public.settings_shape_ok($1::jsonb) ok", [doc]);
    if (!shape.rows[0]!.ok) {
      // A shape the database calls a bad payload must be one core refuses too.
      expect(core, "core passed a shape SQL refuses").not.toBeNull();
      return;
    }
    const res = await db.query<{ p: string | null }>("select public.settings_problem($1::jsonb) p", [doc]);
    expect(res.rows[0]!.p).toBe(core);
  });
});

const I = INSTRUMENTS_TEMPLATE_LONDON_NY.map((i) => ({ id: i.id, ...instrumentPayload(i) }));
const iset = (f: (rows: Doc[]) => void) => {
  const rows = JSON.parse(JSON.stringify(I));
  f(rows);
  return rows;
};
const ICASES: [string, Doc[]][] = [
  ["template", I],
  ["twice", iset((r) => (r[1].symbol = "eurusd"))],
  ["symbol space", iset((r) => (r[1].symbol = "US 30"))],
  ["symbol long", iset((r) => (r[1].symbol = "X".repeat(21)))],
  ["symbol tab after", iset((r) => (r[1].symbol = "USDCAD\t"))],
  ["blank symbol", iset((r) => (r[1].symbol = " "))],
  ["label", iset((r) => (r[1].label = ""))],
  ["label nbsp", iset((r) => (r[1].label = " "))],
  ["pip size", iset((r) => (r[1].pipSize = 0))],
  ["pip size big", iset((r) => (r[1].pipSize = 1001))],
  ["pip value", iset((r) => (r[1].pipValue.amount = 0))],
  // V1.2 P0-2 to P0-4 (0030).
  ["a future in ticks", iset((r) => Object.assign(r[1], { assetClass: "future", unit: "contract", stepName: "tick", pipSize: 0.25, sizeStep: 1, minSize: 1, costs: { commissionPerUnit: 4.5, feePerTrade: 1, notionalPct: null } }))],
  ["a coin with % of notional", iset((r) => Object.assign(r[1], { assetClass: "crypto", unit: "coin", sizeStep: 0.00000001, minSize: 0.001, costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: 0.05 } }))],
  ["asset class", iset((r) => (r[1].assetClass = "bond"))],
  ["unit", iset((r) => (r[1].unit = "bar"))],
  ["step name", iset((r) => (r[1].stepName = "cent"))],
  ["currency lower case", iset((r) => (r[1].pipValue.currency = "usd"))],
  ["currency GBP", iset((r) => (r[1].pipValue.currency = "GBP"))],
  ["size step 0", iset((r) => (r[1].sizeStep = 0))],
  ["size step 9 decimals", iset((r) => (r[1].sizeStep = 0.000000001))],
  ["min below step", iset((r) => Object.assign(r[1], { sizeStep: 1, minSize: 0.5 }))],
  ["min off the step", iset((r) => Object.assign(r[1], { sizeStep: 1, minSize: 1.5 }))],
  ["min two steps", iset((r) => Object.assign(r[1], { sizeStep: 0.25, minSize: 0.5 }))],
  ["min on a tiny step", iset((r) => Object.assign(r[1], { sizeStep: 0.00000001, minSize: 0.001 }))],
  ["min with no step", iset((r) => { delete r[1].sizeStep; r[1].minSize = 0.005; })],
  ["commission 5 decimals", iset((r) => (r[1].costs.commissionPerUnit = 0.00001))],
  ["commission 4 decimals", iset((r) => (r[1].costs.commissionPerUnit = 0.0045))],
  ["fee negative", iset((r) => (r[1].costs.feePerTrade = -1))],
  ["fee 3 decimals", iset((r) => (r[1].costs.feePerTrade = 1.005))],
  ["notional 11%", iset((r) => (r[1].costs.notionalPct = 11))],
  ["bad unit and bad fee", iset((r) => Object.assign(r[1], { unit: "bar", costs: { feePerTrade: -1 } }))],
];
describe("0016 instrument_problem gives core instrumentIssues' first problem", () => {
  it.each(ICASES)("%s", async (_name, rows) => {
    const core = instrumentIssues(rows)[0]?.message ?? null;
    const res = await db.query<{ p: string | null }>("select public.instrument_problem($1::jsonb) p", [JSON.stringify(rows)]);
    expect(res.rows[0]!.p).toBe(core);
  });
});

describe("the real London/NY FX setup applies through apply_setup", () => {
  it("adds 3 models, the settings and 2 instruments, once", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    await db.query("insert into auth.users (id, email) values ($1, 'setup@example.invalid')", [id]);
    const claims = JSON.stringify({ sub: id, role: "authenticated" });
    const run = <R,>(text: string, params: unknown[] = []) =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)", [claims]);
        return tx.query<R>(text, params);
      });
    const payload = JSON.stringify(setupPayload("london-ny-fx"));
    await run("select public.apply_setup($1::jsonb)", [payload]);
    await run("select public.apply_setup($1::jsonb)", [payload]);
    const m = await run<{ n: number }>("select count(*)::int n from public.models");
    const s = await run<Record<string, unknown>>(
      "select rev, template_key, time_zone, anchor_zone, max_risk_pct::float max_risk_pct, jsonb_array_length(sessions) ns from public.trading_settings",
    );
    const i = await run<{ symbol: string; pip_value_kind: string; unit: string; step_name: string; size_step: number; pip_value_currency: string }>(
      "select symbol, pip_value_kind, unit, step_name, size_step::float size_step, pip_value_currency from public.instruments order by sort",
    );
    expect(m.rows[0]!.n).toBe(3);
    expect(s.rows[0]).toMatchObject({ rev: 1, template_key: "london-ny-fx", time_zone: "Europe/London", anchor_zone: "America/New_York", max_risk_pct: 1, ns: 5 });
    expect(i.rows).toEqual([
      { symbol: "EURUSD", pip_value_kind: "fixed", unit: "lot", step_name: "pip", size_step: 0.01, pip_value_currency: "USD" },
      { symbol: "USDCAD", pip_value_kind: "quoteDivided", unit: "lot", step_name: "pip", size_step: 0.01, pip_value_currency: "USD" },
    ]);
  });
});
