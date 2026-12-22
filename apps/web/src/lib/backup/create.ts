import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { BACKUP_FORMAT, BACKUP_TABLES, type BackupManifest } from "./format";

/** Where a backup reads from: your own rows and files, as the signed-in user. */
export interface BackupSource {
  readonly userId: string;
  /** Up to 1,000 rows from `offset`, exactly as sent, and how many there are in all. */
  readonly page: (table: string, order: string, offset: number) => Promise<{ readonly text: string; readonly total: number }>;
  readonly count: (table: string) => Promise<number>;
  /** A screenshot's bytes; null when storage no longer has it. */
  readonly file: (path: string) => Promise<Uint8Array | null>;
}

export interface Backup {
  readonly blob: Blob;
  readonly manifest: BackupManifest;
  /** Every screenshot in this file or already in an earlier one. */
  readonly saved: readonly string[];
  /** How many of those are only in earlier backups. */
  readonly earlier: number;
}

/** Something was saved while the backup was reading, so its rows might not fit together. */
export class ChangedWhileReading extends Error {}

const AT_ONCE = 4;

/** `have`: screenshots already in an earlier backup, left out of this one. */
export async function createBackup(source: BackupSource, have: ReadonlySet<string>, onStep: (step: string) => void, now = new Date()): Promise<Backup> {
  const parts: BlobPart[] = [];
  let failed: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failed = error;
    else parts.push(chunk as Uint8Array<ArrayBuffer>);
  });
  const add = (name: string, bytes: Uint8Array, compress: boolean) => {
    const entry = compress ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(entry);
    entry.push(bytes, true);
  };

  const tables: BackupManifest["tables"][number][] = [];
  let pictures: { id: string; path: string; size_bytes: number }[] = [];
  for (const [name, order] of Object.entries(BACKUP_TABLES)) {
    onStep("Reading your journal");
    const files: string[] = [];
    let rows = 0, total = 0;
    do {
      const page = await source.page(name, order, rows);
      const read = JSON.parse(page.text) as unknown[];
      if (rows > 0 && page.total !== total) throw new ChangedWhileReading();
      total = page.total;
      if (!read.length) break;
      rows += read.length;
      const file = `data/${name}-${files.length + 1}.json`;
      add(file, strToU8(page.text), true);
      files.push(file);
      if (name === "attachments") pictures = pictures.concat(read as typeof pictures);
    } while (rows < total);
    if (rows !== total) throw new ChangedWhileReading();
    tables.push({ name, rows, files });
  }
  // A trade removed between two tables would leave rows pointing at nothing, which can't be restored.
  const names = tables.map((t) => t.name);
  for (let i = 0; i < names.length; i += AT_ONCE) {
    const counts = await Promise.all(names.slice(i, i + AT_ONCE).map(source.count));
    if (counts.some((n, k) => n !== tables[i + k]!.rows)) throw new ChangedWhileReading();
  }

  const wanted = pictures.filter((p) => !have.has(p.id));
  const screenshots: string[] = [], missing: string[] = [];
  for (let i = 0; i < wanted.length; i += AT_ONCE) {
    onStep(`Adding screenshots, ${i} of ${wanted.length}`);
    const batch = wanted.slice(i, i + AT_ONCE);
    const read = await Promise.all(batch.map((p) => source.file(p.path)));
    batch.forEach((p, k) => {
      const bytes = read[k]!;
      if (!bytes) return void missing.push(p.id);
      if (bytes.length !== p.size_bytes) throw new Error("A screenshot didn't download in full");
      add(`screenshots/${p.path.split("/").pop()}`, bytes, false);
      screenshots.push(p.id);
    });
  }

  const manifest: BackupManifest = { app: "chartemis", format: BACKUP_FORMAT, takenAt: now.toISOString(), userId: source.userId, tables, screenshots, missing };
  add("manifest.json", strToU8(JSON.stringify(manifest, null, 2)), true);
  zip.end();
  if (failed) throw failed;
  const earlier = pictures.filter((p) => have.has(p.id)).map((p) => p.id);
  return { blob: new Blob(parts, { type: "application/zip" }), manifest, saved: [...earlier, ...screenshots], earlier: earlier.length };
}
