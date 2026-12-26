# V2 AI: low-cost AI in Chartemis

24 Dec 2026 · Goal (Ikram): add AI at minimal cost, and only where it gives a useful feature. The research and the full plan are in the Claude Doc [Low-cost AI for Chartemis](https://claude.ai/artifact/E7rwMZyy3Po4DCKBM9MK4G).

## Order (Ikram, 24 Dec 2026: "Review pack, then PC trial")

| Step | What | Status |
|---|---|---|
| 1 | **Copy summary**: one trade, week or monthly recap as text, to paste into any AI assistant | Built, below |
| 2a | **PC trial**: 15 of your rough debriefs through a local model, before any app code | Passed (26 Dec 2026), below |
| 2b | Trade debrief in the app (a local model drafts the note, missed rules and tags; you approve each one) | Preview built (Ikram, 26 Dec 2026: "Build the preview"), below. The live Grade page needs its own approval |
| 3 | A read-only Claude connector | Not approved yet |

Left out on purpose: chart reading, market predictions, trade ideas, AI recaps in place of the computed ones (master-plan §1: figures stay computed and auditable).

## Step 1: Copy summary (no AI code, no migration)

- **Where:** the trade page, the Weekly review and each monthly recap (weekly recaps became the Weekly review, 26 Dec 2026). One button, "Copy summary", the last tool in the page's toolbar (Ikram, 26 Dec 2026: moved there, and renamed from "Copy for AI"). The app sends nothing anywhere: it only fills the clipboard.
- **What:** plain text with headings. First how to read it (use only these figures, a trade with no stop has no R, judge the rules apart from the result, no predictions), then the figures, then three questions.
  - **Trade:** result, plan, timing, the stored grade, each missed rule with your reason, tags, emotion, your rating and your note (the newest text in the tab, saved or not).
  - **Week:** the week's figures, the change since the week before, results by model and setup, days, missed rules with their cost and counts, insights, last week's rule to watch, your Keep / Stop / Try and rule to watch, then every trade.
  - **Recap:** its figures, models, setups, rule breaks, mistakes and insights, then every trade.
- **Rules it keeps:**
  - every figure is the one on the screen, through the same formatters, and grades come from their stored snapshots;
  - a trade with no R says so, never 0R; samples under 10 are marked; discretionary trades are named as such;
  - account names are never included; the week holds R only; a recap holds money only with one known currency (Q93);
  - trades and days inside the breakeven band are marked breakeven;
  - **privacy mode** leaves out money, size and everything you typed (notes, reasons for a missed rule, your written review); your rules and tags stay. For a week or recap the server doesn't read the notes at all, if this tab or another one is private;
  - the week's and recap's trades are read when you press Copy. If they can't be read, or no longer match the figures on the page, nothing is copied and the button says why;
  - a note over 1,500 characters is cut in a week or recap (marked), and kept whole on a trade.
- **Code:** `apps/web/src/lib/review-pack/` (`pack.ts` the text, `period.ts` the shapes, `actions.ts` the read), `components/copy-pack-button.tsx`, `components/trade/trade-pack-button.tsx`. Tests: `lib/review-pack/*.test.ts`, `e2e/lab-review-pack.spec.ts`, and one signed-in journey in `e2e/real-db/journeys.spec.ts`.
- **Lab:** `/lab/app-shell/trade/16-nov`, `/lab/review/2026-11-09`, `/lab/reports/recaps/monthly-2026-11-01`.
- **Carry on if** you use it for two weekly reviews and the answers tell you something you hadn't seen.

## Step 2a: PC trial (outside the app)

15 trades, each with your rough lines and the rules, tags and emotion you would have picked, run through Gemma 4 12B in Ollama on your PC, then Gemma 4 26B (16 to 19 GB) if that isn't good enough. Qwen4 35B is a 37 GB download, which leaves the PC (16 GB card, 32 GB memory) little room, so it is a last resort. Pass marks:
- no rule or tag outside your own lists, and no made-up facts;
- at least 80% of the missed rules it suggests are right;
- an answer within 10 seconds once the model is loaded.

If no model passes, the debrief isn't built.

**Result (26 Dec 2026): Gemma 4 12B passed** on 15 made-up trades written by Claude: 15 of 15 answers usable, nothing outside the lists or made up, 14 of 15 suggested rules right (and 14 of 16 missed rules found), slowest 1.6 seconds. Tags were weaker (32 of 44 right), which is why each one is picked by hand.

## Step 2b: the debrief preview (lab only, no migration)

The approved plan is the Claude Doc [Trade debrief](https://claude.ai/artifact/G5XZUjCDYeeRgMPs5bTvSi). This step is the sample Grade page and the settings page. Nothing on the live Grade page or in the live Settings menu changes.

- **Grade:** a **Debrief** card above the rules. Type rough lines, press **Suggest**, then pick: Mark missed on a rule, a tag, an emotion, Add to note.
- **Rules it keeps:**
  - nothing is applied until you click it, and one Undo takes a pick back (not the note);
  - it can only suggest a rule as missed, never met, and can't set the grade, verdict or stars;
  - a rule is suggested only with words you typed; a quote that isn't in your lines, or a rule, tag or emotion outside your lists, is dropped;
  - a number in the note that isn't in your lines is flagged;
  - the trade's result, money and size are never sent, only your lines and the model's rules and tags. While results are hidden, rules that depend on the result are left out until Reveal;
  - privacy hides your lines, the quotes and the note;
  - the note can't be added while privacy hides it;
  - your lines stay in the tab, by trade, until you reload. They aren't part of the saved draft.
- **Settings → Debrief:** off until turned on; the model's name and address, kept in this browser; **Test** sends a made-up trade and names the step that is missing. The address must be on this PC.
- **How it reaches the model:** the browser calls Ollama on the same PC (the server can't). Ollama must list the page's address in `OLLAMA_ORIGINS` (never a wildcard), and Chrome asks once about apps on this device.
- **Not checked yet:** whether Chrome lets the https page reach Ollama on Ikram's PC. Test on the preview answers that, and it decides whether the live card is worth building.
- **Code:** core `ai/debrief.ts` (prompt, answer format, checks); `apps/web/src/lib/ai/`; `components/grading/debrief-card.tsx` and `lab-debrief.tsx`; `components/settings/debrief-panel.tsx`. Tests beside them, and `e2e/lab-debrief.spec.ts`.
- **Lab:** `/lab/grade/19-nov/debrief`, `/lab/settings/debrief`.
- **For the live card:** the Settings menu link, adding to the trade's real note without replacing it (with an Undo), the PC's address in the report-only `connect-src`, and the setup from Settings. Backtest grading and voice are out.
- **Keep it if** most suggestions are accepted over 20 trades.
