"use server";

/**
 * Attachments (4E-ii). A file goes from the browser straight to Storage (a server action can't take
 * 10 MB): `prepareAttachment` names its place in your folder, the browser uploads it there, and
 * `registerAttachment` has 0025 check the stored file and record it. Each action checks the user and
 * rebuilds its input; pictures come back as short-lived signed links, never public ones.
 */
import { attachmentExt, attachmentFileProblem, attachmentOwnerProblem, attachmentPath, type AttachmentMime, type AttachmentOwner } from "@chartemis/core";
import { requireUser } from "@/lib/auth/user";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import type { AttachmentItem } from "./types";

const BUCKET = "attachments";
/** Signed links last an hour; the page asks again after that. */
const LINK_SECONDS = 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Fail = { readonly ok: false; readonly message: string };
const fail = (error: { code?: string; message?: string } | null): Fail => ({ ok: false, message: refused(error ?? {}).message.replace(/ Reload to see what's saved\.$/, "") });

function ownerOf(input: unknown): AttachmentOwner | null {
  if (attachmentOwnerProblem(input)) return null;
  const o = input as AttachmentOwner;
  return { kind: o.kind, id: o.id } as AttachmentOwner;
}

const column = (o: AttachmentOwner) => (o.kind === "trade" ? "trade_id" : o.kind === "note" ? "note_id" : "day");

/** Remove files from your own folder; a failure is logged (no path or detail), never shown. */
async function removeLogged(supabase: Awaited<ReturnType<typeof createClient>>, paths: readonly string[]) {
  const { error } = await supabase.storage.from(BUCKET).remove([...paths]);
  if (error) console.error(`Attachments: ${paths.length} file(s) couldn't be removed from Storage`);
}

/** Your attachments on one trade, day or note, oldest first, each with a signed link. */
export async function listAttachments(owner: unknown): Promise<{ readonly ok: true; readonly items: readonly AttachmentItem[] } | Fail> {
  await requireUser("/");
  const o = ownerOf(owner);
  if (!o) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.from("attachments").select("id, path, mime, size_bytes, created_at").eq(column(o), o.id).order("created_at").order("id").limit(50);
  if (error || !data) return { ok: false, message: "Your screenshots couldn't be read. Try again." };
  if (!data.length) return { ok: true, items: [] };
  const signed = await supabase.storage.from(BUCKET).createSignedUrls(data.map((r) => r.path), LINK_SECONDS);
  if (signed.error || !signed.data) return { ok: false, message: "Your screenshots couldn't be read. Try again." };
  const url = new Map(signed.data.map((s) => [s.path, s.signedUrl]));
  return {
    ok: true,
    items: data.map((r) => ({ id: r.id, url: url.get(r.path) ?? null, mime: r.mime, size: r.size_bytes, createdAt: r.created_at })),
  };
}

/** Reserve where to upload a new file: your folder, a new id. Checks the file, then 0025 the owner and caps. */
export async function prepareAttachment(owner: unknown, file: unknown): Promise<{ readonly ok: true; readonly id: string; readonly path: string } | Fail> {
  const user = await requireUser("/");
  const o = ownerOf(owner);
  const f = file && typeof file === "object" ? (file as { type?: unknown; size?: unknown }) : null;
  if (!o || !f || typeof f.type !== "string" || typeof f.size !== "number") return { ok: false, message: UNREADABLE };
  const problem = attachmentFileProblem({ type: f.type, size: f.size });
  if (problem) return { ok: false, message: problem };
  const id = crypto.randomUUID();
  // 0025 reserves the path (checking the owner and the caps); Storage accepts a file only there.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reserve_attachment", { p_id: id, p_ext: attachmentExt(f.type as AttachmentMime), p_owner: o });
  if (error || data !== attachmentPath(user.id, id, f.type as AttachmentMime)) return fail(error);
  return { ok: true, id, path: data };
}

/** Record a file the browser uploaded; 0025 checks it is really there, yours, and within the limits. */
export async function registerAttachment(id: unknown, mime: unknown, owner: unknown, options?: { readonly veiled: boolean }): Promise<{ readonly ok: true; readonly item: AttachmentItem } | Fail> {
  const user = await requireUser("/");
  const o = ownerOf(owner);
  if (!o || typeof id !== "string" || !UUID.test(id) || (mime !== "image/png" && mime !== "image/jpeg")) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_attachment", { p_id: id, p_ext: attachmentExt(mime), p_owner: o });
  const path = attachmentPath(user.id, id, mime);
  if (error) {
    // Not recorded: the uploaded file is removed again, so nothing is left behind. The one exception is
    // a retry of a file already recorded (its row exists), whose file is kept.
    const recorded = await supabase.from("attachments").select("id").eq("id", id).maybeSingle();
    if (!recorded.error && !recorded.data) await removeLogged(supabase, [path]);
    return fail(error);
  }
  const [row, signed] = await Promise.all([
    supabase.from("attachments").select("size_bytes, created_at").eq("id", id).maybeSingle(),
    options?.veiled === true ? null : supabase.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS),
  ]);
  return { ok: true, item: { id, url: signed?.data?.signedUrl ?? null, mime, size: row.data?.size_bytes ?? 0, createdAt: row.data?.created_at ?? new Date().toISOString() } };
}

/** Delete one of your attachments: the row first (0025 returns its path), then the file. */
export async function deleteAttachment(id: unknown, owner: unknown): Promise<{ readonly ok: true } | Fail> {
  await requireUser("/");
  const o = ownerOf(owner);
  if (!o || typeof id !== "string" || !UUID.test(id)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_attachment", { p_id: id });
  if (error || typeof data !== "string") return fail(error);
  // A file left behind if this fails is in your own folder, out of every list; it costs space only (logged).
  await removeLogged(supabase, [data]);
  return { ok: true };
}
