# S3 Live Notebook implementation plan

Proposed for Ikram on 21 December 2026. Codex owns live delivery. This is a planning document. No live route or persistence change is enabled here.

## Release boundary

Promote the [approved S3A and S3B design](premium-notebook-proposal.md) together in one signed-in PR. Start the implementation branch from fresh main after Ikram accepts both previews, #238 lands in #237, and the consolidated #237 passes independent review and merges. Reconcile the final diff before coding. The planning baseline is main `ca5b8002` (#236), plus the proposed navigation at #238 `500f6222`.

Keep S3C Focus mode and S3D reusable journal sections separate. Neither blocks S4 Settings Risk planning. No schema, RPC contract, storage policy, trading rule or core maths change is proposed. Escalate any demonstrated dependency separately. No deployment is authorised.

## Build in this order

### 1. Protect edits across navigation

At the planning baseline, `apps/web/src/components/notebook/use-note-save.ts` debounces for 800 ms. Cleanup starts a save without awaiting it. A failure can arrive after the component that owned the recovery state has gone away. A refusal also replaces pending text with the submitted draft, even if the user typed again. In `note-panes.tsx`, DayPane has its own timer and calls save again immediately after setting React revision state. Test that second request with the first response deliberately delayed.

Use a client-side save coordinator that survives document and signed-in route changes. Evaluate mounting a small provider at `apps/web/src/app/(app)/layout.tsx` alongside the existing providers. Keep it passive outside the Notebook. Bind it to a verified signed-in identity. Do not retain private text in browser storage, query strings, telemetry or logs.

- Key pending work by user and document kind with stable identity. Use the trade ID before a note exists, the note ID for personal or session notes and the journal date for daily entries. Include the relevant account or session scope without changing which accounts the journal covers. Prevent a second editor for the same persisted note from starting a competing queue.
- Keep the last acknowledged ID and revision, the submitted snapshot, and the newest unsaved snapshot separately. Permit one mutation per document at a time. Coalesce later edits, preserve moves and advance revisions only from successful responses. Route Favorite, Move, Trash and restore through the same ordering rules. Never send a stale queued edit after deletion.
- Replace the automatic revision adoption in `note-panes.tsx` (`useLatestRev`) for coordinated editors. A refreshed revision must travel with its matching body. If a second device saved, preserve the local draft and show the conflict before allowing another mutation. Never attach a newer server revision to older local text.
- On blur or navigation, drain queued work promptly. Do not require confirmation for a healthy save. Keep the queue alive for browser history and route transitions that bypass link handlers. On return, reconcile with loaded data before hydrating the editor. A stale route response must never replace a later edit.
- On transient failure retain the newest text and offer retry. On conflict, refusal or an ambiguous commit, preserve that text and reconcile by stable ID and revision before writing again. Do not automatically overwrite a newer server version. Offer a readable recovery view, copy and explicit discard before destructive reload. Notify the trader even if the source editor has unmounted.
- On account or authentication changes, block cross-identity retries and never reveal draft contents to the incoming user. Resolve pending work before an intentional sign-out or destructive switch. Ikram approved temporary session recovery on 21 Dec 2026 ([handover](https://github.com/Ikram10/chartemis/issues/243#issuecomment-7910506850)). On session loss lock unsaved drafts in this tab’s memory, hide the workspace and stop new sends. Only resume after the server verifies the same user and allowlist membership. Clear private state on a different identity. Never expose draft text, copy controls or note labels while locked. Keep beforeunload protection while work is outstanding. Forced tab closure, process loss and session expiry cannot guarantee recovery with memory alone.
- Scope the initial change to Notebook consumers. Test shared Trade detail behaviour explicitly. Keep the daily payload and server action distinct from rich notes, including the immutable first-save time. Use the returned revision directly for the next queued daily save.

### 2. Publish the first successful save

Bridge `use-note-save.ts`, `note-editor.tsx` and `note-panes.tsx`. Allocate one UUID on the first real edit of an unwritten trade. Keep it through retry, delayed navigation and return. The existing `lib/notebook/actions.ts` action accepts the ID and returns a revision. Publish the pair from the client on success. Show Favorite and More only once persisted. Carry the latest revision into the next action immediately, without remounting TipTap or resetting selection and undo. A lost response must lead to reconciliation before another create. Verify exactly one row per trade locally.

If another client created the trade or session note, the submitted UUID may never have existed on the server. Migration 0027 refuses duplicate and trashed creates with 23514. The existing action exposes a refusal without a distinct duplicate flag. On creation refusal, check the authorised trade or session association as well as the proposed UUID. Do not match translated error text or assume every refusal means duplicate. If a note exists, stop creation, show the preserved draft alongside it and offer Restore for a trashed note. If reconciliation fails, keep the draft recoverable. Never blindly retry a refused create.

### 3. Connect approved UI to signed-in data

- In `apps/web/src/app/(app)/notebook/notebook-page.tsx`, use the real NotebookFrame, pane, templates, skeleton and action paths. Enable the two approved experiences together. Keep the lab query gate, in-memory datasets and simulation flags confined to the lab. Preserve the existing signed-in URL contract and protect deep links.
- Distinguish a failed grade lookup from confirmed absence. Preserve framework redirects and errors that must propagate. Use stored snapshots, account activity and missed status. A failed lookup shows Grade unavailable with no Grade action and leaves the note usable. Verify archived, discretionary, backtest and sample cases, missing R, breakeven, execution stars, instrument units and privacy.
- Respect selected live accounts in Trade Notes, existing active-account semantics for daily summaries and separate backtest context under All notes. Do not leak a hidden account through search, pinned rows or recovery. Replace the outdated 500-trade message with accurate scope guidance. `MAX_TRADES_READ` is 20,000 while `NOTES_READ` is 500. Search the whole loaded folder, show cap notices and never promise unloaded results.
- Preserve the 312px pane, 960px sheet switch, 768px header switch and a single editor through layout changes. Verify folder-specific anchors independently of the active document. Reconcile real action results and cache refreshes without rebuilding the full trade list on each keystroke. Check the existing Trade detail Notes and Strategy tabs, weekly review, Templates and Backtesting destinations.

## Acceptance evidence before promotion

| Check | Evidence required |
|---|---|
| Save ordering | Deterministic fake timers and controlled promises for all A–F scenarios in proposal §10.3, including edit during failure, two documents, daily saves, stale return data, browser Back/Forward and account switches. Assert payloads and revisions. |
| First save | §10.4 success, transient retry, lost acknowledgement, conflict, refusal, edit during creation, immediate Favorite and navigation. One persisted row and the latest body after reload. |
| Concurrent clients | Two authenticated contexts for one user. Save from B, refresh A while A retains older text, then edit A. Expect conflict protection and no overwrite. Test concurrent trade and session creation, trashed duplicates and Favorite or Move during a pending edit. |
| Local authenticated QA | Two local users, multiple accounts, archived and backtest examples. Exercise CRUD, templates, journal, image upload and access isolation with local Supabase. Verify denied cross-user reads and writes and no private content after switching identity. No remote writes. |
| Browser | All nine proposal views in both themes. Test 375, 767/768, 959/960, 1024, 1440, 1920 and 2560px, actual 200% zoom, reduced motion, privacy, colour-blind mode, axe, keyboard focus, touch targets and no overflow. Distinguish viewport approximations from browser zoom. |
| Editor continuity | Type, select text, expand the summary, collapse and reopen navigation, open and dismiss the sheet, then cross 960px in both directions. Assert the same editor node, text, selection, undo history and sequential revisions. |
| Navigation | Assert zero mounted entries in collapsed folders, an initial 100 for large lists, a pinned or reachable late active entry and keyboard Show more. Confirm the previous first link keeps its viewport offset after Show earlier. Search, clear, folder switch and return with a different active note at 350, 950, 1,500 and near end where practical. Assert offsets, earlier/later access and bounded restoration. Exercise scrolling and button activation independently. |
| Performance | Production build at 1,000 and 20,000 entries. Report cold and warmed measurements, sample count, median, maximum, slow frames and mounted rows. Compare against §5.3 targets of under 100 ms switch, 50 ms input and 16.7 ms frame. Report results-ready latency separately. |
| Regression | Typecheck, lint, unit tests, build, Notebook, mobile, shell, header and Trade detail Playwright specs, both-theme captures and Linux CI. Exercise lab premium on and off and confirm that both Trade detail tabs are unchanged. Run applicable UI, UX and server checklists. State missing evidence explicitly. |

## Delivery and rollback

Keep save safety, first-save identity, UI promotion and verification as separately reviewable commits. Exercise a real failure before integrating the UI. Keep existing signed-in behaviour available until the acceptance matrix passes. If a blocker remains, hold promotion and retain the approved lab previews. For a post-merge regression, propose a reviewed code revert for Ikram, preserving saved rows and resolving pending drafts before reload. No database rollback is expected.

Request independent review from an uninvolved agent under AGENTS.md. Record the tested SHA, changed files, local evidence, omissions and unresolved findings. Ikram decides preview acceptance, implementation approval and merge. Separate code status from deployment status in the handoff.