# S5 · Reports Performance proposal

21 December 2026 · Design decision for Ikram · Baseline `ca5b8002`

## Recommended scope

Approve **S5A, a fixture-only visual pass on Performance**. Keep the existing Performance page, net result, metric choices, controls and destinations. Use two equal charts with the current cumulative and period net defaults. Preserve the existing statistical Overview as a distinct destination.

[Benchmark D, Reports item 5](premium-overhaul.md) describes a wider destination. [Decision P6](premium-overhaul-decisions.md) requires separate tickets for Reports restructuring and new analytical functions. The proposed split makes that distinction visible before anyone builds a preview.

| Stage | Scope | Approval boundary |
|---|---|---|
| S5A | Performance layout, chart readability, controls, accessible small-screen navigation within the page and figure presentation using existing data | This proposal requests permission for the fixture preview only |
| S5B | Report-wide navigation with Performance, Overview, Edge, Discipline, Compare and Calendar, grouped specialist destinations, saved links, recaps and exports | Separate navigation design and route inventory required |
| S5C | Average R by session as the second default, Discipline and Rules vs results sections, same-date discipline series | Separate analytical specification and approval before implementation. Split independent analytical functions into their own tickets |
| Live | Promote only accepted previews against real account scope, permissions, loading and error states | Separate Codex PR after visual acceptance |

Planning can run in parallel. Keep fixture previews in the approved order, with Risk before Performance. S5A does not change other Reports pages, filters, shell navigation, URLs, storage, exports, core maths or account selection. Existing chart comparisons remain usable. Do not display unavailable sections, dummy charts or placeholders for future features.

## Proposed fixture layout

Start at `/lab/app-shell/reports/performance?design=premium`. The benchmark names the Reports Overview route for navigation. This preview targets Performance only and leaves Overview intact. Keep the existing report header, period, filter controls, account context, view mode and Reports navigation. The component below occupies only the report body.

```text
Net result · [period]                          [trades] · [W / BE / L]
[formatted result]

[Net result, cumulative]   [Add metric]       [Net result]          [Add metric]
[Day] [Week] [Month]                          [Day] [Week] [Month]
  cumulative series with zero reference         signed period bars
  value, period and count on inspection         value, period and count on inspection

[Summary] [Trades] [Trading days]
[selected section's existing figures, definitions, units and links]
```

- Preserve the net result lead card and its mode-aware label. Retain all figures in each existing section. Keep the internal values `summary`, `trades`, `days`. Move Trades ahead of Days and rename Days to Trading days only in the gated preview. S5A shows three sections. Discipline and Rules vs results require later approval under P6. Summary opens by default. Do not duplicate metrics from Overview.
- Replace the current xl viewport breakpoint with a container query on the gated chart pair. With **1,000px of report content** or more, show two equal columns separated by 24px. Target a 340px overall panel at normal density including controls and legend. The existing plot alone is 280px. Size the plot to the space left by the controls and validate readability. Below 1,000px stack in reading order. Measure after both navigation areas and gutters. At high zoom or with wrapped controls, allow the panel to grow rather than clipping the plot or creating an inner scrollbar.
- Use Variant C tokens, 12px panel radii, 20px desktop padding, Inter 16px headings, 12px chart axes and tabular figures. Use 44px section tabs. Under 640px, replace the section strip with one labelled picker controlling the same selected panel. Keep mobile and coarse-pointer targets at least 44×44px and input text at least 16px. Preserve chart choices, grouping, secondary metrics and selected section across resizes without duplicate mounted charts.
- At 375px put controls on separate lines as needed. Keep both charts, full labels, range and sample counts available. Collapse the figures to one column when necessary. Preserve the current muted treatment and explanation for small samples. Keep labels and values together and allow long units and unavailable reasons to wrap.

## Chart and data contract

Use the existing `ReportsProvider` selection and `ReportsFigures`. Both charts and all figures reflect the **same filtered population**. Do not create a second filtering path or fetch a larger unfiltered fixture. Keep both metric selectors independent and preserve Add metric, its second axis, legend and removal control. Day, Week and Month affect only their own chart. Keep the current seven time metrics and their existing view-mode labels.

| Existing source | Preserve |
|---|---|
| `performance-tab.tsx` | Net result, period, trade and outcome counts, all Summary, Trades and Days figures, definitions, sample warnings, units, best/worst links and null states |
| `metric-chart.tsx` and `lib/reports/figures.ts` | Ordered day/week/month points, cumulative and period net, win rate, trade count, profit factor, expectancy and average win/loss ratio. Use each metric’s actual denominator where available, including `expectancyTrades` |
| `stat-parts.tsx`, view mode and size context | Keep money, percent, R, gross steps and privacy semantics. Preserve existing fallbacks for mixed currencies, unavailable base and incompatible size units. Never reinterpret gross steps as net R |
| `reports-context.tsx` and the app-shell fixture | Existing day and trade destinations, period label, query handling, filter scope and empty results. Preserve URL encoding and keep preview navigation inside the lab |

Use brass for the cumulative R hunt line and the established palette for signed results. Retain explicit signs, a zero reference and colour-blind alternatives. Keep available definitions and meaningful sample counts adjacent or accessible in the relevant inspection state. Display an unavailable value as unavailable. A trade without R must never become a zero-R observation. Do not change the breakeven band, denominators, small-sample thresholds or stored results.

Use a raised tooltip with the period label, formatted value and count. For two series, show each name and unit unambiguously. Provide equivalent keyboard, focus and touch access to point information, with an accessible data alternative where needed. Keep privacy-sensitive amounts and sizes out of tooltips, screen-reader text and DOM attributes in privacy mode. Test an already-open tooltip while switching modes. Respect reduced motion.

## Boundaries for later proposals

**S5B.** First map every current Reports navigation target, direct and saved URL, export, recap, specialist report and filter carry-over rule. Keep the statistical Overview. Do not assume Edge and Discipline are current route names. Preserve Compare’s independent group filters and Calendar’s own controls. Test Back and Forward, active states, deep links and reachability before considering a new navigation hierarchy.

**S5C.** The current Performance fixture supplies a performance body without a session breakdown. Its time-series points have no discipline payload. Before proposing a new default, compare existing session report and analytics helpers against the filtered trade set. Specify eligible trades with R, missing session, sample size, account boundaries, date basis, nulls and rounding. Session is categorical and must have no Day/Week/Month switch. Keep explicit R units and preserve access to the period net series.

For Discipline, establish the existing saved-grade population, decided-section denominator, discretionary separation and same-period alignment. For Rules vs results, use the approved four labels and keep existing keys. Reuse established definitions only. Do not derive grades from profit, infer a missing grade or invent a score. Resolve any mismatch through a separate ticket before showing a figure.

## Implementation boundary after approval

1. Use a dedicated UI branch. Inspect `apps/web/src/app/lab/app-shell/reports/lab-live-reports.tsx` and `components/reports/live-reports-view.tsx`. Pass an explicit default-off `performancePreview` prop from `lab-live-reports.tsx` only for the Performance tab, through LiveReportsView to PerformanceTab. In the client, call `useLabPremiumPreview()` unconditionally and require both the prop and hook result. Forward that combined value to MetricChart. Neither the legacy lab nor signed-in callers pass the prop. The lab hook alone would also activate on the legacy premium URL.
2. Restrict presentation work to `apps/web/src/components/reports/performance-tab.tsx`, `metric-chart.tsx` and small local components where necessary. Keep shared defaults, legacy `/lab/reports/performance`, unflagged shell, signed-in `/reports/performance` and other report bodies unchanged. No global chart-theme or analytics edits.
3. Reuse the registered premium capture in `apps/web/src/lab/routes.ts`. Add targeted phone and filtered cases. Use existing November fixtures, including the EUR/USD short selection from 2–13 November 2026, with the original encoded symbol. Use actual fixture outputs for small, empty and unavailable cases. Any missing coverage must be called out before promotion.
4. Add a focused `apps/web/e2e/lab-premium-reports-performance.spec.ts`. Run existing `app-shell-reports.spec.ts`, `lab-reports.spec.ts`, `lab-reports-2.spec.ts`, mobile and shell checks. Verify both flag states on both lab routes, including `/lab/reports/performance?design=premium` in `lab-premium-header.spec.ts`. Compare both premium and legacy output with the same filters. Keep existing statistical assertions intact.

## Acceptance and handoff

- Verify Midnight, Marble, privacy, colour-blind mode and reduced motion. Capture at 375, 768, 1024, 1440 and 1920px. Measure the actual report body at 999 and 1,000px with expanded and collapsed navigation. Test real 200% zoom separately from viewport simulations.
- Verify both independent chart selectors, grouping, add/remove comparison, keyboard and touch inspection, empty and one-point charts, missing R, zero and negative values, mixed currency, sample counts below and at ten and unavailable ratios. Check all section values, Best day, Worst day, Largest win and Largest loss links against the unchanged fixture.
- Assert no sideways overflow, clipped axes or overlapping controls. Preserve focus and selection across the phone picker boundary. Run axe and verify human-readable chart alternatives. Capture console errors and confirm fixture links never reach signed-in pages.
- Run typecheck, lint, unit tests, production build, affected browser tests and both-theme captures. Reconcile any unrelated changes. Include screenshots, fixture URLs, counts, exceptions and the exact independent review SHA. No live promotion without Ikram’s visual acceptance.

**Decision for Ikram:** approve S5A only. Keep the current two time-series defaults during the visual preview. Review the proposed session default, discipline analysis and report-wide navigation independently under P6.