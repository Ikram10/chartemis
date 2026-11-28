import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { blueprintProblems, SYSTEM_BLUEPRINTS, type BlueprintRules } from "@chartemis/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rulesToForm } from "../lib/accounts/blueprint-form";
import { blueprintRulesColumns } from "../lib/accounts/mapping";

/**
 * 0017 mirrors core's blueprint checks in SQL (`blueprint_rules_problem`): each case must give core
 * `blueprintProblems`' first problem, in the same words, so a refusal reads the same wherever it comes from.
 */
const MIGRATIONS = fileURLToPath(new URL("../../../../supabase/migrations/", import.meta.url));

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

const daily = (patch: Partial<NonNullable<BlueprintRules["dailyLoss"]>> = {}): BlueprintRules => ({
  dailyLoss: { limit: { kind: "pct", pct: 5 }, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "Europe/Prague", ...patch },
});
const max = (patch: Partial<NonNullable<BlueprintRules["maxLoss"]>> = {}): BlueprintRules => ({ maxLoss: { limit: { kind: "pct", pct: 10 }, kind: "static", ...patch } });

const CASES: [string, BlueprintRules, number][] = [
  ...SYSTEM_BLUEPRINTS.map((b): [string, BlueprintRules, number] => [b.key, b.rules, 100_000]),
  ["daily 0%", daily({ limit: { kind: "pct", pct: 0 } }), 100_000],
  ["daily 100.01%", daily({ limit: { kind: "pct", pct: 100.01 } }), 100_000],
  ["daily 5.555%", daily({ limit: { kind: "pct", pct: 5.555 } }), 100_000],
  ["daily $ = size", daily({ limit: { kind: "amount", amount: 100_000 } }), 100_000],
  ["daily $ > size", daily({ limit: { kind: "amount", amount: 100_000.01 } }), 100_000],
  ["daily $ too large", daily({ limit: { kind: "amount", amount: 1e13 } }), 1e14],
  ["daily $ 3 decimals", daily({ limit: { kind: "amount", amount: 10.005 } }), 100_000],
  ["daily basis", daily({ basis: "midnight" as never }), 100_000],
  ["daily reset blank", daily({ resetTime: "" }), 100_000],
  ["daily reset 24:00", daily({ resetTime: "24:00" }), 100_000],
  ["daily zone", daily({ resetZone: "Mars/Base" }), 100_000],
  ["daily zone posix", daily({ resetZone: "posix/Europe/Prague" }), 100_000],
  ["max $ > size", max({ limit: { kind: "amount", amount: 10_001 } }), 10_000],
  ["max trailing, no base", max({ kind: "trailing" }), 100_000],
  ["max trailing, bad base", max({ kind: "trailing", trailingBase: "lowest" as never }), 100_000],
  ["max kind", max({ kind: "floating" as never }), 100_000],
  ["target 0", { profitTarget: { kind: "pct", pct: 0 } }, 100_000],
  ["target $ > size (allowed)", { profitTarget: { kind: "amount", amount: 200_000 } }, 100_000],
  ["weekly 101%", { weeklyTarget: { kind: "pct", pct: 101 } }, 100_000],
  ["monthly $ decimals", { monthlyTarget: { kind: "amount", amount: 1.234 } }, 100_000],
  ["days 1.5", { minTradingDays: 1.5 }, 100_000],
  ["days 1", { minTradingDays: 1 }, 100_000],
  ["daily and max both bad", { ...daily({ resetZone: "Nowhere" }), ...max({ kind: "trailing" }) }, 100_000],
];

describe("0017 blueprint_rules_problem gives core blueprintProblems' first problem, in its words", () => {
  it.each(CASES)("%s", async (_name, rules, size) => {
    const columns = blueprintRulesColumns(rulesToForm(rules));
    const { rows } = await db.query<{ p: string | null }>("select public.blueprint_rules_problem($1::jsonb, $2::numeric) as p", [JSON.stringify(columns), size]);
    expect(rows[0]!.p).toBe(blueprintProblems(rules, size)[0] ?? null);
  });
});
