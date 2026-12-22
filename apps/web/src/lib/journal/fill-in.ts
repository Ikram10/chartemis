/**
 * A day template as a fill-in form (V1.1 P1-8, v1-trader-review §3.2): every `[hint]` in a template
 * line becomes a blank to type into, and the plan is saved as the same plain text with the blanks
 * filled, so Journal by, the Notebook and search read it unchanged. A blank left empty keeps its
 * `[hint]`, so a half-filled plan reads back into the same form.
 */

export type Part = { readonly text: string } | { readonly hint: string };

export interface FillLine {
  readonly parts: readonly Part[];
  /** The line has at least one blank. */
  readonly blanks: number;
}

const BLANK = /\[([^\]\n]+)\]/g;

export function parseTemplate(body: string): FillLine[] {
  return body.split(/\r?\n/).map((line) => {
    const parts: Part[] = [];
    let at = 0;
    for (const m of line.matchAll(BLANK)) {
      if (m.index! > at) parts.push({ text: line.slice(at, m.index) });
      parts.push({ hint: m[1]!.trim() });
      at = m.index! + m[0].length;
    }
    if (at < line.length || !parts.length) parts.push({ text: line.slice(at) });
    return { parts, blanks: parts.filter((p) => "hint" in p).length };
  });
}

/** Values per line, one per blank; "" where nothing is typed. */
export type FillValues = string[][];

export const emptyValues = (lines: readonly FillLine[]): FillValues => lines.map((l) => Array.from({ length: l.blanks }, () => ""));

/** One line of typed text never holds a line break, so the plan keeps the template's shape. */
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ");

export function compose(lines: readonly FillLine[], values: FillValues): string {
  return lines
    .map((l, i) => {
      let n = 0;
      return l.parts.map((p) => ("text" in p ? p.text : oneLine(values[i]?.[n++] ?? "").trim() || `[${p.hint}]`)).join("");
    })
    .join("\n");
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The values in a plan written from this template, or null when the plan has left the template's
 * shape (then it is edited as text). An empty plan reads as an empty form.
 */
export function readValues(lines: readonly FillLine[], plan: string): FillValues | null {
  if (!plan.trim()) return emptyValues(lines);
  const rows = plan.split(/\r?\n/);
  if (rows.length !== lines.length) return null;
  const out: FillValues = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const re = new RegExp(`^${l.parts.map((p) => ("text" in p ? escape(p.text) : "(.*?)")).join("")}$`);
    const m = rows[i]!.match(re);
    if (!m) return null;
    const hints = l.parts.filter((p): p is { hint: string } => "hint" in p);
    out.push(hints.map((h, n) => (m[n + 1] === `[${h.hint}]` ? "" : m[n + 1]!.trim())));
  }
  return out;
}

/** Blanks filled, of all blanks. */
export function filled(values: FillValues): { readonly done: number; readonly total: number } {
  const all = values.flat();
  return { done: all.filter((v) => v.trim()).length, total: all.length };
}

/** A line with no blanks that starts a block ("🇪🇺 EUR/USD"), not a "- …" item. */
export const isHeadingLine = (l: FillLine) => {
  const t = l.parts.map((p) => ("text" in p ? p.text : "")).join("");
  return !l.blanks && /^\S/.test(t) && !t.startsWith("-");
};

/** Each line's section heading, emoji left out: names the fields ("EUR/USD · HTF draw · …"). */
export function lineHeadings(lines: readonly FillLine[]): string[] {
  const out: string[] = [];
  let h = "";
  for (const l of lines) {
    if (isHeadingLine(l)) h = l.parts.map((p) => ("text" in p ? p.text : "")).join("").replace(/^[^\p{L}\p{N}]+/u, "").trim();
    out.push(h);
  }
  return out;
}

/** Leading emoji and flags are decoration in the form; the saved text keeps them. */
export const stripLeadingEmoji = (s: string) => s.replace(/^[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D\s]+/u, "");

/** One form row: its label, then each field with the words that lead into it, then any words after the last. */
export interface LineFields {
  readonly label: string;
  readonly fields: readonly { readonly before: string; readonly hint: string }[];
  readonly after: string;
}

export function lineFields(line: FillLine): LineFields {
  const fields: { before: string; hint: string }[] = [];
  let label = "";
  let text = "";
  line.parts.forEach((p, i) => {
    if ("hint" in p) {
      fields.push({ before: text, hint: p.hint });
      text = "";
    } else if (i === 0) label = stripLeadingEmoji(p.text.replace(/^-\s*/, "")).replace(/[:\s—–-]+$/, "");
    else text = p.text.trim();
  });
  return { label, fields, after: text };
}
