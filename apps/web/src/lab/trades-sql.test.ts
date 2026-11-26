import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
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
  for (const file of ["trades_rls.sql", "models_rls.sql", "settings_rls.sql", "accounts_rls.sql"]) {
    it(`${file} ends in ALL_CHECKS_PASSED`, async () => {
      const check = readFileSync(path.join(ROOT, "tests", file), "utf8");
      await expect(db.exec(check)).rejects.toThrow(/^ALL_CHECKS_PASSED$/);
    }, 60_000);
  }
});
