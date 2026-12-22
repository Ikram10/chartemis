import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import type { Page } from "@playwright/test";
import { findUser, readBackups, restorePictures, restoreRows, sameProject } from "../../scripts/restore.mjs";
import { BACKUP_TABLES, NOT_BACKED_UP } from "../../src/lib/backup/format";
import { createDatabase } from "./database";
import { expect, test, USERS, type World } from "./fixtures";
import { tradeId } from "./seed";
import { ENDPOINT, SECRET_KEY } from "./server";

/** Readiness plan 2.1: download backups through Settings, load them into an empty database, compare every row. */
const NEW_ID = "00000000-0000-4000-8000-0000000000aa";
const user = USERS.trader;
const names = Object.keys(BACKUP_TABLES);

const rowsOf = async (db: PGlite, table: string, id: string) =>
  (await db.query<{ v: string }>(`select to_jsonb(t)::text v from public.${table} t where user_id = $1 order by 1`, [id])).rows.map((r) => r.v.replaceAll(id, user.id)).sort();

const runOn = (tx: Pick<PGlite, "query">) => async (sql: string, args: unknown[] = []) => (await tx.query<Record<string, unknown>>(sql, args)).rows;

async function screenshot(world: World, n: number, trade: number) {
  const id = `00000000-0000-4000-a000-00000000000${n}`, path = `${user.id}/${id}.png`, bytes = Buffer.from(`picture ${n} `.repeat(500));
  const res = await fetch(`${ENDPOINT}/storage/v1/object/attachments/${path}`, { method: "POST", body: bytes, headers: { Authorization: `Bearer ${SECRET_KEY}`, "Content-Type": "image/png" } });
  expect(res.ok).toBe(true);
  await world.sql("insert into attachments (id, user_id, trade_id, path, mime, size_bytes) values ($1, $2, $3, $4, 'image/png', $5)", [id, user.id, tradeId(user, trade), path, bytes.length]);
  return bytes;
}

async function download(page: Page, keep = true) {
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const got = await file;
  expect(got.suggestedFilename()).toMatch(/^chartemis-backup-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/);
  if (keep) {
    await page.getByRole("button", { name: "It's saved" }).click();
    await expect(page.getByText("Noted. Keep the file somewhere safe.")).toBeVisible();
  }
  return new Uint8Array(readFileSync(await got.path()));
}

/** A row in every table the seed leaves empty, so each one is proved. */
async function fillEveryTable(world: World) {
  const { live, replay } = world.trader, t = tradeId(user, 9);
  await world.db.exec("set session_replication_role = replica");
  const add = (sql: string, args: unknown[] = [user.id]) => world.sql(sql, args);
  await add("insert into account_blueprints (id, user_id, name, category, currency, size, breakeven_r, rules) values (gen_random_uuid(), $1, 'Mine', 'personal', 'USD', 25000.5, 0.1, '{}')");
  await add("insert into prop_transactions (user_id, account_id, kind, amount, occurred_on) values ($1, $2, 'fee', 155.25, '2026-01-05')", [user.id, live]);
  await add("insert into saved_views (id, user_id, screen, name, query) values (gen_random_uuid(), $1, 'trades', 'Longs é €', 'side=long')");
  await add("insert into daily_entries (user_id, day, plan, note, mood) values ($1, '2026-01-05', E'Wait.\\nThen \"act\"', 'null', 7) on conflict do nothing");
  await add("insert into weekly_reviews (id, user_id, week_start, keep_line) values (gen_random_uuid(), $1, '2026-01-05', 'Patience') on conflict do nothing");
  await add("insert into recap_views (user_id, kind, period_start) values ($1, 'weekly', '2026-01-05') on conflict do nothing");
  await add("insert into templates (id, user_id, name, kind, body) values (gen_random_uuid(), $1, 'Mine', 'note', 'Line')");
  await add("insert into grading_drafts (user_id, trade_id, body, rev) values ($1, $2, '{\"a\": 1.10}', nextval('grading_draft_rev')) on conflict do nothing", [user.id, t]);
  await add("insert into tag_models (user_id, tag_id, model_id) select $1::uuid, (select id from tags where user_id = $1::uuid limit 1), (select id from models where user_id = $1::uuid limit 1) on conflict do nothing");
  await add("insert into tag_category_models (user_id, category_id, model_id) select $1::uuid, (select id from tag_categories where user_id = $1::uuid limit 1), (select id from models where user_id = $1::uuid limit 1) on conflict do nothing");
  const [s] = await add("insert into backtest_sessions (id, user_id, account_id, model_id, name, studied_on, range_from, range_to) select gen_random_uuid(), $1::uuid, $2::uuid, id, 'Backed up', '2026-02-01', '2026-01-05', '2026-01-30' from models where user_id = $1 limit 1 returning id", [user.id, replay]) as { id: string }[];
  await add("insert into backtest_bookmarks (session_id, user_id, body, rev) values ($1, $2, '{\"note\": \"x\"}', 1)", [s!.id, user.id]);
  await add("insert into imports (id, user_id, account_id, source, file_name, trades_added, closes_added, skipped, blocked, restore) values (gen_random_uuid(), $1::uuid, $2, 'ctrader', 'a.csv', 1, 1, 0, 0, jsonb_build_array(jsonb_build_object('was', $1::uuid::text)))", [user.id, live]);
  await add("insert into notes (id, user_id, folder_id, title, body, body_text) select gen_random_uuid(), $1::uuid, id, 'Kept', '{\"type\": \"doc\"}', 'Kept text' from note_folders where user_id = $1 and kind = 'free'");
  // Figures the database worked out itself, with more digits than a browser number holds.
  await world.sql("update trades set r = 1::numeric / 3, session = null where id = $1", [t]);
  await world.db.exec("set session_replication_role = default");
}

test("every table with your rows is in a backup, in an order that loads", async ({ world }) => {
  const all = await world.sql<{ t: string }>("select relname::text t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
  expect([...names, ...NOT_BACKED_UP].sort()).toEqual(all.map((r) => r.t).sort());
  const links = await world.sql<{ t: string; r: string }>(
    "select c.relname::text t, p.relname::text r from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid where k.contype = 'f' and c.relnamespace = 'public'::regnamespace and p.relnamespace = 'public'::regnamespace and k.conrelid <> k.confrelid",
  );
  for (const { t, r } of links.filter((l) => names.includes(l.t))) expect(names.indexOf(r), `${r} loads before ${t}`).toBeLessThan(names.indexOf(t));
});

test("two weekly backups restore every trade, grade, note and screenshot to a new database", async ({ signIn, world }) => {
  test.setTimeout(120_000);
  await fillEveryTable(world);
  const pictures = [await screenshot(world, 1, 9)];
  const page = await signIn("trader");
  await page.goto("/");
  await expect(page.getByRole("main")).toContainText("No backup yet");
  await page.getByRole("link", { name: "Back up your journal" }).click();
  // A download you cancelled or lost isn't counted: the next file has its screenshots again.
  await download(page, false);
  await page.reload();
  await expect(page.getByRole("main")).toContainText("No backup yet.");
  const first = await download(page);
  await expect(page.getByRole("status", { name: "Progress" })).toContainText("with 1 screenshot.");
  await expect(page.getByRole("main")).toContainText("Last backup:");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Back up your journal" })).toHaveCount(0);

  // A week later: one more screenshot, and a trade changed.
  pictures.push(await screenshot(world, 2, 10));
  await world.sql("update notes set title = 'Kept later' where user_id = $1 and title = 'Kept'", [user.id]);
  await page.goto("/settings/backup");
  const second = await download(page);
  await expect(page.getByRole("status", { name: "Progress" })).toContainText("Your earlier backups hold 1 more.");

  expect(readBackups([second]).missing).toHaveLength(1);
  const backup = readBackups([second, first]);
  expect(backup.missing).toEqual([]);
  expect(backup.pictures).toHaveLength(2);

  const fresh = await createDatabase();
  try {
    const run = runOn(fresh);
    await expect(findUser(run, user.email)).rejects.toThrow("Sign in to the app once");
    await fresh.query("insert into auth.users values ($1, $2)", [NEW_ID, user.email]);
    expect(await findUser(run, " TRADER@example.invalid ")).toBe(NEW_ID);
    // A first visit has already made its own account types and folders.
    await fresh.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: NEW_ID })]);
      for (const fn of ["seed_account_types", "ensure_user_defaults", "ensure_progress_rules", "ensure_notebook"]) await tx.query(`select public.${fn}()`);
    });
    await fresh.transaction((tx) => restoreRows(runOn(tx as unknown as PGlite), backup, NEW_ID));
    for (const table of names) {
      const had = await rowsOf(world.db, table, user.id);
      expect(had.length, `${table} is proved by at least one row`).toBeGreaterThan(0);
      expect(await rowsOf(fresh, table, NEW_ID), table).toEqual(had);
    }
    const off = await fresh.query("select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'");
    expect(off.rows).toEqual([]);
    // Counters go on from the restored rows.
    const [seq] = (await fresh.query<{ ok: boolean }>("select nextval(pg_get_serial_sequence('public.imports', 'seq')) > max(seq) ok from imports")).rows;
    expect(seq!.ok).toBe(true);
    // A second restore would mix two journals.
    await expect(fresh.transaction((tx) => restoreRows(runOn(tx as unknown as PGlite), backup, NEW_ID))).rejects.toThrow("already has a journal");
  } finally {
    await fresh.close();
  }

  await restorePictures(backup, NEW_ID, { url: `${ENDPOINT}/`, key: SECRET_KEY });
  const stored = await world.sql<{ name: string; size: number }>("select name, (metadata ->> 'size')::int size from storage.objects where name like $1 order by name", [`${NEW_ID}/%`]);
  expect(stored.map((s) => s.size)).toEqual(pictures.map((p) => p.length));
  await expect(restorePictures(backup, NEW_ID, { url: ENDPOINT, key: "wrong" })).rejects.toThrow("didn't upload");
  world.takeErrors();
});

test("a backup that can't be read in full downloads nothing and says so", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/settings/backup");
  await expect(page.getByRole("button", { name: "Download backup" })).toBeEnabled();
  const restore = world.failReads((r) => r.startsWith("GET trade_reviews"));
  let downloads = 0;
  page.on("download", () => downloads++);
  await page.getByRole("button", { name: "Download backup" }).click();
  await expect(page.getByText("no file was downloaded")).toBeVisible();
  restore();
  expect(downloads).toBe(0);
  world.takeErrors();
});

test("a save while the backup is reading starts it again, and a second one stops it", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/settings/backup");
  let changes = 0;
  // The trade changes after its first reading, every time: the row count never moves.
  const restore = world.failReads((r) => {
    if (r.startsWith("GET trade_legs?select=*")) {
      changes++;
      void world.sql("update trades set updated_at = clock_timestamp() where id = $1", [tradeId(user, 8)]);
    }
    return false;
  });
  await page.getByRole("button", { name: "Download backup" }).click();
  await expect(page.getByText("Something was saved while the backup was being made.")).toBeVisible();
  restore();
  expect(changes).toBeGreaterThanOrEqual(2);
});

test("the database and the address must be one project", () => {
  const db = "postgresql://postgres.abc123:pw@aws-0-eu-west-2.pooler.supabase.com:5432/postgres";
  expect(sameProject(db, "https://abc123.supabase.co")).toBe("abc123");
  expect(sameProject("postgresql://postgres:pw@db.abc123.supabase.co:5432/postgres", "https://abc123.supabase.co/")).toBe("abc123");
  expect(() => sameProject(db, "https://other99.supabase.co")).toThrow("different projects");
  expect(() => sameProject(db, "abc123")).toThrow("couldn't be read");
});

test("a damaged file is refused", () => {
  expect(() => readBackups([new Uint8Array([1, 2, 3])])).toThrow("isn't a complete zip");
  expect(() => readBackups([])).toThrow("No backup files");

});
