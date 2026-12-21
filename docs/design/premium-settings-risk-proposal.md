# S4 · Settings → Risk design proposal

21 December 2026 · Proposed for Ikram · Based on main `ca5b8002`

## Decision requested

Approve a fixture-only preview that makes each limit easy to scan, keeps its switch beside the value and shows the matching monetary amounts alongside the form from 960px. Retain the shared autosave behaviour. This decision covers Risk only. A signed-in change requires a separately approved preview and PR.

Follow [the premium benchmark, Settings item 7](premium-overhaul.md), [Variant C and the open decisions](premium-overhaul-decisions.md) and [design direction](design-direction.md). S3 Live, Focus mode and reusable journal sections are independent. The decisions record takes precedence over historical roadmap references to explicit Save. D3 remains open. No trading rule, starting value, calculation, account scope or validation contract changes here.

## What the trader sees

Use the existing Settings frame, Risk title and all-account description. Keep the current Settings navigation and hide the page-level view-mode switch as today. A change of balance in the illustration must never look like a change to the accounts governed by the rules.

```text
Risk
Your risk rules for every account. A rule that is off is never applied.

[Save status and recovery]     [Template] [Undo]       In money
                                                      On [balance source]
Per trade                                             Balance         [amount]
Risk per trade                     [       %] [switch] [existing summary lines]
Discretionary trades               [       %] [switch]
Orders                                        [switch]
Stop                                          [switch]

Per day and open risk
Daily stop                         [       %] [switch]
Trades per day                     [  count ] [switch]
Open risk                          [       %] [switch]

Drawdown
Drawdown rule                                 [switch]
  Trigger                          [       %]
  Reduced risk                     [       %]
  Recovery                         [       %]
```

The diagram shows alignment. Retain the existing rule titles and accessible input names. Move numbers out of sentences into a Risk-only row layout. Use these supporting labels in the preview.

| Rule | Supporting text |
|---|---|
| Risk per trade | Maximum share of the balance per trade |
| Discretionary trades | Maximum risk on a trade you flag as discretionary |
| Orders | Limit orders only |
| Stop | Set the stop with the order and never widen it |
| Daily stop | Stop trading for the day at this realised loss as a percentage of the day’s starting balance |
| Trades per day | Maximum trades per day |
| Open risk | Maximum risk across all open positions |
| Drawdown rule | Cut risk at this drawdown from the equity peak. Restore it when the required share of the deepest drawdown is recovered and the drawdown is below the trigger. A new equity peak starts it over. |

Keep drawdown as one switch controlling three labelled values. No new recommendations or example limits.

### Layout and controls

- Keep the existing three sections, their order, quiet surfaces, tokenised separators and Inter tabular figures. Use the selected theme tokens for focus, selection and actions. Use foreground text with the warning icon for validation. Avoid extra cards and colour-coded on/off text.
- At 960px and above, place the form and 320px In money rail in the existing wide frame. Use a flexible form up to 640px, a 24px gap on wide screens and 16px at narrower widths. Centre the pair. Allow supporting text and actions to wrap. Use a form container query below 480px to stack controls below labels, retaining the rail beside the form. Allow the form to shrink to 288px with the navigation expanded. At 960px verify the shell leaves at least 624px for the pair including the gap. Use a container query on the pair’s wrapper. If less is available, stack the rail below the form to avoid clipping and flag this exceptional case in preview QA.
- Below 960px, place In money after the form in document order. On a 375px phone, put the switch at the right of the label, with the field below. Avoid horizontal scrolling or a second set of inputs. Allow long errors, account names and localised figures to wrap.
- Rows have a 60px minimum height. Numeric fields use 128px including the visible unit, right-aligned figures and existing input semantics. Override NumberInput’s current 80×32px styling only in premium Risk. Wrap the field and its external suffix together in 128px. Use 38px input height on desktop and 44px on mobile or coarse pointers. Open risk uses % without the sentence period. Counts have no percent suffix. Provide at least 44×44px interactive targets and 16px input text below 640px and on coarse pointers. Preserve keyboard access, visible focus, accessible units, switch names and error associations. Turning a rule on retains the existing starter logic and focus behaviour. Turning it off disables its dependent fields and removes its applicable monetary lines.
- Keep the save bar above the form. Clear the real sticky header at both sides of 768px. Keep the rail sticky only when it fits the available height. Scrolling to a validation target must reveal the field and its message. Changing width must preserve focus, partially typed decimals and the same store instance.

### In money

The current layout switches at xl. Shift to 960px only for the approved Risk preview, including its sticky rail. Use the existing RiskSummary, riskSummaryLines, tradesPerDayText and formatting helpers. Show the account name, balance and the existing applicable values. Follow the existing store as edits commit. Never derive money from a separate copy of the percentages. Preserve the current loss signs and percentage-to-fraction conversion at the existing input boundary.

| Case | Expected behaviour |
|---|---|
| One balance | Show its name and currency. No redundant picker. |
| More than one | Reuse the local On selector. Changing it changes only the illustration. No settings save, undo entry or global account switch. |
| No balance | Keep the existing clearly labelled example balance. Never present it as an account. |
| All rules off | Keep the empty guidance and existing template entry point. Do not enable a rule automatically. |
| Privacy | Mask balances and money, including any accessible or tooltip equivalents. Preserve the current visibility of editable rule values. |

## Saving and recovery

Risk, Sessions and News share one settings document. Instruments has its own document. Follow the existing `store.tsx`, `parts.tsx` and SaveBar behaviour. The current store schedules a send after 600ms. Preserve the actual commit triggers, including leaving a numeric field. Keep the existing signed-in beforeunload warning. Do not introduce the D3 in-app leave guard, explicit Save, Discard or new keyboard shortcuts.

| State | Presentation and test |
|---|---|
| Editing | Keep the existing editing cue. A field still being typed must not imply persistence. |
| Saving and saved | Use “Saving…” and “Saved” in one polite status region through an opt-in SaveBar presentation prop. Leave shared STATUS_TEXT unchanged. Announce without moving the fields. Retain the lab simulation indicator. |
| Invalid here | Keep “Not saved: fix the problem marked below.” Associate the error with its field and preserve the entered value. Confirm the invalid settings document is not sent. |
| Invalid elsewhere | Identify the blocking page and keep the route to it within the lab. Verify cross-page recovery without losing the Risk changes. |
| Failed | Show “Save failed” and Retry in premium Risk. Append the failure reason only if one is available. Keep legacy wording elsewhere. Exercise a successful retry with the same edit. |
| Conflict | Show the existing conflict reason or “Your settings were changed in another tab.” Keep Show the latest. In the lab this only clears the simulated conflict. Verify the real reload separately in live QA. Never present Retry as permission to overwrite a newer revision. |
| Template and Undo | Apply the template directly with the existing scope and page-specific Undo. Reapplying an identical template creates no Undo entry. Confirm keyboard undo in an input edits that field. Avoid duplicating the empty-state template action. |

## Preview boundary and work split

1. **After proposal approval**, the UI owner uses an isolated branch and explicit lab-only activation through `useLabPremiumPreview()`. The shared Risk components default to existing behaviour. The signed-in design hook alone cannot gate this preview.
2. Reuse `/lab/settings/risk?design=premium`, the registered 375px capture and `/lab/settings/risk/empty?design=premium`. Keep the corresponding unflagged routes unchanged. Make the empty premium preview wide like the live and populated routes. Keep the legacy empty route unchanged. Explicitly register `/lab/settings/risk/empty?design=premium`. Add scoped captures to `apps/web/src/lab/routes.ts` for empty and critical recovery states.
3. Expected UI files under `apps/web/src` are the two lab Risk pages, `components/trading-settings/risk-page.tsx`, `risk-summary.tsx` and narrowly scoped presentation options in `parts.tsx`. Use a Risk-only row composition or an opt-in RuleRow layout. Keep NumberInput commit behaviour and split the merged drawdown issues by trigger, reduced and restore keys with distinct IDs and aria-describedby associations. Retain the group-level message for risk.drawdown. Preserve the existing shared row behaviour elsewhere. Reuse the existing settings components and template fixtures. Keep lab-only data and simulations in `lab/trading-settings-lab.tsx` or a dedicated Risk fixture wrapper.
4. The current lab backend simulates success. Use isolated deterministic fixtures for slow, failed-then-retry, conflict, multiple balances and cross-page invalid states. Exercise the real store transitions through its existing backend interface. Do not force a status label independently of the underlying state. Keep ordinary lab navigation on its existing shared store. No customer data, network persistence or invented trading rules.
5. **After preview acceptance**, Codex owns a separate signed-in PR. Preserve `app/(app)/settings/(trading)/risk/page.tsx`, AppSettings, summaryBalances, loading and error boundaries and the independently loaded RiskCapTagCard slot following Drawdown. Keep its Mistakes tag action separate from settings autosave. No server imports in the lab. Verify authorised local users, persistence across reload, multi-account privacy, stale revisions and cross-page validation before promotion.

## Acceptance and handoff

- Compare Midnight and Marble at 375, 767/768, 959/960, 1024, 1280, 1440 and 1920px. Check actual 200% zoom, reduced motion, sticky clearance, long text, keyboard order, focus recovery and zero horizontal overflow. Run axe and check that no hidden duplicate controls enter the tab order.
- Confirm the pair fits at 624px of available width and stacks below that minimum. Verify the premium saved state reads “Saved” while the unchanged legacy bar reads “All changes saved”. Enabling drawdown focuses its trigger field.
- Cover every state above. Exercise switches, empty-to-template and Undo, discretionary validation, daily loss sign, count input and all drawdown fields. Compare the monetary output to the existing helpers using fixture values. Check that changing the illustration produces zero writes.
- Add focused Playwright coverage in `apps/web/e2e/lab-premium-settings-risk.spec.ts`. Keep existing `lab-trading-settings.spec.ts`, `lab-settings.spec.ts`, mobile, shell and risk-summary tests green. Exercise Sessions, News and Instruments for shared-control regressions.
- Run typecheck, lint, unit tests, build, affected browser specs and both-theme captures. Report exact fixture URLs, screenshots, checks, limitations and the changed-file list. Obtain an uninvolved review and Ikram’s visual acceptance before live work.
- Revert or disable the preview at its lab boundary if parity fails. Do not modify `packages/core`, Supabase, signed-in loaders, shared persistence behaviour or other Settings layouts in the preview.

**Recommendation:** approve the Risk fixture preview with autosave preserved. Evaluate D3 separately across all affected pages. No date, app deployment or live approval is implied.