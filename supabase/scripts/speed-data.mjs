/**
 * The sample trades that time the real pages (readiness plan 3.3), on STAGING only:
 *
 *   node supabase/scripts/speed-data.mjs add
 *   node supabase/scripts/speed-data.mjs remove
 *
 * It names the staging project itself, whatever this folder is linked to, and the CLI still asks before it
 * runs. The two SQL files refuse to run any other way.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STAGING = "yokatzhdpnitpztameqq";
const action = process.argv[2];
if (process.argv.length !== 3 || !["add", "remove"].includes(action)) {
  console.error("Use: node supabase/scripts/speed-data.mjs add   (or remove)");
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), "speed-data-"));
try {
  const file = path.join(dir, "run.sql");
  writeFileSync(file, `set chartemis.speed_data = 'staging';\n${readFileSync(path.join(here, `speed_data_${action}.sql`), "utf8")}`);
  const run = spawnSync(`pnpm exec supabase db query --remote=${STAGING} -f "${file}"`, { cwd: path.join(here, "../.."), stdio: "inherit", shell: true });
  process.exitCode = run.status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
