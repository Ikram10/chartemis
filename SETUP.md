# Setup checklist (Ikram)

Do these in order. Tick each when done.

- [ ] **1. Delete the old Firebase project** `chartemis-75566` (Firebase console → Project settings → Delete project).
- [ ] **2. Install tools:** VS Code · Node.js LTS · pnpm (`npm i -g pnpm`) · Git · GitHub CLI (`gh auth login`) · the **Claude Code** extension in VS Code (sign in with your Claude Pro account) · Claude in Chrome (optional, for visual checks).
- [ ] **3. Repo:** open `C:\Dev\Chartemis` in VS Code. Create branch `phase-1a-foundation`. Move the old code into `legacy/` (keep `packages/core`). Copy everything from this handoff pack into the repo root. Commit: "docs: Chartemis handoff pack".
- [ ] **4. Supabase:** create two projects, `chartemis-staging` and `chartemis-prod`, region London (eu-west-2). Enable Google auth on both. Keep the URLs and anon keys for step 6.
- [ ] **5. Vercel:** sign up with GitHub (Hobby), import `Ikram10/chartemis`. Leave env vars for Claude Code to set up with you.
- [ ] **6. TradeZella screenshots:** follow `design/reference/tradezella/README.md`.
- [ ] **7. Start Claude Code** in the repo and paste:

```
Read CLAUDE.md and docs/00-handoff.md. In plan mode: summarise the project back to me in 10 lines, list any gaps or contradictions across the docs, then propose the refined Phase 1A plan. Don't write code until I approve.
```

- [ ] **8. Before 07:59 Monday 17 Nov:** run the plan-mode review and Phase 1B design system on Claude Fable 5.2 (`/model`), per `docs/00-handoff.md`.
