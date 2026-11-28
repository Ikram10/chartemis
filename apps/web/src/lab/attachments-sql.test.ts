import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { attachmentOwnerProblem } from "@chartemis/core";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Migration 0025 (attachments) on PGlite with Supabase's auth and Storage stubbed: attachments_rls.sql
 * ends in ALL_CHECKS_PASSED, and core's owner check says what 0025's helper says.
 */
const ROOT = fileURLToPath(new URL("../../../../supabase/", import.meta.url));
const MIGRATIONS = path.join(ROOT, "migrations");
const STUBS = readFileSync(fileURLToPath(new URL("./notebook-sql.test.ts", import.meta.url)), "utf8").replace(/\r\n/g, "\n").split("const STUBS = `")[1]!.split("`;\n")[0]!;

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort()) await db.exec(readFileSync(path.join(MIGRATIONS, f), "utf8"));
}, 120_000);

describe("attachments_rls.sql", () => {
  it("ends in ALL_CHECKS_PASSED", async () => {
    await expect(db.exec(readFileSync(path.join(ROOT, "tests", "attachments_rls.sql"), "utf8"))).rejects.toThrow(/^ALL_CHECKS_PASSED$/);
  }, 60_000);
  it("notebook_rls.sql still passes with 0025", async () => {
    await expect(db.exec(readFileSync(path.join(ROOT, "tests", "notebook_rls.sql"), "utf8"))).rejects.toThrow(/^ALL_CHECKS_PASSED$/);
  }, 60_000);
});

const ID = "00000000-0000-4000-8000-000000000001";
const OWNERS: [string, unknown][] = [
  ["trade", { kind: "trade", id: ID }],
  ["note", { kind: "note", id: ID }],
  ["day", { kind: "day", id: "2026-11-19" }],
  ["null", null],
  ["array", []],
  ["no kind", { id: ID }],
  ["other kind", { kind: "model", id: ID }],
  ["number id", { kind: "trade", id: 3 }],
  ["bad uuid", { kind: "trade", id: "x" }],
  ["day as uuid", { kind: "day", id: ID }],
  ["trade as day", { kind: "trade", id: "2026-11-19" }],
];

describe("core attachmentOwnerProblem says what 0025's attachment_owner_problem says", () => {
  it.each(OWNERS)("%s", async (_name, owner) => {
    const sql = await db.query<{ p: string | null }>("select public.attachment_owner_problem($1::jsonb) as p", [JSON.stringify(owner)]);
    expect(attachmentOwnerProblem(owner)).toBe(sql.rows[0]!.p);
  });
});
