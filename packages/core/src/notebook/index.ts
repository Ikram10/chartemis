import { LINE_BREAK } from "../models/types";

/**
 * The Notebook's rules (Phase 4E-i), in migration 0024's words and order: a drift test runs the same
 * cases against its SQL helpers. A note's body is the rich-text editor's JSON (TipTap / ProseMirror):
 * a `doc` of block nodes, text nodes with marks. Only the node and mark types the editor offers are
 * kept, links are web or mail links only, and the size is capped on the text a reader sees.
 */

export const NOTEBOOK_LIMITS = {
  title: 200,
  folderName: 60,
  templateName: 80,
  templateBody: 20_000,
  /** Characters of text in a note (what a reader sees). */
  noteText: 100_000,
  /** Nodes in a note, and how deep they nest. */
  noteNodes: 20_000,
  noteDepth: 40,
  customFolders: 100,
  templates: 100,
  notes: 10_000,
} as const;

export const NOTE_NODE_TYPES: ReadonlySet<string> = new Set([
  "doc",
  "paragraph",
  "text",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
]);
export const NOTE_MARK_TYPES: ReadonlySet<string> = new Set(["bold", "italic", "strike", "underline", "code", "link"]);

export const NOTE_PROBLEMS = {
  notDoc: "A note's body is a document.",
  tooLong: `A note is at most ${NOTEBOOK_LIMITS.noteText.toLocaleString("en-GB")} characters.`,
  type: "A note holds only text, headings, lists, quotes and code.",
  link: "Links must start with http://, https:// or mailto:.",
  title: `A title is one line of at most ${NOTEBOOK_LIMITS.title} characters.`,
  folderBlank: "Name the folder.",
  folderName: `A folder name is one line of at most ${NOTEBOOK_LIMITS.folderName} characters.`,
  templateBlank: "Name the template.",
  templateName: `A template name is one line of at most ${NOTEBOOK_LIMITS.templateName} characters.`,
  templateBody: `A template is at most ${NOTEBOOK_LIMITS.templateBody.toLocaleString("en-GB")} characters.`,
} as const;

export interface NoteNode {
  readonly type: string;
  readonly text?: string;
  readonly attrs?: Record<string, unknown>;
  readonly marks?: readonly { readonly type: string; readonly attrs?: Record<string, unknown> }[];
  readonly content?: readonly NoteNode[];
}
export type NoteDoc = NoteNode & { readonly type: "doc" };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const LINK = /^(https?:|mailto:)/i;

/**
 * What's wrong with a note's body, or null. Checked in this order, as 0024's `note_body_problem`:
 * a doc, the node count and depth (as "too long"), each node's and mark's type, links, the text length.
 */
export function noteBodyProblem(body: unknown): string | null {
  if (!isObject(body) || body.type !== "doc") return NOTE_PROBLEMS.notDoc;
  const nodes: { node: unknown; depth: number }[] = [];
  const walk = (node: unknown, depth: number) => {
    nodes.push({ node, depth });
    if (nodes.length > NOTEBOOK_LIMITS.noteNodes || depth >= NOTEBOOK_LIMITS.noteDepth) return;
    const content = isObject(node) ? node.content : undefined;
    if (Array.isArray(content)) for (const c of content) walk(c, depth + 1);
  };
  walk(body, 0);
  if (nodes.length > NOTEBOOK_LIMITS.noteNodes || nodes.some((n) => n.depth >= NOTEBOOK_LIMITS.noteDepth)) return NOTE_PROBLEMS.tooLong;
  let text = 0;
  let badLink = false;
  for (const { node, depth } of nodes) {
    if (!isObject(node) || typeof node.type !== "string" || !NOTE_NODE_TYPES.has(node.type)) return NOTE_PROBLEMS.type;
    if (node.type === "text") {
      // An empty text node is a shape the editor can't open.
      if (typeof node.text !== "string" || node.text === "") return NOTE_PROBLEMS.type;
      text += [...node.text].length;
    }
    // A doc only at the top; no content on a leaf.
    if (node.type === "doc" && depth > 0) return NOTE_PROBLEMS.type;
    if ((node.type === "text" || node.type === "hardBreak" || node.type === "horizontalRule") && "content" in node) return NOTE_PROBLEMS.type;
    if (node.marks !== undefined) {
      if (!Array.isArray(node.marks)) return NOTE_PROBLEMS.type;
      for (const m of node.marks) {
        if (!isObject(m) || typeof m.type !== "string" || !NOTE_MARK_TYPES.has(m.type)) return NOTE_PROBLEMS.type;
        if (m.type === "link") {
          const href = isObject(m.attrs) ? m.attrs.href : undefined;
          if (typeof href !== "string" || !LINK.test(href)) badLink = true;
        }
      }
    }
  }
  if (badLink) return NOTE_PROBLEMS.link;
  if (text > NOTEBOOK_LIMITS.noteText) return NOTE_PROBLEMS.tooLong;
  return null;
}

/** The text a reader sees, one line per block (for previews and search in the browser). */
export function noteText(body: NoteNode | null | undefined): string {
  if (!body) return "";
  if (body.type === "text") return body.text ?? "";
  if (body.type === "hardBreak") return "\n";
  const inner = (body.content ?? []).map(noteText);
  const blocky = body.type === "doc" || body.type === "bulletList" || body.type === "orderedList" || body.type === "listItem" || body.type === "blockquote";
  return inner.join(blocky ? "\n" : "");
}

/**
 * The text 0024 stores for search and the list's preview (`note_body_text`): in document order, the
 * text inside one block joined as it reads (a line break is a space), blocks joined by spaces.
 */
export function noteSearchText(body: NoteNode): string {
  const blocks: string[] = [];
  const walk = (node: NoteNode, depth: number) => {
    const kids = node.content ?? [];
    const inline = kids.filter((k) => k.type === "text" || k.type === "hardBreak");
    if (inline.length) blocks.push(inline.map((k) => (k.type === "hardBreak" ? " " : (k.text ?? ""))).join(""));
    if (depth < NOTEBOOK_LIMITS.noteDepth) for (const k of kids) if (k.type !== "text" && k.type !== "hardBreak") walk(k, depth + 1);
  };
  walk(body, 0);
  return blocks.join(" ");
}

export const isNoteEmpty = (body: NoteNode | null | undefined): boolean => noteText(body).trim() === "";

export const EMPTY_NOTE: NoteDoc = { type: "doc", content: [{ type: "paragraph" }] };

/** A plain-text template as a note: one paragraph per line (a blank line stays an empty paragraph). */
export function templateToDoc(text: string): NoteDoc {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  return { type: "doc", content: lines.map((l) => (l ? { type: "paragraph", content: [{ type: "text", text: l }] } : { type: "paragraph" })) };
}

export function noteTitleProblem(title: string): string | null {
  return LINE_BREAK.test(title) || [...title].length > NOTEBOOK_LIMITS.title ? NOTE_PROBLEMS.title : null;
}

export function folderNameProblem(name: string): string | null {
  if (!name.trim()) return NOTE_PROBLEMS.folderBlank;
  return LINE_BREAK.test(name) || [...name].length > NOTEBOOK_LIMITS.folderName ? NOTE_PROBLEMS.folderName : null;
}

export function templateProblem(t: { readonly name: string; readonly body: string }): string | null {
  if (!t.name.trim()) return NOTE_PROBLEMS.templateBlank;
  if (LINE_BREAK.test(t.name) || [...t.name].length > NOTEBOOK_LIMITS.templateName) return NOTE_PROBLEMS.templateName;
  if ([...t.body].length > NOTEBOOK_LIMITS.templateBody) return NOTE_PROBLEMS.templateBody;
  return null;
}
