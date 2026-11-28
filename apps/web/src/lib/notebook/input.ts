import { NOTE_MARK_TYPES, NOTE_NODE_TYPES, NOTE_PROBLEMS, noteBodyProblem, type NoteDoc, type NoteNode } from "@chartemis/core";

/**
 * A note body as the server rebuilds it before saving (4E-i): only the editor's node and mark types,
 * and only the attributes they use (heading level 1-3, an ordered list's start, a code block's
 * language, a link's href). Anything else is dropped, so a crafted body can't carry classes, styles
 * or stray data. Returns a problem in core's words, or the clean body.
 */

/** The JSON a note may take, under the 1,000,000-byte database check. */
export const NOTE_JSON_MAX = 400_000;

type Mark = NonNullable<NoteNode["marks"]>[number];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function cleanMark(m: Record<string, unknown>): Mark | null {
  const type = m.type as string;
  if (type !== "link") return { type };
  const href = isObject(m.attrs) ? m.attrs.href : undefined;
  return typeof href === "string" ? { type, attrs: { href } } : null;
}

function cleanAttrs(type: string, attrs: unknown): Record<string, unknown> | undefined {
  const a = isObject(attrs) ? attrs : {};
  if (type === "heading") return { level: a.level === 1 || a.level === 3 ? a.level : 2 };
  if (type === "orderedList") return { start: typeof a.start === "number" && Number.isInteger(a.start) && a.start >= 0 && a.start < 1e6 ? a.start : 1 };
  if (type === "codeBlock") return { language: typeof a.language === "string" && /^[a-z0-9+#-]{1,20}$/i.test(a.language) ? a.language : null };
  return undefined;
}

function cleanNode(n: Record<string, unknown>): NoteNode {
  const type = n.type as string;
  const attrs = cleanAttrs(type, n.attrs);
  const marks = Array.isArray(n.marks) ? n.marks.map((m) => cleanMark(m as Record<string, unknown>)).filter((m): m is Mark => m !== null) : [];
  const content = Array.isArray(n.content) ? n.content.map((c) => cleanNode(c as Record<string, unknown>)) : [];
  return {
    type,
    ...(type === "text" ? { text: n.text as string } : {}),
    ...(attrs ? { attrs } : {}),
    ...(marks.length ? { marks } : {}),
    ...(content.length ? { content } : {}),
  };
}

export function parseNoteBody(input: unknown): { readonly ok: true; readonly body: NoteDoc } | { readonly ok: false; readonly message: string } {
  // Checked before cleaning: a bad node or link is refused, not quietly dropped.
  const problem = noteBodyProblem(input);
  if (problem) return { ok: false, message: problem };
  const body = cleanNode(input as Record<string, unknown>) as NoteDoc;
  if (JSON.stringify(body).length > NOTE_JSON_MAX) return { ok: false, message: NOTE_PROBLEMS.tooLong };
  return { ok: true, body };
}

/** Node and mark types the editor may produce: kept in step with core (and 0024). */
export const EDITOR_TYPES = { nodes: NOTE_NODE_TYPES, marks: NOTE_MARK_TYPES };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const isRev = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 1e9;
