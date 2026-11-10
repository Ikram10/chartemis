# Phase 0 — Foundation (handover)

**Goal:** a deployed, sign-in-protected Chartemis with your rules, tags and session times loaded and tested.
No journal features yet; those start in Phase 1.

## What's in this phase

| Area | Delivered |
|---|---|
| Project | npm workspaces monorepo, TypeScript strict, Vitest, GitHub Actions CI (typecheck + tests + build on every push) |
| Security | Google sign-in, **allowlist** gate (`config/allowlist`), Firestore rules: you can only read/write `users/{yourUid}/…`; everything else denied |
| Rules config | `packages/core/src/config/rules.ts`: every value from your docs with its section cited. FTMO limits left blank (Q3). |
| Tag taxonomy | All 9 categories from audit_rubric §4; the 3 recommended mistake tags marked "recommended" (Q9) |
| Sessions | NY-anchored session + execution-window engine; DST-mismatch weeks shift automatically |
| App | Dark UI shell, plain-label navigation, live **session clock** on the Dashboard, **Settings** showing rules (with sources), taxonomy and account |
| Tests | 19 unit tests (sessions incl. both 2027 mismatch weeks, rubric example "06:15 → 7 - 8am", rules/taxonomy integrity) |

---

## Run and deploy (on your PC, PowerShell)

### 1. Check the Firebase console is ready (one-off)
In **console.firebase.google.com → chartemis-75566**:
- [ ] **Authentication → Sign-in method → Google** is enabled
- [ ] **Firestore Database** exists (location `europe-west2`)
- [ ] **Project settings → Your apps** shows a **Web app** (`chartemis-web`)

### 2. Install, test, deploy
```powershell
cd $HOME\dev\chartemis
npm install
npm run check
npm run deploy
```
`npm run deploy` runs every check first, then publishes the app and the Firestore rules.
At the end it prints **Hosting URL: https://chartemis-75566.web.app**.

### 3. First sign-in
1. Open https://chartemis-75566.web.app and **Sign in with Google**.
2. You'll see **"Not on the allowlist"** with your **UID**. This is expected the first time. Copy the UID.

### 4. Add yourself to the allowlist (one-off)
In **Firestore Database → Data**:
1. **+ Start collection** → Collection ID: `config` → Next
2. Document ID: `allowlist`
3. Add field: name `uids`, type **array**
4. Add one array item: type **string**, value = your UID
5. **Save**

Reload the app → you land on the **Dashboard**. On this first load the app writes your rules and taxonomy into
`users/{yourUid}/settings`.

### 5. Local development (optional)
```powershell
npm run dev
```
Open http://localhost:5173. Local dev borrows the Firebase config from the deployed site, so step 2 must have run once.

---

## Manual test checklist

| # | Test | Expected |
|---|---|---|
| 1 | `npm run check` | Typecheck passes, 19 tests pass, build succeeds |
| 2 | Open the site signed out | Sign-in screen |
| 3 | Sign in **before** step 4 | "Not on the allowlist" with your UID |
| 4 | Sign in **after** step 4 | Dashboard |
| 5 | Dashboard session clock | Correct UK time; current session; today's times match playbook §1 (Asia 01:00–05:00 … New York 12:00–16:00) |
| 6 | Visit during 10:00–12:00 | "London Lull · No entries" |
| 7 | Settings → Rules | Values match risk_management.md; each row shows its source; FTMO rows show "pending Q3" in amber |
| 8 | Settings → Tag taxonomy | 9 categories; `wrong trigger`, `dual sweep violation`, `no dxy confirmation` dashed amber |
| 9 | Sign in with a **different** Google account | "Not on the allowlist" (rules deny access) |
| 10 | Firestore → Data | `users/{yourUid}/settings/rules` and `/taxonomy` exist |
| 11 | Push to GitHub | Actions tab shows CI passing |

---

## Known limitations

- Journal screens are placeholders (labelled with the phase they arrive in).
- FTMO limits (Q3) and the % base balance (Q4) are not set, so no risk calculations yet.
- The main JavaScript bundle is ~1 MB (mostly the Firebase SDK). Code-splitting comes in Phase 1.
- `npm audit` reports a high-severity advisory in `@grpc/grpc-js`, pulled in by the Firebase SDK's **Node** code path.
  The browser build doesn't use it. It clears when Firebase updates the dependency.
- Firestore security rules are tested manually (checklist 3, 4, 9), not by automated emulator tests yet.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Could not load Firebase config (HTTP 404)" | Run `npm run deploy` once; check a Web app is registered (step 1). |
| Deploy error mentioning Firestore / database | Create the Firestore database first (step 1). |
| Deploy error "Hosting site not found" | Console → **Hosting → Get started**, then deploy again. |
| Sign-in popup closes immediately | Allow pop-ups for the site in your browser. |
| Stuck on "Not on the allowlist" after adding the UID | The field must be named `uids`, type **array**, containing a **string**. Reload. |

---

## Next: Phase 1 — Core journal

**Scope:** manual trade entry/edit, CSV import with column mapping and de-duplication, trade log with filters,
trade detail, dashboard stats (P&L calendar, equity curve, win rate, avg R, expectancy, profit factor),
screenshots and rich-text notes.

**Needed from you before Phase 1:**
| # | Question |
|---|---|
| Q3 | FTMO program/stage and its daily + max loss limits (for the Account setup) |
| Q4 | Which balance the 1% risk and −2% daily stop are measured from |
| Q7 | Breakeven band for stats (proposed ±0.1R) and R measured after commission + swap (proposed yes) |
| Q11 | A sample CSV export (cTrader or FTMO), and whether to import your TradeZella history |
| — | In Phase 1 you'll create the Storage bucket (US region, for the free tier) for screenshots |
