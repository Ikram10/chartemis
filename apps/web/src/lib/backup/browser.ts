import { createClient } from "@/lib/supabase/client";
import { supabaseEnv } from "@/lib/supabase/env";
import { ChangedWhileReading, createBackup, type BackupSource } from "./create";

export type BackupResult =
  | {
      readonly ok: true;
      readonly added: number;
      readonly earlier: number;
      readonly missing: number;
      readonly bytes: number;
      /** Once you say the file is saved: later backups may leave its screenshots out, and the reminder rests. False when the reminder couldn't be updated. */
      readonly confirm: () => Promise<boolean>;
    }
  | { readonly ok: false; readonly message: string };

/** Which screenshots this browser has already put in a backup, so the next file adds only new ones. */
const savedKey = (userId: string) => `chartemis.backup.${userId}`;
function savedIds(userId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(savedKey(userId)) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

async function appSource(): Promise<BackupSource> {
  const supabase = createClient();
  const { url, key } = supabaseEnv();
  // Asked again for each request: a long backup can outlast one access token.
  const session = async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Signed out");
    return data.session;
  };
  const read = async (query: string) => {
    const res = await fetch(`${url}/rest/v1/${query}`, { cache: "no-store", headers: { apikey: key, Authorization: `Bearer ${(await session()).access_token}`, Prefer: "count=exact" } });
    const total = Number(res.headers.get("content-range")?.split("/")[1]);
    if (!res.ok || !Number.isInteger(total)) throw new Error("A read failed");
    return { res, total };
  };
  return {
    userId: (await session()).user.id,
    page: async (table, order, offset) => {
      const { res, total } = await read(`${table}?select=*&order=${order}&limit=1000&offset=${offset}`);
      return { text: await res.text(), total };
    },
    file: async (path) => {
      const { data, error } = await supabase.storage.from("attachments").download(path);
      if (data) return new Uint8Array(await data.arrayBuffer());
      // Storage says 404 in its own code (the request itself reads 400); anything else is a failed read.
      const { status, statusCode } = (error ?? {}) as { status?: number; statusCode?: string };
      if (statusCode === "404" || status === 404) return null;
      throw new Error("A screenshot couldn't be read");
    },
  };
}

function download(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** Reads everything you own, makes the file in this browser and downloads it. `everything`: every screenshot again. */
export async function downloadBackup(everything: boolean, onStep: (step: string) => void): Promise<BackupResult> {
  try {
    const source = await appSource();
    const have = everything ? new Set<string>() : savedIds(source.userId);
    const backup = await createBackup(source, have, onStep).catch((e: unknown) => {
      // A save in another tab: read it all once more.
      if (e instanceof ChangedWhileReading) return createBackup(source, have, onStep);
      throw e;
    });
    const { takenAt, screenshots, missing } = backup.manifest;
    download(backup.blob, `chartemis-backup-${takenAt.slice(0, 16).replace("T", "-").replace(":", "")}.zip`);
    // A page can't tell whether a download was kept or cancelled, so nothing is remembered until you say so.
    const confirm = async () => {
      try {
        localStorage.setItem(savedKey(source.userId), JSON.stringify(backup.saved));
      } catch {
        // Not remembered: the next backup holds every screenshot again, which is safe.
      }
      // On your sign-in, so the reminder is right on every device. Nothing else reads it.
      const { error } = await createClient().auth.updateUser({ data: { last_backup_at: takenAt } });
      return !error;
    };
    return { ok: true, added: screenshots.length, earlier: backup.earlier, missing: missing.length, bytes: backup.blob.size, confirm };
  } catch (e) {
    return {
      ok: false,
      message:
        e instanceof ChangedWhileReading
          ? "Something was saved while the backup was being made. No file was downloaded. Try again."
          : "Your journal couldn't be read in full, so no file was downloaded. Check your connection and try again.",
    };
  }
}
