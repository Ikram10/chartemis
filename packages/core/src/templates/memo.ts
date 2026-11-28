/**
 * The Pre-Market Bias Memo (audit_rubric.md §3, verbatim; a lab test checks it against the doc): the
 * day note template Today offers to start a plan (4D-i). A template, so the app reads it through
 * `lib/models/templates.ts` only (CLAUDE.md non-negotiable 1).
 */
export const MEMO_TEMPLATE = {
  name: "Pre-Market Bias Memo",
  src: "audit_rubric.md §3",
  body: `PRE-MARKET BIAS MEMO — [Day, Date]

📅 News: [events + UK times] → [Session status: clear | no entries X–Y | session blocked] · Warnings (not rules): [events]

💵 DXY
- HTF draw: [Daily — PDH/PDL, PWH/PWL, Daily FVG/OB]
- M15: [phase + bias]
- Liquidity map: [Asia H/L, London H/L, PDH/PDL, PWH/PWL, M15 equal highs/lows — which are already swept]
- Needed for confirmation: [EUR/USD long = DXY sweeps X high | EUR/USD short = DXY sweeps X low | USD/CAD mirrors DXY] — M15 close back inside before entry

🇪🇺 EUR/USD
- HTF draw: [PDH/PDL, PWH/PWL, Daily FVG/OB]
- M15: [phase] → bias [long / short]
- Asia range: [H] / [L] → swept: [none / high / low / both]
- Key POIs (M15): [strong / broad, with levels]
- FRVP: [LVN / VAH / VAL levels]
- Eligible models: [SLQ / SMC / SMC 2.0 + why, per playbook §4]

🇨🇦 USD/CAD
- (same structure)

🎯 Plan
- London: [model + scenario + trigger to wait for]
- New York: [model + scenario, London H/L to watch]
- Invalidation: [what kills the bias]`,
} as const;
