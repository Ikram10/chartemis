import { MEMO_TEMPLATE } from "./memo";
import { modelTemplate } from "./models";

/**
 * Note templates offered to add in one click (4E, Ikram 28 Nov 2026): the London/NY FX set. A user
 * starts with none of their own; adding one copies it into their `templates` rows, which they then
 * own and edit (CLAUDE.md non-negotiable 1). Plain text: a day template fills the plan, a note
 * template fills a rich note one paragraph per line. Read in the app only through
 * `lib/models/templates.ts`.
 */
export type NoteTemplateKind = "day" | "note";

export interface NoteTemplateSeed {
  readonly key: string;
  readonly name: string;
  readonly src: string;
  readonly kind: NoteTemplateKind;
  readonly body: string;
}

const NUMERALS = ["I", "II", "III", "IV", "V"] as const;
// The five stars are audit_rubric §1's, named the same in all three model templates (SLQ by name, not position).
const SECTIONS = modelTemplate("slq").groups.filter((g) => g.graded && !g.archived);

/**
 * The star review of design-direction §2.7 (Star, Result, Reason), one line per graded section. Plain
 * lines, not a pipe table: a note holds text, lists and headings, not tables (ui-reviewer, 28 Nov).
 */
export const STAR_TABLE_TEMPLATE_BODY = SECTIONS.map((s, i) => `${SECTIONS.length === NUMERALS.length ? NUMERALS[i] : i + 1} · ${s.title}: [Pass / Fail] — [Reason]`).join("\n");

/**
 * audit_rubric.md §2, word for word except one heading: the doc's "TradeZella Tags:" reads "Tags:",
 * so no TradeZella copy ships (CLAUDE.md non-negotiable 5; Ikram, 28 Nov 2026, Q151). A lab test
 * checks it against the doc with only that change.
 */
export const FULL_REVIEW_TEMPLATE_BODY = `TRADE REVIEW: [Pair] [Session] [Setup Tag] 🔥

Overview:
- Model: [SLQ | Traditional SMC | SMC 2.0]
- Setup: [exact setup tag]
- Variation: [London V1 / London V2 / NY V1 / NY V2 / n/a]
- Direction: [Long | Short] — [with | against] M15 bias
- Market Context: [SMC: M15 phase + bias | SLQ: M15 direction → pro trend / counter trend] | [Liquidity swept: Asia H / Asia L / London H / London L / none] [+ PDH / PDL taken → pd swept] | [POI type — SMC only] | [Execution window]
- DXY: [level swept — session / daily / weekly, high or low] | [M15 close back inside at HH:MM, before entry: yes / no]
- FRVP: [LVN / VAH / VAL / none]

Setup Details:
- Entry: [Price] (Limit at M1/M5 [OB | FVG])
- Stop Loss: [Price] ([X.X] pips) | Lots: [X.XX] | Risk: [X.XX]%
- Target: [Price] ([SLQ Option 1: 2R fixed | SLQ Option 2: opposing Asia | 50% 5R → 25% M15 level → 25% external swing])
- Result: [+/− X.XR]

Rating: ⭐ [X/5] [+ A+ FRVP]
⭐ 1 Context & Window: [Pass / Fail + reason]
⭐ 2 Liquidity & DXY: [Pass / Fail + reason]
⭐ 3 Trigger & Location: [Pass / Fail + reason]
⭐ 4 Execution & Risk: [Pass / Fail + reason]
⭐ 5 Management: [Pass / Fail + reason]

Tags:
- Model: 
- Trend: (Traditional SMC / SMC 2.0 only)
- Setups: (SLQ: setup + pro trend / counter trend [+ pd swept])
- Session: 
- Premium/Discount: (Traditional SMC / SMC 2.0 only)
- Point of Interest: (Traditional SMC / SMC 2.0 only)
- News: 
- Execution Window: 
- Mistakes: 

Key Takeaways:
- Lesson 1:
- Lesson 2:
- Missed Opportunities:
- External / Psychological Factors:`;

export const NOTE_TEMPLATE_LIBRARY: readonly NoteTemplateSeed[] = [
  { key: "memo", name: MEMO_TEMPLATE.name, src: MEMO_TEMPLATE.src, kind: "day", body: MEMO_TEMPLATE.body },
  { key: "star-table", name: "Trade review (star table)", src: "audit_rubric.md §1 (star names) · design-direction.md §2.7 (layout)", kind: "note", body: STAR_TABLE_TEMPLATE_BODY },
  { key: "full-review", name: "Trade review (full)", src: "audit_rubric.md §2", kind: "note", body: FULL_REVIEW_TEMPLATE_BODY },
];
