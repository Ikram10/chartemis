/** What a restore does, apart from asking questions (restore-backup.mjs): tested in e2e/real-db/backup.spec.ts. */
import { strFromU8, unzipSync } from "fflate";

export class RestoreError extends Error {}

const ident = (name) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new RestoreError(`"${name}" isn't a table or column name.`);
  return `"${name}"`;
};

/** Zip files (bytes), in any order → the newest backup's rows, and every screenshot in all of them. */
export function readBackups(zips) {
  const read = zips.map((bytes) => {
    let files;
    try {
      files = unzipSync(bytes);
    } catch {
      throw new RestoreError("One of the files isn't a complete zip.");
    }
    if (!files["manifest.json"]) throw new RestoreError("One of the files isn't a Chartemis backup.");
    const manifest = JSON.parse(strFromU8(files["manifest.json"]));
    if (manifest.app !== "chartemis") throw new RestoreError("One of the files isn't a Chartemis backup.");
    if (manifest.format !== 1) throw new RestoreError("One of the backups is from a newer version. Use the restore script of that version.");
    return { manifest, files };
  });
  if (!read.length) throw new RestoreError("No backup files were given.");
  read.sort((a, b) => a.manifest.takenAt.localeCompare(b.manifest.takenAt));
  const { manifest, files } = read.at(-1);
  if (read.some((b) => b.manifest.userId !== manifest.userId)) throw new RestoreError("These backups belong to different people.");
  const tables = manifest.tables.map((t) => ({
    name: t.name,
    rows: t.rows,
    pages: t.files.map((f) => {
      if (!files[f]) throw new RestoreError(`The newest backup is missing ${f}.`);
      return strFromU8(files[f]);
    }),
  }));
  const listed = (tables.find((t) => t.name === "attachments")?.pages ?? []).flatMap((p) => JSON.parse(p));
  const pictures = [], missing = [];
  for (const a of listed) {
    const name = `screenshots/${a.path.split("/").pop()}`;
    const from = read.find((b) => b.files[name]);
    if (from) pictures.push({ path: a.path, mime: a.mime, bytes: from.files[name] });
    else missing.push(a.path.split("/").pop());
  }
  return { takenAt: manifest.takenAt, userId: manifest.userId, tables, pictures, missing };
}

/** The project a database and an address belong to must be the same, or the screenshots would go to the wrong one. */
export function sameProject(database, address) {
  let db, site;
  try {
    db = new URL(database);
    site = new URL(address);
  } catch {
    throw new RestoreError("The connection string or the project address couldn't be read. Copy both again.");
  }
  const ref = site.hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1];
  if (!ref || site.protocol !== "https:") throw new RestoreError("The project address looks like https://abcdefgh.supabase.co.");
  if (db.hostname !== `db.${ref}.supabase.co` && !decodeURIComponent(db.username).endsWith(`.${ref}`))
    throw new RestoreError("The connection string and the project address are for different projects. Nothing was changed.");
  return ref;
}

/** The person signing in to the new database, who must have signed in there once. */
export async function findUser(run, email) {
  const [user] = await run("select id::text as id from auth.users where lower(email) = lower($1)", [email.trim()]);
  if (!user) throw new RestoreError("Nobody with that email has signed in to this database. Sign in to the app once, then run this again.");
  return user.id;
}

/** What a first visit makes by itself is replaced; anything you made yourself stops the restore. */
const YOURS = ["accounts", "models", "trades", "notes", "daily_entries", "backtest_sessions", "imports", "weekly_reviews"];

export async function refuseIfUsed(run, userId) {
  for (const table of YOURS) {
    const [{ n }] = await run(`select count(*)::int as n from public.${ident(table)} where user_id = $1`, [userId]);
    if (n > 0) throw new RestoreError(`This database already has a journal (${n} in ${table}). A restore only goes into an empty one, so nothing was changed.`);
  }
}

/** Every row, exactly as backed up. `run` must be inside one transaction, as the database's owner. */
export async function restoreRows(run, backup, userId) {
  await refuseIfUsed(run, userId);
  const columns = new Map();
  for (const t of backup.tables) {
    const found = await run("select attname::text as name, attgenerated <> '' as generated from pg_attribute where attrelid = to_regclass($1) and attnum > 0 and not attisdropped", [`public.${ident(t.name)}`]);
    if (!found.length) throw new RestoreError(`This database has no ${t.name} table. Run the migrations first.`);
    columns.set(t.name, new Map(found.map((c) => [c.name, c.generated])));
  }
  // The guards that watch edits (archived accounts, first-saved times) would refuse history. Links between rows are still checked.
  for (const t of backup.tables) await run(`alter table public.${ident(t.name)} disable trigger user`);
  for (const t of [...backup.tables].reverse()) await run(`delete from public.${ident(t.name)} where user_id = $1`, [userId]);
  for (const t of backup.tables) {
    const table = `public.${ident(t.name)}`;
    for (const page of t.pages) {
      // Your id differs in a new database; it is in every row, file path and saved undo.
      const json = page.replaceAll(backup.userId, userId);
      const names = Object.keys(JSON.parse(json)[0]);
      const unknown = names.find((n) => !columns.get(t.name).has(n));
      if (unknown) throw new RestoreError(`This database has no ${t.name}.${unknown} column. Run the migrations first.`);
      const list = names.filter((n) => !columns.get(t.name).get(n)).map(ident).join(", ");
      const rows = `select ${list} from json_populate_recordset(null::${table}, $1::text::json)`;
      await run(`insert into ${table} (${list}) overriding system value ${rows}`, [json]);
      const [{ n }] = await run(`select count(*)::int as n from (${rows} except select ${list} from ${table} where user_id = $2) lost`, [json, userId]);
      if (n > 0) throw new RestoreError(`${n} rows of ${t.name} didn't come back exactly, so nothing was restored.`);
    }
    const [{ n }] = await run(`select count(*)::int as n from ${table} where user_id = $1`, [userId]);
    if (n !== t.rows) throw new RestoreError(`${t.name} has ${n} rows, not ${t.rows}, so nothing was restored.`);
  }
  // Counters carry on after the highest number restored.
  await run("select setval(pg_get_serial_sequence('public.imports', 'seq'), greatest((select max(seq) from public.imports), 1))");
  await run("select setval('public.grading_draft_rev', greatest((select max(rev) from public.grading_drafts), (select last_value from public.grading_draft_rev)))");
  for (const t of backup.tables) await run(`alter table public.${ident(t.name)} enable trigger user`);
  return backup.tables.map((t) => ({ table: t.name, rows: t.rows }));
}

/** Screenshots go into the private bucket under your new id. Safe to repeat: a file already there is replaced. */
export async function restorePictures(backup, userId, { url, key }) {
  for (const p of backup.pictures) {
    const res = await fetch(`${url.replace(/\/+$/, "")}/storage/v1/object/attachments/${p.path.replaceAll(backup.userId, userId)}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": p.mime, "x-upsert": "true" },
      body: p.bytes,
    });
    if (!res.ok) throw new RestoreError(`A screenshot didn't upload (${res.status}). Check the project address and the secret key, then run this again.`);
  }
}
