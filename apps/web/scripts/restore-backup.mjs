/**
 * Loads Chartemis backups (Settings → Backup) into an empty database: `pnpm restore <folder or zips>`.
 * docs/backup.md has the steps. It asks for the addresses and keys and never writes them down, refuses a
 * database that already has a journal, and puts every row in one transaction: all of it, or nothing.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { findUser, readBackups, refuseIfUsed, RestoreError, restorePictures, restoreRows, sameProject } from "./restore.mjs";

function zipsIn(args) {
  const files = args.flatMap((a) => (statSync(a).isDirectory() ? readdirSync(a).filter((f) => /^chartemis-backup.*\.zip$/i.test(f)).map((f) => path.join(a, f)) : [a]));
  return files.map((f) => new Uint8Array(readFileSync(f)));
}

async function main(args) {
  if (!args.length) throw new RestoreError("Name the folder with your backups: pnpm restore C:\\Backups");
  const backup = readBackups(zipsIn(args));
  const count = (name) => backup.tables.find((t) => t.name === name)?.rows ?? 0;
  console.log(`Newest backup: ${backup.takenAt}. ${count("trades")} trades, ${count("trade_reviews")} grades, ${count("notes")} notes, ${backup.pictures.length} screenshots.`);
  if (backup.missing.length) console.log(`Not in any of these files: ${backup.missing.length} screenshots (${backup.missing.slice(0, 5).join(", ")}${backup.missing.length > 5 ? ", …" : ""}). Add your earlier backups if you have them.`);
  // Secrets aren't shown as you paste them, so they don't stay in the terminal.
  let hidden = false;
  const output = new Writable({ write: (chunk, encoding, done) => (hidden ? done() : process.stdout.write(chunk, encoding, () => done())) });
  const ask = createInterface({ input: process.stdin, output, terminal: true });
  const secret = async (question) => {
    process.stdout.write(`${question} (it stays hidden): `);
    hidden = true;
    const answer = await ask.question("");
    hidden = false;
    process.stdout.write("\n");
    return answer.trim();
  };
  try {
    const database = await secret("Database connection string of the EMPTY project");
    const url = (await ask.question("Project address (https://….supabase.co): ")).trim();
    const key = await secret("Secret key of that project");
    const project = sameProject(database, url);
    const email = await ask.question("The email you sign in with: ");
    const { default: postgres } = await import("postgres");
    const sql = postgres(database, { ssl: "require", max: 1, prepare: false, onnotice: () => {} });
    try {
      const run = (tx) => (text, args = []) => tx.unsafe(text, args);
      const userId = await findUser(run(sql), email);
      await refuseIfUsed(run(sql), userId);
      if ((await ask.question(`Restore into project ${project}? Type restore to go ahead: `)).trim() !== "restore") return console.log("Stopped. Nothing was changed.");
      await restorePictures(backup, userId, { url, key });
      const done = await sql.begin((tx) => restoreRows(run(tx), backup, userId));
      console.log(`Done. ${done.reduce((n, t) => n + t.rows, 0)} rows and ${backup.pictures.length} screenshots are back, and every row matches the backup.`);
    } finally {
      await sql.end();
    }
  } finally {
    ask.close();
  }
}

main(process.argv.slice(2)).catch((e) => {
  // Never the raw error: it can carry the connection string.
  console.error(e instanceof RestoreError ? e.message : `The restore failed and no rows were changed (${e?.code ?? e?.name ?? "error"}). Check the addresses and keys, then try again.`);
  process.exitCode = 1;
});
