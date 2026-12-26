"use server";

/**
 * Saving the Notebook (4E-i). Each action checks the user, rebuilds its input field by field (a note
 * body through `parseNoteBody`: only the editor's nodes, marks and attributes), and calls the 0024
 * function, which checks the folder, the rev and the values again; a refusal comes back in plain words.
 */
import { EMPTY_NOTE, folderNameProblem, noteTitleProblem, templateProblem } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { assertAllowedUser, requireUser } from "@/lib/auth/user";
import { NOTE_TEMPLATE_OFFERS } from "@/lib/models/templates";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isRev, isUuid, parseNoteBody } from "./input";

export type NotebookResult = { readonly ok: true; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };
export type CreatedResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly message: string };

const fail = (error: { code?: string; message?: string } | null): { ok: false; message: string; conflict: boolean } => {
  const r = refused(error ?? {});
  // Only a newer version elsewhere (or a removed note) stops autosave; a refusal waits for the next edit.
  return { ok: false, message: r.message, conflict: error?.code === "40001" || error?.code === "P0002" };
};

const refresh = (tradeId?: string | null) => {
  revalidatePath("/notebook", "layout");
  if (tradeId) revalidatePath(`/trades/${tradeId}`);
};

type Client = Awaited<ReturnType<typeof createClient>>;

/** Remove files from your folder; one left behind costs space only (it is in no list), and is logged. */
async function removeFiles(supabase: Client, paths: readonly string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from("attachments").remove(paths.slice(i, i + 100));
    if (error) console.error("Notebook: a deleted note's screenshot files couldn't be removed from Storage");
  }
}

/** Only well-formed paths in the caller's folder pattern are removed (they come from 0025, as text). */
const PATH = new RegExp("^[0-9a-f-]{36}/[0-9a-f-]{36}[.](png|jpg)$");
const pathsOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((p): p is string => typeof p === "string" && PATH.test(p)) : []);

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Save a note: its folder, trade (a trade note only), title and body. rev 0 creates it with this id. */
export async function saveNote(owner: string, id: unknown, rev: unknown, input: unknown): Promise<NotebookResult> {
  const user = await requireUser("/notebook");
  if (owner !== user.id) return { ok: false, message: "Your signed-in account changed. Reload the page." };
  const o = obj(input);
  if (!isUuid(id) || !isRev(rev) || !o || !isUuid(o.folderId) || !(o.tradeId === null || isUuid(o.tradeId)) || !(o.sessionId === undefined || o.sessionId === null || isUuid(o.sessionId)) || typeof o.title !== "string") return { ok: false, message: UNREADABLE };
  const titleProblem = noteTitleProblem(o.title);
  if (titleProblem) return { ok: false, message: titleProblem };
  const body = parseNoteBody(o.body);
  if (!body.ok) return { ok: false, message: body.message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_note", {
    p_id: id,
    // A session note names its session on every save (0027 refuses a change, and a session note without it).
    p: { folder_id: o.folderId, trade_id: o.tradeId, ...(o.sessionId ? { backtest_session_id: o.sessionId } : {}), title: o.title, body: body.body } as unknown as Json,
    p_rev: rev,
  });
  if (error || typeof data !== "number") return fail(error);
  // An edit isn't revalidated: the editor holds its text, and the list reads it again on the next
  // page. A new note (a trade note's first save) or a move refreshes the list.
  if (rev === 0 || o.moved === true) refresh(o.tradeId as string | null);
  return { ok: true, rev: data };
}

/**
 * What you hold for a trade's note (S3 Live): its id, rev and whether it is in the trash, or none. Read
 * only. The Notebook checks it before sending a trade note's first save again after a refusal or a lost
 * answer, so a second create is never sent blindly. Row-level security limits it to your own notes.
 */
export async function findTradeNote(tradeId: unknown): Promise<{ ok: true; note: { id: string; rev: number; trashed: boolean } | null } | { ok: false; message: string }> {
  await requireUser("/notebook");
  if (!isUuid(tradeId)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").select("id, rev, trashed_at").eq("trade_id", tradeId).maybeSingle();
  if (error) return { ok: false, message: "We couldn't check this trade's note. Try again." };
  return { ok: true, note: data ? { id: data.id, rev: data.rev, trashed: data.trashed_at !== null } : null };
}

/** A new, empty note of your own in this folder (My notes or one of yours); returns its id. */
export async function createNote(folderId: unknown): Promise<CreatedResult> {
  await requireUser("/notebook");
  if (!isUuid(folderId)) return { ok: false, message: UNREADABLE };
  const id = crypto.randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_note", { p_id: id, p: { folder_id: folderId, trade_id: null, title: "", body: EMPTY_NOTE } as unknown as Json, p_rev: 0 });
  if (error) return fail(error);
  refresh();
  return { ok: true, id };
}

export async function setNoteFavorite(id: unknown, favorite: unknown, rev: unknown): Promise<NotebookResult> {
  await requireUser("/notebook");
  if (!isUuid(id) || typeof favorite !== "boolean" || !isRev(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_note_favorite", { p_id: id, p_favorite: favorite, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}

export async function setNoteTrashed(id: unknown, trashed: unknown, rev: unknown, tradeId: unknown = null): Promise<NotebookResult> {
  await requireUser("/notebook");
  if (!isUuid(id) || typeof trashed !== "boolean" || !isRev(rev) || rev < 1 || !(tradeId === null || isUuid(tradeId))) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_note_trashed", { p_id: id, p_trashed: trashed, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh(tradeId as string | null);
  return { ok: true, rev: data };
}

/** Delete a trashed note for good. */
export async function deleteNote(id: unknown, rev: unknown, tradeId: unknown = null): Promise<NotebookResult> {
  await requireUser("/notebook");
  if (!isUuid(id) || !isRev(rev) || rev < 1 || !(tradeId === null || isUuid(tradeId))) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  // 0025's delete_note returns the note's screenshot paths from the same transaction; their files go after.
  const { data, error } = await supabase.rpc("delete_note", { p_id: id, p_rev: rev });
  if (error) return fail(error);
  await removeFiles(supabase, pathsOf(data));
  refresh(tradeId as string | null);
  return { ok: true, rev: 0 };
}

/** Delete every trashed note for good; rev carries how many. */
export async function emptyNoteTrash(): Promise<NotebookResult> {
  await requireUser("/notebook");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("empty_note_trash");
  const result = obj(data);
  if (error || !result || typeof result.deleted !== "number") return fail(error);
  await removeFiles(supabase, pathsOf(result.paths));
  refresh();
  return { ok: true, rev: result.deleted };
}

/** Add one of your own folders; returns its id. */
export async function createFolder(name: unknown): Promise<CreatedResult> {
  await requireUser("/notebook");
  if (typeof name !== "string") return { ok: false, message: UNREADABLE };
  const problem = folderNameProblem(name);
  if (problem) return { ok: false, message: problem };
  const id = crypto.randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_note_folder", { p_id: id, p: { name: name.trim(), default_template_id: null } as unknown as Json, p_rev: 0 });
  if (error) return fail(error);
  refresh();
  return { ok: true, id };
}

/** Rename a folder of yours, or set any folder's default template. */
export async function saveFolder(id: unknown, rev: unknown, input: unknown): Promise<NotebookResult> {
  await requireUser("/notebook");
  const o = obj(input);
  if (!isUuid(id) || !isRev(rev) || rev < 1 || !o || typeof o.name !== "string" || !(o.defaultTemplateId === null || isUuid(o.defaultTemplateId))) return { ok: false, message: UNREADABLE };
  const problem = folderNameProblem(o.name);
  if (problem) return { ok: false, message: problem };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_note_folder", { p_id: id, p: { name: o.name.trim(), default_template_id: o.defaultTemplateId } as unknown as Json, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}

/** Delete a folder of yours; its notes move to My notes. */
export async function deleteFolder(id: unknown, rev: unknown): Promise<NotebookResult> {
  await requireUser("/notebook");
  if (!isUuid(id) || !isRev(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_note_folder", { p_id: id, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}

/** Add a template of your own (blank, or from scratch); returns its id. */
export async function createTemplate(input: unknown): Promise<CreatedResult> {
  await requireUser("/notebook/templates");
  const o = obj(input);
  if (!o || typeof o.name !== "string" || typeof o.body !== "string" || (o.kind !== "day" && o.kind !== "note")) return { ok: false, message: UNREADABLE };
  const problem = templateProblem({ name: o.name, body: o.body });
  if (problem) return { ok: false, message: problem };
  return insertTemplate({ name: o.name.trim(), kind: o.kind, body: o.body, template_key: null });
}

/** Add one of the London/NY FX templates: a copy that is yours to edit. */
export async function addTemplateOffer(key: unknown): Promise<CreatedResult> {
  await requireUser("/notebook/templates");
  const offer = NOTE_TEMPLATE_OFFERS.find((o) => o.key === key);
  if (!offer) return { ok: false, message: UNREADABLE };
  return insertTemplate({ name: offer.name, kind: offer.kind, body: offer.body, template_key: offer.key });
}

async function insertTemplate(p: { name: string; kind: "day" | "note"; body: string; template_key: string | null }): Promise<CreatedResult> {
  const id = crypto.randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_template", { p_id: id, p: p as unknown as Json, p_rev: 0 });
  if (error) return fail(error);
  refresh();
  return { ok: true, id };
}

/** Edit a template's name and text (its kind and source never change). */
export async function saveTemplate(id: unknown, rev: unknown, input: unknown): Promise<NotebookResult> {
  await requireUser("/notebook/templates");
  const o = obj(input);
  if (!isUuid(id) || !isRev(rev) || rev < 1 || !o || typeof o.name !== "string" || typeof o.body !== "string" || (o.kind !== "day" && o.kind !== "note") || !(o.templateKey === null || typeof o.templateKey === "string"))
    return { ok: false, message: UNREADABLE };
  const problem = templateProblem({ name: o.name, body: o.body });
  if (problem) return { ok: false, message: problem };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_template", { p_id: id, p: { name: o.name.trim(), kind: o.kind, body: o.body, template_key: o.templateKey } as unknown as Json, p_rev: rev });
  if (error || typeof data !== "number") return fail(error);
  refresh();
  return { ok: true, rev: data };
}

export async function deleteTemplate(id: unknown, rev: unknown): Promise<NotebookResult> {
  await requireUser("/notebook/templates");
  if (!isUuid(id) || !isRev(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_template", { p_id: id, p_rev: rev });
  if (error) return fail(error);
  refresh();
  return { ok: true, rev: 0 };
}

/**
 * A backtest session's note (0027): its id, made on first use in Backtesting with the session's name
 * as its title. One per session; a note in the trash is opened there (Restore), never made again.
 */
export async function openSessionNote(sessionId: unknown): Promise<CreatedResult> {
  await requireUser("/backtest");
  if (!isUuid(sessionId)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const find = () => supabase.from("notes").select("id").eq("backtest_session_id", sessionId).maybeSingle();
  const [session, existing] = await Promise.all([supabase.from("backtest_sessions").select("name").eq("id", sessionId).maybeSingle(), find()]);
  if (session.error || existing.error) return { ok: false, message: "Your session couldn't be read just now. Try again." };
  if (!session.data) return { ok: false, message: "This session was removed. Reload the page." };
  if (existing.data) return { ok: true, id: existing.data.id };
  let folder = await supabase.from("note_folders").select("id").eq("kind", "backtest").maybeSingle();
  if (!folder.error && !folder.data) {
    await assertAllowedUser();
    const seeded = await supabase.rpc("ensure_notebook");
    if (seeded.error) return { ok: false, message: "Your Notebook couldn't be set up just now. Try again." };
    folder = await (await createClient({ fresh: true })).from("note_folders").select("id").eq("kind", "backtest").maybeSingle();
  }
  if (folder.error || !folder.data) return { ok: false, message: "Your Notebook couldn't be read just now. Try again." };
  const id = crypto.randomUUID();
  const { error } = await supabase.rpc("save_note", {
    p_id: id,
    p: { folder_id: folder.data.id, trade_id: null, backtest_session_id: sessionId, title: session.data.name.slice(0, 200), body: EMPTY_NOTE } as unknown as Json,
    p_rev: 0,
  });
  if (error) {
    // Made in another tab meanwhile: open that one.
    const again = await find();
    if (again.data) return { ok: true, id: again.data.id };
    return fail(error);
  }
  refresh();
  return { ok: true, id };
}
