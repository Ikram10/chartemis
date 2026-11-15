# Handoff — where Chartemis stands (14 Nov 2026)

## Done (in claude.ai, before Claude Code)
- Name, brand and slogans; design tokens (both themes, WCAG AA checked).
- Master plan (now v3 in `docs/master-plan.md`).
- Gate D v1 mockups: 8 screens (images in `docs/design/mockups/`, live canvas https://claude.ai/artifact/V7mjaYM4obQaHkbyZuegxQ). Verdict: functionally right, **visually generic, Greek theme weak**. Replaced by the v2 direction.
- Feature-parity research: `docs/research/feature-parity.md` (75 TradeZella features + 11 from rivals, formulas, 8 accepted decisions).
- Design direction v2: `docs/design/design-direction.md` — TradeZella layout, Chartemis skin, mythos at signature moments, design in code.

## Decided on 14 Nov
- Phases renumbered 1–6. Phase 1 = foundation + design lab (Gate D happens in code).
- Full TradeZella parity; layout near-identical; plain labels.
- All 8 research decisions accepted (see the parity doc). Price-data source still to research.

## Next actions, in order
1. **Ikram:** finish `SETUP.md` steps 1–6 and drop TradeZella screenshots into `design/reference/tradezella/`.
2. **Claude Code, plan mode:** read CLAUDE.md and this file, summarise the project back, list gaps or contradictions in the docs, then refine `docs/phases/phase-1.md` with Ikram.
3. Build Phase 1A → 1B → 1C. Dashboard and Trade page first in the lab.
4. Research an M1 price-data source (EUR/USD, USD/CAD, DXY) and record the decision before writing the Phase 4 spec.

## Open questions (ask Ikram when they matter)
- Exact TradeZella layouts for any screen without a reference screenshot.
- Price-data source (decision 1).
- Whether the old `packages/core` code still matches the current playbook (rules-auditor will check).

## Model use
Claude Fable 5.2 is included in Pro until 07:59 UK, Monday 17 Nov (up to 50% of the weekly limit, one free reset under Settings → Usage). Use it for: the plan-mode review of these docs, the design system (1B), and the Dashboard and Trade page lab screens. Switch with `/model`. Use Opus/Sonnet for scaffolding and routine work.
