import { NOTE_PROBLEMS } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { NOTE_JSON_MAX, parseNoteBody } from "./input";

describe("parseNoteBody", () => {
  it("keeps only the editor's attributes", () => {
    const res = parseNoteBody({
      type: "doc",
      class: "x",
      content: [
        { type: "heading", attrs: { level: 9, style: "color:red" }, content: [{ type: "text", text: "H", style: "x" }] },
        { type: "paragraph", attrs: { class: "evil" }, content: [{ type: "text", text: "a", marks: [{ type: "link", attrs: { href: "https://x.test", class: "c", target: "_self", onclick: "x" } }, { type: "bold", attrs: { a: 1 } }] }] },
        { type: "orderedList", attrs: { start: -3 }, content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
        { type: "codeBlock", attrs: { language: "<script>" }, content: [{ type: "text", text: "1.08" }] },
      ],
    });
    expect(res).toEqual({
      ok: true,
      body: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "H" }] },
          { type: "paragraph", content: [{ type: "text", text: "a", marks: [{ type: "link", attrs: { href: "https://x.test" } }, { type: "bold" }] }] },
          { type: "orderedList", attrs: { start: 1 }, content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
          { type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "1.08" }] },
        ],
      },
    });
  });
  it("refuses, never drops, a bad node or link", () => {
    expect(parseNoteBody({ type: "doc", content: [{ type: "image" }] })).toEqual({ ok: false, message: NOTE_PROBLEMS.type });
    expect(parseNoteBody({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:x" } }] }] }] })).toEqual({ ok: false, message: NOTE_PROBLEMS.link });
  });
  it("caps the JSON", () => {
    // Within the node and text caps, but long links make the JSON too big.
    const href = `https://example.test/${"a".repeat(60)}`;
    const content = Array.from({ length: 9_000 }, () => ({ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }] }));
    expect(JSON.stringify({ type: "doc", content }).length).toBeGreaterThan(NOTE_JSON_MAX);
    expect(parseNoteBody({ type: "doc", content })).toEqual({ ok: false, message: NOTE_PROBLEMS.tooLong });
  });
});
