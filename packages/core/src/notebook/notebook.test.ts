import { describe, expect, it } from "vitest";
import { MEMO_TEMPLATE, NOTE_TEMPLATE_LIBRARY, STAR_TABLE_TEMPLATE_BODY } from "../templates";
import {
  EMPTY_NOTE,
  folderNameProblem,
  isNoteEmpty,
  NOTE_PROBLEMS,
  NOTEBOOK_LIMITS,
  noteBodyProblem,
  noteText,
  noteTitleProblem,
  templateProblem,
  templateToDoc,
} from ".";

const p = (text: string, marks?: unknown[]) => ({ type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] });
const doc = (...content: unknown[]) => ({ type: "doc", content });

describe("noteBodyProblem", () => {
  it("accepts what the editor makes", () => {
    const body = doc(
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Lesson" }] },
      p("Waited for the M15 close.", [{ type: "bold" }, { type: "link", attrs: { href: "https://example.com", target: "_blank" } }]),
      { type: "bulletList", content: [{ type: "listItem", content: [p("one")] }] },
      { type: "orderedList", attrs: { start: 1, type: null }, content: [{ type: "listItem", content: [p("two")] }] },
      { type: "blockquote", content: [p("quote")] },
      { type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "1.0842" }] },
      { type: "paragraph", content: [{ type: "text", text: "a" }, { type: "hardBreak" }, { type: "text", text: "b" }] },
      { type: "horizontalRule" },
      p("mail", [{ type: "link", attrs: { href: "MAILTO:me@example.invalid" } }]),
    );
    expect(noteBodyProblem(body)).toBeNull();
    expect(noteBodyProblem(EMPTY_NOTE)).toBeNull();
  });
  it.each([
    ["not an object", "doc", NOTE_PROBLEMS.notDoc],
    ["an array", [], NOTE_PROBLEMS.notDoc],
    ["a paragraph at the top", p("x"), NOTE_PROBLEMS.notDoc],
    ["an image", doc({ type: "image", attrs: { src: "x" } }), NOTE_PROBLEMS.type],
    ["a text node with no text", doc({ type: "paragraph", content: [{ type: "text" }] }), NOTE_PROBLEMS.type],
    ["an unknown mark", doc(p("x", [{ type: "textStyle" }])), NOTE_PROBLEMS.type],
    ["marks not a list", doc({ type: "paragraph", content: [{ type: "text", text: "x", marks: {} }] }), NOTE_PROBLEMS.type],
    ["a script link", doc(p("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }])), NOTE_PROBLEMS.link],
    ["a link with no href", doc(p("x", [{ type: "link" }])), NOTE_PROBLEMS.link],
    ["a node in the content that isn't one", doc("text"), NOTE_PROBLEMS.type],
  ])("%s", (_name, body, problem) => {
    expect(noteBodyProblem(body)).toBe(problem);
  });
  it("a bad type wins over a bad link (the SQL order)", () => {
    expect(noteBodyProblem(doc(p("x", [{ type: "link", attrs: { href: "ftp://x" } }]), { type: "image" }))).toBe(NOTE_PROBLEMS.type);
  });
  it("caps the text a reader sees, counted by character", () => {
    expect(noteBodyProblem(doc(p("é".repeat(NOTEBOOK_LIMITS.noteText))))).toBeNull();
    expect(noteBodyProblem(doc(p("é".repeat(NOTEBOOK_LIMITS.noteText + 1))))).toBe(NOTE_PROBLEMS.tooLong);
  });
  it("caps the depth and the node count", () => {
    let deep: unknown = p("x");
    for (let i = 0; i < NOTEBOOK_LIMITS.noteDepth; i++) deep = { type: "blockquote", content: [deep] };
    expect(noteBodyProblem(doc(deep))).toBe(NOTE_PROBLEMS.tooLong);
    expect(noteBodyProblem(doc(...Array.from({ length: NOTEBOOK_LIMITS.noteNodes }, () => ({ type: "horizontalRule" }))))).toBe(NOTE_PROBLEMS.tooLong);
  });
});

describe("text, templates and names", () => {
  it("noteText keeps one line per block", () => {
    expect(noteText(doc(p("a"), { type: "bulletList", content: [{ type: "listItem", content: [p("b")] }] }) as never)).toBe("a\nb");
    expect(isNoteEmpty(EMPTY_NOTE)).toBe(true);
    expect(isNoteEmpty(doc(p("  ")) as never)).toBe(true);
  });
  it("templateToDoc makes one paragraph per line and is a valid note", () => {
    const d = templateToDoc("A\r\n\nB");
    expect(d.content).toEqual([p("A"), { type: "paragraph" }, p("B")]);
    for (const t of NOTE_TEMPLATE_LIBRARY) expect(noteBodyProblem(templateToDoc(t.body))).toBeNull();
    expect(noteText(templateToDoc(MEMO_TEMPLATE.body))).toBe(MEMO_TEMPLATE.body);
  });
  it("the library: memo for days, the reviews for notes, all within the caps", () => {
    expect(NOTE_TEMPLATE_LIBRARY.map((t) => [t.key, t.kind])).toEqual([["memo", "day"], ["star-table", "note"], ["full-review", "note"]]);
    for (const t of NOTE_TEMPLATE_LIBRARY) expect(templateProblem(t)).toBeNull();
    expect(STAR_TABLE_TEMPLATE_BODY.split("\n")).toEqual([
      "I · Context & Window: [Pass / Fail] — [Reason]",
      "II · Liquidity & DXY: [Pass / Fail] — [Reason]",
      "III · Trigger & Location: [Pass / Fail] — [Reason]",
      "IV · Execution & Risk: [Pass / Fail] — [Reason]",
      "V · Management: [Pass / Fail] — [Reason]",
    ]);
  });
  it("names and titles are one line within their caps", () => {
    expect(noteTitleProblem("")).toBeNull();
    expect(noteTitleProblem("a\u2028b")).toBe(NOTE_PROBLEMS.title);
    expect(noteTitleProblem("x".repeat(201))).toBe(NOTE_PROBLEMS.title);
    expect(folderNameProblem(" ")).toBe(NOTE_PROBLEMS.folderBlank);
    expect(folderNameProblem("x".repeat(61))).toBe(NOTE_PROBLEMS.folderName);
    expect(folderNameProblem("Ideas")).toBeNull();
    expect(templateProblem({ name: "", body: "" })).toBe(NOTE_PROBLEMS.templateBlank);
    expect(templateProblem({ name: "a\nb", body: "" })).toBe(NOTE_PROBLEMS.templateName);
    expect(templateProblem({ name: "T", body: "x".repeat(20_001) })).toBe(NOTE_PROBLEMS.templateBody);
  });
});
