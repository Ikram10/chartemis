import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { folderNameProblem, NOTE_PROBLEMS, noteBodyProblem, noteSearchText, noteTitleProblem, templateProblem } from "@chartemis/core";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Migration 0024 (the Notebook) on PGlite with Supabase's auth schema and roles stubbed: notebook_rls.sql
 * ends in ALL_CHECKS_PASSED, and core's notebook checks say what 0024's helpers say.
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

describe("notebook_rls.sql", () => {
  it("ends in ALL_CHECKS_PASSED", async () => {
    await expect(db.exec(readFileSync(path.join(ROOT, "tests", "notebook_rls.sql"), "utf8"))).rejects.toThrow(/^ALL_CHECKS_PASSED$/);
  }, 60_000);
});

const p = (text: string, marks?: unknown[]) => ({ type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] });
const doc = (...content: unknown[]) => ({ type: "doc", content });
let deep: unknown = p("x");
for (let i = 0; i < 40; i++) deep = { type: "blockquote", content: [deep] };
let shallow: unknown = p("x");
for (let i = 0; i < 37; i++) shallow = { type: "blockquote", content: [shallow] };

const BODIES: [string, unknown][] = [
  ["empty", { type: "doc", content: [{ type: "paragraph" }] }],
  ["rich", doc({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "L" }] }, p("a", [{ type: "bold" }, { type: "link", attrs: { href: "https://x.test" } }]), { type: "orderedList", attrs: { start: 1, type: null }, content: [{ type: "listItem", content: [p("b")] }] }, { type: "horizontalRule" })],
  ["string", "doc"],
  ["array", []],
  ["paragraph", p("x")],
  ["no type", { content: [] }],
  ["image", doc({ type: "image" })],
  ["text without text", doc({ type: "paragraph", content: [{ type: "text" }] })],
  ["text as number", doc({ type: "paragraph", content: [{ type: "text", text: 3 }] })],
  ["a string node", doc("text")],
  ["unknown mark", doc(p("x", [{ type: "textStyle" }]))],
  ["marks object", doc({ type: "paragraph", content: [{ type: "text", text: "x", marks: {} }] })],
  ["mark not object", doc(p("x", ["bold"]))],
  ["script link", doc(p("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))],
  ["link no href", doc(p("x", [{ type: "link" }]))],
  ["link upper case", doc(p("x", [{ type: "link", attrs: { href: "HTTPS://x.test" } }]))],
  ["type beats link", doc(p("x", [{ type: "link", attrs: { href: "ftp://x" } }]), { type: "image" })],
  ["text at the cap", doc(p("é".repeat(100_000)))],
  ["text over the cap", doc(p("é".repeat(100_001)))],
  ["39 deep", doc(shallow)],
  ["too deep", doc(deep)],
  ["too many nodes", doc(...Array.from({ length: 20_000 }, () => ({ type: "horizontalRule" })))],
  ["nodes at the cap", doc(...Array.from({ length: 19_999 }, () => ({ type: "horizontalRule" })))],
  ["empty text", doc({ type: "paragraph", content: [{ type: "text", text: "" }] })],
  ["doc inside", doc({ type: "paragraph", content: [{ type: "doc" }] })],
  ["content on text", doc({ type: "paragraph", content: [{ type: "text", text: "x", content: [] }] })],
  ["content on a rule", doc({ type: "horizontalRule", content: [] })],
];

describe("core noteBodyProblem says what 0024's note_body_problem says", () => {
  it.each(BODIES)("%s", async (_name, body) => {
    const sql = await db.query<{ p: string | null }>("select public.note_body_problem($1::jsonb) as p", [JSON.stringify(body)]);
    expect(noteBodyProblem(body)).toBe(sql.rows[0]!.p);
  });
  it("covers every problem", () => {
    const seen = new Set(BODIES.map(([, b]) => noteBodyProblem(b)));
    for (const m of [NOTE_PROBLEMS.notDoc, NOTE_PROBLEMS.tooLong, NOTE_PROBLEMS.type, NOTE_PROBLEMS.link, null]) expect(seen.has(m)).toBe(true);
  });
});

const SEARCH: [string, unknown][] = [
  ["empty", { type: "doc", content: [{ type: "paragraph" }] }],
  ["blocks in order", doc(p("first"), { type: "bulletList", content: [{ type: "listItem", content: [p("second")] }, { type: "listItem", content: [p("third")] }] }, p("fourth"))],
  ["a bold half-word stays one word", doc({ type: "paragraph", content: [{ type: "text", text: "Wai" }, { type: "text", text: "ted", marks: [{ type: "bold" }] }] })],
  ["a line break is a space", doc({ type: "paragraph", content: [{ type: "text", text: "a" }, { type: "hardBreak" }, { type: "text", text: "b" }] })],
  ["quotes and code", doc({ type: "blockquote", content: [p("q"), p("r")] }, { type: "codeBlock", content: [{ type: "text", text: "1.0842" }] }, { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "H" }] })],
  ["twelve blocks (array order, not text order)", doc(...Array.from({ length: 12 }, (_, i) => p(`b${i}`)))],
];

describe("core noteSearchText says what 0024's note_body_text stores", () => {
  it.each(SEARCH)("%s", async (_name, body) => {
    const sql = await db.query<{ t: string }>("select public.note_body_text($1::jsonb) as t", [JSON.stringify(body)]);
    expect(noteSearchText(body as never)).toBe(sql.rows[0]!.t);
  });
  it("keeps document order", () => {
    expect(noteSearchText(SEARCH[1]![1] as never)).toBe("first second third fourth");
    expect(noteSearchText(SEARCH[2]![1] as never)).toBe("Waited");
  });
});

describe("titles, folder names and templates", () => {
  it.each(["", "Lessons", "a\nb", "a\u2028b", "x".repeat(200), "x".repeat(201)])("title %j", async (t) => {
    const sql = await db.query<{ p: string | null }>("select public.note_title_problem($1) as p", [t]);
    expect(noteTitleProblem(t)).toBe(sql.rows[0]!.p);
  });
  it.each(["", "  ", "Ideas", "My\nnotes", "x".repeat(60), "x".repeat(61), "\u00a0"])("folder %j", async (n) => {
    const sql = await db.query<{ p: string | null }>("select public.folder_name_problem($1) as p", [n]);
    expect(folderNameProblem(n)).toBe(sql.rows[0]!.p);
  });
  it.each([["", ""], ["T", "x".repeat(20_000)], ["T", "x".repeat(20_001)], ["a\rb", ""], ["x".repeat(81), ""]])("template %j %#", async (name, body) => {
    const sql = await db.query<{ p: string | null }>("select public.template_problem($1, $2) as p", [name, body]);
    expect(templateProblem({ name, body })).toBe(sql.rows[0]!.p);
  });
});
