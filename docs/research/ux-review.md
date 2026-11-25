# Chartemis — UX and architecture review (before Phase 4)

25 Nov 2026 · Requested by Ikram · Status: **analysis only, nothing changed in code** · Decisions Q-A to Q-F recorded 25 Nov (§9)

Scope: every lab screen (both themes, from the 24 Nov `pnpm screens` captures), the live pages built in Phases 2–3, the model, rubric, taxonomy and account code and migrations (0004–0014), the 58 TradeZella reference screenshots, and public research on TradeZella, Tradervue, Edgewonk, TraderSync, TradesViz, Journalytix and FX Replay.

Judged against Ikram's 25 Nov direction:
- Chartemis is a **commercial product** for prop-firm and intraday traders, and the app is the source of truth.
- Users can have **unlimited models**.
- Grading a trade should take **under 30 seconds**.
- Accounts get **blueprints**.
- The **"addictive" loops reward discipline, never more trading**.

Legend: **Keep** · **Change** · **Add** · Impact H/M/L · Effort S/M/L (S ≈ a day, M ≈ a sub-phase PR, L ≈ several PRs).

---

## 0. The short version (what's wrong first)

1. **The models system is built around one trader's documents, not around users.**
   - Three hard-coded model IDs (`ModelId = "slq" | "smc" | "smc 2.0"`, also a DB `check`).
   - Exactly five stars (`star between 1 and 5`).
   - Three hard-coded automatic fails (`key in ('no-dxy-confirmation','dual-sweep','wrong-trigger')`).
   - A separate checklist, a separately versioned taxonomy with locks that protect the playbook (Q110), and a draft → publish → diff → copy-for-docs loop.
   - It is correct and well tested, but a new trader can't add a model at all, and editing one feels like filing paperwork. **Rebuild, don't patch.**
2. **The rest of the rule layer is also Ikram-specific, not only the models.** Core `RULES` hard-codes:
   - 1% risk, the −2% day stop, the drawdown rule;
   - the news rules (US releases only);
   - London / New York sessions and UK execution windows;
   - EUR/USD and USD/CAD, forex only, DXY.

   A commercial product needs these as per-user settings, seeded from your values as a template. This is the biggest hidden finding.
3. **Accounts start from zero.** Every firm rule is off, account types carry no defaults (`account_types` has only `name`, `is_backtest`, `sort`), and the user must understand "base balance", "measured from" and "trails" before they can save.
4. **Grading has no fast path yet.**
   - The trade page shows a finished review, but nothing in the design takes you through grading quickly.
   - Rules, tags and screenshots sit in different tabs.
   - Import blocks on "Initial stop needed" (6 of 12 sample trades).
   - With today's design, grading one trade is an estimated 25–40 clicks.
5. **The live app feels unfinished next to the lab.** The real Dashboard shows "Soon" on 10 controls, and every figure is "—". The lab Dashboard is the standard, and the live shell doesn't yet point a new user to a first useful step. The staging walk (§1.2) also found **mobile broken** at phone width and a model tab title that reads "undefined".
6. **The timing is ideal.** There are no trades in prod, and the model tables hold only seeds, so replacing 0012–0014 now costs one migration. After Phase 4 it would mean migrating real reviews.

What Chartemis already does better than every competitor, and must keep:
- R net of all costs;
- data-integrity flags;
- derived session and window tags;
- mistake cost in R against clean trades;
- low-sample greying;
- a news-rule engine;
- privacy mode;
- deterministic recaps;
- the discipline radar.

None of the seven competitors does all of these.

---

## 1. What exists today (feature and journey map)

| Area | Lab (fixtures) | Live (Supabase) | Notes |
|---|---|---|---|
| Sign-in, allowlist | ✓ | ✓ | Google only. Fine for V1; commercial needs email + magic link (see O5) |
| App shell, view modes ($ % R pips privacy) | ✓ | ✓ | Strong |
| Dashboard | ✓ full | Empty state + challenge cards | Ikram's favourite screen |
| Trades (Day / Week / Table) | ✓ | — | Dense, clear |
| Trade page (Stats, Strategy, Executions, Attachments · Chart, Notes, Running P&L) | ✓ | — | Review is display-only; there's no grading mode |
| Add trade, Import (cTrader CSV) | ✓ | — | Live R preview is excellent |
| Start My Day (Plan & Trade, Review, news rules) | ✓ | — | Five stages |
| Notebook | ✓ | — | |
| Reports (Performance, Overview, Tags, Compare, Calendar, Recaps) | ✓ | — | Rich |
| Models list, detail tabs, editor, versions | ✓ | ✓ | Ikram's least-liked flow |
| Settings: Accounts, Trading, Rules & Fees, Tags (+ versions, editor), Import history | ✓ | Accounts, Trading, Tags | Accounts form is the other least-liked screen |
| Progress Tracker | ✓ | — | |

### 1.1 The day as designed today (estimated interactions)

| Step | Where | Interactions | Friction |
|---|---|---|---|
| Plan | Start My Day → Plan & Trade: memo template, events | 5–15 | The memo is a long fixed template (fine for you, heavy for others) |
| Trade | Start trading timer | 1 | — |
| Import | Import → choose file → preview → type an initial stop on each flagged trade → Import | 6 + 1 per flagged trade | Blocks on stops that could be fixed during grading |
| Grade (per trade) | Trades → row → Strategy tab → 5 stars pass/fail + reason → 3 fails → Stats tab → 6 manual tag categories → Notes → Mark as reviewed | **≈ 25–40** | Rules, tags, screenshots and notes sit in 3 different tabs; you can't see the screenshot and the rules together |
| Review the day | Start My Day → Review your day: mood, sleep, confidence, emotion, notes | 6–10 | Overlaps with per-trade grading |
| Finish | Finish my day | 1 | — |

**Target:** plan in under 2 minutes, import in under 30 s, **grade in under 30 s per trade**, close the day in under 1 minute.

### 1.2 Live staging walk (25 Nov, PR #25 preview, signed in as Ikram)

Pages walked: Dashboard, Models list, SLQ Rules tab, SLQ editor, Settings → Tags, Accounts list, Add account (limits switched on, not saved), the FTMO 1 STEP account page, and the Dashboard at 375px. Nothing was saved.

**Bugs**

| ID | Bug | Cause | Effort |
|---|---|---|---|
| B1 | Every model tab's browser title reads "SLQ · undefined · Models" | `model-route.tsx` (server) reads `MODEL_TAB_LABEL` from `components/models/model-detail.tsx`, which is `"use client"`. A server file gets a client reference there, not the object. Fix: move the label map to a shared, non-client module | S |
| B2 | Accounts list, Add account and the account page have the generic title "Chartemis" | No `metadata` on those routes | S |
| B3 | **Mobile is broken.** At 375px the sidebar stays open over about two thirds of the screen, the page scrolls sideways (456px of content in a 375px view), and the Start my day banner wraps one word per line | The shell has no small-screen layout | M |

**What the live pages add to the findings**

| Area | What I saw | Adds to |
|---|---|---|
| Dashboard | The challenge card is the best live screen: "Room $5,000 · Firm's trading day began 00:00 Europe/Prague" is exactly the buffer a prop trader wants. It sits half-width with empty space beside it, under five "—" KPI cards and above the No trades card | A9: buffers exist in $; add R, put them first, and give them the Today card |
| Dashboard | "Soon" on 10 controls, including Add trade, Trades, Reports, Filters and Start my day | U1 |
| Models list | No New model, no reorder; the copy "Your three models are ready with their rubric" | M1, M9 |
| Model editor | Shows "Draft · not used for grading" and **Discard draft** before anything is saved. Changing one sentence takes 9 steps: Models → SLQ → Rules → Edit model → edit → Save draft → Publish… → change note → Publish version 2 | M4, M5, M6 |
| Tags | Model tags read `smc` while the model is called "Traditional SMC"; tags live under Settings → "Content"; the view-mode switch shows on a page with no amounts | M7, U4 |
| Accounts list | "Your rules (all accounts) … are not edited here" (risk 1%, daily stop −2%, trades per day 3 at most, limit orders only) | A7. The existing "3 trades per day" rule can drive the L6 over-trading note |
| Add account | 25 controls. Turning on Daily loss prefills 5%, but Max loss and Profit target open empty, so the defaults are uneven | A1–A3 |
| Account page | The same long form, always in edit mode. No status, no challenge card, no rules summary; status lives only on the Dashboard | A6, A9: the account page should open on its status and rules as sentences, with Edit |

---

## 2. Competitor benchmark

Sources are listed in §10. Vendor and affiliate pages are marked as such, and their claims are treated with care.

| Product | What makes it stand out | Borrow | Avoid |
|---|---|---|---|
| **TradeZella** | Strategies (formerly "Playbooks"): rule groups you **edit inline** on the strategy's Rules tab (drag handles, "Add rule", "Add rule group"). Each rule shows follow rate, net, PF and win rate. On the trade: a checkbox list per group with **"Check all"** and a **progress ring** ("0 of 7 rules followed"). Strategy templates from known educators. Progress Tracker with Today's score and a heat map. Start My Day. PropFirm Sync. | Inline rule editing; per-rule stats; Check all; the ring as instant feedback; templates; Prop Firm tracking | Recent Trustpilot reviews cite lag, bugs and journal-formatting glitches; P&L-first framing; tag stats on 1–4 trades with no warning (already fixed in Chartemis) |
| **Edgewonk** | Psychology first. The **Tiltmeter**: green/red adherence shown per trade and overlaid on the equity curve. A discipline-efficiency chart of mistakes over time. One price. | A discipline-over-time line on the equity curve; mistakes-over-time trend | Desktop-era UI; a steep learning curve |
| **TraderSync** | Cypher AI coach; very wide broker import; Setup and Mistake reports; a mobile app | Setup and mistake reports (Chartemis already has them); a mobile quick-review | App Store rating 2.7/5 from 83 ratings. A weak mobile app hurts more than having none |
| **Tradervue** | Simple, a free tier, trade sharing and community | Sharing a trade as a clean image (V2) | Dated UI; no replay or AI (per TradesViz's comparison, a vendor source) |
| **TradesViz** | Huge breadth and customisable dashboards; a **prop-firm compliance dashboard** (drawdown buffer gauge, daily loss tracker, consistency score) once a firm profile is assigned | **Buffer gauges** for daily and max loss | Overwhelm: reviewers warn it is too much for traders who want simplicity |
| **Journalytix** | A live news reader, economic alerts, a "journal queue" | **A journal queue**: trades waiting for review as an inbox | Cluttered, all-in-one feel |
| **FX Replay** | Backtest replay and journal in one; cTrader / MT / TradeLocker sync; mistake tagging; free journal tier | Live sync (V2); a "free journal, paid analytics" pricing idea | — |

**Overall:** nobody combines rule-based grading, R net of costs and prop-firm buffers in one fast, calm interface. That gap is Chartemis's pitch: *"Grade every trade against your rules in 30 seconds, see exactly what each broken rule costs in R, and never breach a firm limit."*

---

## 3. What Chartemis does well (Keep)

| ID | Keep | Why |
|---|---|---|
| K1 | **R is the default unit, net of commission and swap**, with the view-mode switch | Grades execution, not outcome; unique in the field |
| K2 | Data-integrity flags (No stop, MFE/MAE check, the 12 Oct case) | Builds trust; competitors silently show wrong numbers |
| K3 | Derived Session and Execution Window tags | Removes manual tagging, one of your TradeZella chores |
| K4 | Mistake cost in R against clean trades; "outperformed clean trades" note | Turns lucky wins into visible rule breaks |
| K5 | Low-sample greying with counts | Honest analytics |
| K6 | News-rule engine on the calendar | No competitor applies *your* rules to the calendar |
| K7 | `/lab/dashboard` layout and chart style | Your benchmark screen: clear hierarchy, one hero, calm charts |
| K8 | Discipline score (pass rates per graded section) and radar | The core of "discipline over P&L" |
| K9 | Progress Tracker logic (rules met ÷ rules decided, open days, late plan) | Correct and kind; zero-trade days aren't punished |
| K10 | Add trade live R preview | Instant feedback, the right instinct everywhere |
| K11 | Privacy mode; Monday weeks; deterministic recaps; Midnight and Marble themes | Distinctive and correct |
| K12 | `packages/core` with tests, RLS everywhere, subagent reviews | The foundation is strong; only its *assumptions* need to change |

---

## 4. Findings

### 4.1 Models, rubric and taxonomy (highest priority)

**How it works today**
- Each model has, per version:
  - a five-star rubric (one free-text criterion per star, names I–V fixed);
  - 0–3 of three hard-coded automatic fails, each tied to a fixed Mistakes tag;
  - an optional checklist of groups and rules with an outcome scope.
- The taxonomy is versioned separately in Settings → Tags.
- Editing opens a separate route. Save draft → Publish opens a dialog with the diff, a required change note and "Copy for the docs". Published versions are locked by database triggers.
- The DXY direction check and the A+ note are read-only blocks "from audit rubric v3.5".

**Problems**

| ID | Finding | Type | Impact | Effort | Screens |
|---|---|---|---|---|---|
| M1 | You can't add, rename, reorder, archive or delete a model. IDs are fixed in core and in the DB | Change | H | L | /models, editor, 0012 |
| M2 | Three concepts for one idea: stars, automatic fails and checklist rules are all "rules", but are edited, stored, graded and reported three different ways | Change | H | L | Editor, Rules tab, trade Strategy tab |
| M3 | One star holds several rules joined into a paragraph (SLQ star V is 238 characters: profit plan, options, NY fixed 2R, no early exit). When a star fails, the stats can't say *which* rule broke | Change | H | M | Rules tab, reports |
| M4 | The draft → publish → change note → diff → Copy for the docs loop is ceremony for one person editing their own rules. Every edit becomes a "release" | Change | H | M | Editor, publish dialog, versions |
| M5 | Separate edit route; long textareas with "144 of 2000" counters; locked "from audit rubric v3.5 · not editable" boxes; up/down buttons in place of drag | Change | H | M | /models/[m]/edit |
| M6 | Internal language leaks into the UI: "Version 1 · rubric v3.4", "graded on version 1", "Draft · not used for grading", "reviews keep the version they were graded on" | Change | M | S | Model header, editor, trade page |
| M7 | Taxonomy is a second versioned system with structural locks (Q110: pick groups, SMC-only categories, locked Model / Session / Window categories). They protect your docs, but block other traders | Change | H | M | Settings → Tags (+ editor, versions) |
| M8 | Rules-tab statistics are hard to read: "100% follow rate · −2.27R net · PF 0.29" next to a star suggests the rule is bad, when it means the trades that followed it still lost | Change | M | S | Model Rules tab |
| M9 | Model templates don't exist. Your three models are the only seed and can't be removed | Add | H | M | New-model flow |

**Recommendation: one model = rule groups of atomic rules, edited inline, with a snapshot on each graded trade.**
- **A model** has a name, icon, colour, an optional description and image, and an order. It can be archived (soft) or deleted (only if no trades).
- **A rule group** has a title (for example "Context & Window"). It can be marked **Graded section**: the section passes only when every rule in it is met. Your I–V stars become five graded sections, so your system survives as a template. A TradeZella-style user simply has ungraded groups and gets a "rules followed %".
- **A rule** is one short line, plus an optional detail note. It has:
  - a **Kind**: Check (normal), Hard rule (breaking it makes the verdict "Rule break", like your automatic fails), or Info (shown, never graded; this is where the DXY direction table and the A+ note go);
  - an **Applies to**: every trade, winners, losers or breakevens (kept from Q99);
  - optionally, a **Mistake tag** added automatically when the rule is missed.
- **Score:** sections passed ÷ graded sections (shown as stars when there are 5, as "4 of 5" otherwise), or rules met ÷ applicable rules when no section is graded. Verdict = "Rule break" if any hard rule is missed (your Q18 survives as product behaviour).
- **History without versions:**
  - Editing is live and autosaved, with Undo.
  - Every graded trade stores a **snapshot** (each rule's text, group, kind and result at grading time), so old grades never change.
  - Rules keep a stable id (like Q103's lineage), so a reworded rule keeps its stats.
  - A small "Rule history" log (who, when, before/after) replaces Versions. It is shown on the model page and needs no ceremony.
- **Tags:** one global tag library, optionally scoped to models. "Pick one" groups (pro / counter trend) are a property of a tag category, set by the user. Drop taxonomy versions; trade tags reference tag ids, and renames carry through. Drop the Q110 locks.
- **Templates:** "New model → Blank · Duplicate an existing model · From template (SLQ, Traditional SMC, SMC 2.0)". Seed your three as templates, never as fixed rows.

What this removes:
- 9 tables become about 4;
- the publish dialog, version pages, taxonomy versions and the taxonomy editor's locks;
- about 2,000 lines of editor, diff and version UI.

### 4.2 Accounts and limits

| ID | Finding | Type | Impact | Effort | Screens |
|---|---|---|---|---|---|
| A1 | Every firm rule starts Off; the user configures five switches from scratch on every account | Change | H | M | /settings/accounts/add |
| A2 | The account type changes nothing. Types have no defaults, and "Stage" is free text that repeats the type | Change | H | M | Add account, 0004 |
| A3 | Expert concepts up front: base balance vs initial balance, "measured from", "trails", reset zone, rules source, firm news restriction | Change | M | S | Add account |
| A4 | Breakeven threshold is shown but "change it in Trading after saving", so one setting is split across two pages | Change | L | S | Add account, Trading |
| A5 | No account sizes (10k / 25k / 50k / 100k / 200k) and no "Duplicate account" | Add | M | S | Add account |
| A6 | No lifecycle: passing Phase 1 → Phase 2 → Funded means creating a new account by hand | Add | M | M | Account page |
| A7 | "Your rules (all accounts)" are read-only constants from core. A new user can't set their own risk per trade, daily stop or drawdown rule | Change | **H** | L | Accounts list, core `RULES` |
| A8 | Creating an account is buried in Settings; for a new user it should be step one of onboarding | Change | H | S | Shell, onboarding |
| A9 | No at-a-glance buffer: "how much can I still lose today?" is the first thing a prop trader checks pre-market (your own answer) | Add | H | M | Dashboard, Start My Day, mobile |

**Recommendation: blueprints plus a three-step flow, with every rule written as a sentence.**
1. **Pick a blueprint:** Prop challenge · Prop funded · Personal broker · Demo · Backtest, plus "My blueprints" (any account saved as a blueprint).
2. **Size and basics:** name, firm (optional), currency, size chips or a typed balance, start date.
3. **Review the rules, already filled in.** Each rule is a plain sentence with editable values, for example: "Lose no more than **5%** ($5,000) in a day, counted from the **balance at 00:00 Europe/Prague**." A "Show advanced" link holds base balance, trailing base and the rules source.

   A live **challenge card preview** on the right updates as you type.

Blueprint values: the Prop challenge blueprint would prefill typical figures (daily 5%, max 10% static, target 10%, at least 4 days) labelled **"Typical values — check your firm's terms"**. This contradicts the 23 Nov decision "No firm names or presets", so it needed your call: **decided 25 Nov, yes (§9 Q-A)**. Named firm presets (FTMO, FundedNext…) would need upkeep and are best left to V2 or community blueprints.

### 4.3 Grading a trade (the 30-second target)

| ID | Finding | Type | Impact | Effort | Screens |
|---|---|---|---|---|---|
| G1 | There's no grading mode: the Strategy tab shows a finished review but has no inputs or flow | Add | **H** | M | Trade page |
| G2 | Rules, tags, notes and screenshots are in different tabs, so you can't see the screenshot while ticking rules (your TradeZella chore) | Change | H | M | Trade page |
| G3 | Six tag categories are tagged by hand on each trade | Change | H | M | Trade Stats tab |
| G4 | Import blocks on "Initial stop needed" (6 of 12 sample trades) before anything is imported | Change | M | S | /import/first |
| G5 | Nothing tells you "4 trades to grade", and there is no queue | Add | H | S | Dashboard, Trades |
| G6 | Missed and discretion trades go through the full Add trade form | Change | M | S | Add trade |

**Recommendation: a grading queue in one focused panel, keyboard-first (Linear-style).**
- After an import, the Dashboard banner reads "**4 trades to grade · about 2 min**", and Trades shows an "Ungraded" filter.
- The **Grade panel** has two columns:
  - left: the screenshot (paste with Ctrl+V or drop) and the key numbers;
  - right: Model (pre-selected from the last trade on this pair and session), then the rule groups as checkboxes.
- Keys: `1`–`9` toggle rules, `A` = all met, `M` = mistake tags, `Enter` = save and go to the next trade.
- The score ring and verdict update live.
- A missed rule that has a linked Mistake tag adds the tag by itself. A reason is asked for only on a hard-rule miss: one line, optional on other misses.
- Session, Window, News and the stop come from data, and the stop is asked for here if it's missing. That leaves only Setup (one pick) and optional extra tags.
- One more key adds the per-trade emotion.
- Faster entry: **Quick missed trade** (pair, side, time, model, why), as a sheet. **Discretionary** is a toggle on the trade, beside the Model picker (it may name the model it partly follows; decided 25 Nov, Q101).

### 4.4 Daily journaling flow

| ID | Finding | Type | Impact | Effort | Screens |
|---|---|---|---|---|---|
| J1 | Five ritual stages (Planning, Trading, Import, Review, Recap) and two tabs; "Review your day" overlaps with grading | Change | M | M | Start My Day |
| J2 | The memo template is long and fixed to your playbook (DXY, EUR/USD, USD/CAD sections) | Change | M | S | Plan tab, templates |
| J3 | No pre-market "readiness" glance (buffers, today's rules, events, yesterday's discipline) | Add | H | M | Start My Day, Dashboard |
| J4 | No mobile path for a quick post-trade note or checking limits | Add | M | M | Mobile |

**Recommendation: three moments, Prepare → Grade → Close.**
- **Prepare:** one screen with
  - a **Today** card (Whoop-style): today's buffers (daily loss left, max loss left, both in $ and R), news windows, rules in force, yesterday's discipline score;
  - the plan template, which can be short.
- **Grade:** the queue above.
- **Close day:** mood, sleep, confidence and a day note in one card, plus an auto-recap preview ("2 trades, +1.9R, 100% rules, Discipline streak 12").

### 4.5 Interface and visual design

| ID | Finding | Type | Impact | Effort | Screens |
|---|---|---|---|---|---|
| U1 | The live app shows "Soon" on 10 controls on its Dashboard alone; the lab looks finished and the product looks half built | Change | H | S | Live shell |
| U2 | Cinzel uppercase page titles on every screen, plus the "Tracking" breadcrumb and the slogan under the title. Heavy and repetitive; the theme shows up everywhere instead of at signature moments | Change | M | S | All pages |
| U3 | Too much explanatory copy inline ("A perfect day meets every rule decided that day…", "Follow rate is the star's pass rate over 5 reviewed trades; the other figures…") | Change | M | S | Progress, Models, Settings |
| U4 | Jargon: "decided", "open", "realised", "rule checks", "Q18", "base balance", "rubric v3.4" | Change | M | S | Many |
| U5 | No command palette or shortcuts (Linear) | Add | M | M | Shell |
| U6 | Ultrawide: content is centred or stretched; extra width isn't used (for example for a side panel while grading) | Change | M | M | Dashboard, Trade page |
| U7 | Settings forms are long single columns (centred 700px) | Change | L | S | Settings |
| U8 | The header row (Filters, Date, Account, units) repeats on every page and takes about 140px of height | Change | L | S | Shell |

**Recommendations**
- Page titles in Inter semibold. Cinzel only for the logo, streak numerals, milestones and sign-in.
- Drop the "Tracking" breadcrumb, and show the slogan only on sign-in and loading.
- Move explanations into (i) tooltips.
- Hide unbuilt nav items until they work. A single "What's next" card on the Dashboard can say what's coming.
- Keep: Midnight / Marble, gold only for action, one hero per screen, the chart style, the moon session indicator (it's useful), and the A+ mark (call it "A+" in copy, and drop the word "laurel").
- "Start My Day ritual" → "Today".

### 4.6 Onboarding and first day (commercial)

| ID | Finding | Type | Impact | Effort |
|---|---|---|---|---|
| O1 | No onboarding: a new user lands on an empty Dashboard | Add | H | M |
| O2 | Personal rule layer hard-coded to you: risk %, daily stop, drawdown rule, news rules (US releases only), sessions and windows (UK times), instruments (EUR/USD, USD/CAD, forex only), DXY | Change | **H** | L |
| O3 | Progress Tracker seeds are your rules | Change | M | S |
| O4 | Time zone fixed to Europe/London | Change | M | M |
| O5 | Sign-in is Google only + allowlist | Change (later) | M | M |

**Recommended onboarding**, five steps under 3 minutes, every step skippable with good defaults:
1. Your market and time zone (instruments, sessions — your London / NY as a template).
2. Your first account (the blueprint flow).
3. Your risk rules (risk per trade, daily stop, drawdown step-down — your values as a template).
4. Your first model (template gallery or blank).
5. Import or add your first trade.

Then a "Getting started" checklist card stays on the Dashboard until it's done.

### 4.7 The habit loops (engaging, without rewarding trading)

| ID | Loop | Type | Impact | Effort | Hard line |
|---|---|---|---|---|---|
| L1 | **Grading inbox zero**: the queue empties with a calm "All graded" state | Add | H | S | — |
| L2 | **Discipline streak**: days where every decided rule was kept, *including disciplined zero-trade days*, shown as "Sat out (no setup)" | Change | H | S | Never a "trading days" streak |
| L3 | **Rule cost**: on each rule, "Broken 3× · cost −2.4R vs when kept" | Add | H | M | Shown with sample size |
| L4 | **Tilt line**: discipline score over time, overlaid on the equity curve (Edgewonk) | Add | M | M | — |
| L5 | **Weekly review**: one Friday or Sunday card: best rule, costliest rule, "Fix this first" | Change | H | S | — |
| L6 | **Over-trading guard**: a gentle ochre note when trades today exceed your average or your plan (for example "3rd trade today; your plan says max 2") | Add | M | S | Warns, never rewards |
| L7 | **Milestones on process only**: 20 / 50 / 100 graded trades, a 30-day discipline streak | Change | M | S | No P&L, win-count or trade-count trophies; no confetti on wins |

---

## 5. Everything in one table

| ID | Verdict | Item | Impact | Effort |
|---|---|---|---|---|
| K1–K12 | Keep | See §3 | — | — |
| M1 | Change | Unlimited, user-owned models | H | L |
| M2 | Change | One rule system (groups, atomic rules, kinds) | H | L |
| M3 | Change | Atomic rules, not star paragraphs | H | M |
| M4 | Change | Drop draft/publish/diff/copy-to-docs; live edit + per-trade snapshots | H | M |
| M5 | Change | Inline editing on the model page (no edit route) | H | M |
| M6 | Change | Plain language (no versions or rubric jargon) | M | S |
| M7 | Change | One tag library, no taxonomy versions, no structural locks | H | M |
| M8 | Change | Clearer per-rule stats | M | S |
| M9 | Add | Model templates (your three) + duplicate | H | M |
| A1–A3 | Change | Blueprints, prefilled rules, advanced fields hidden | H | M |
| A4–A5 | Change/Add | Breakeven inline; size chips; duplicate account | M | S |
| A6 | Add | Promote account (Phase 1 → 2 → Funded) | M | M |
| A7 | Change | User-editable risk rules (yours as template) | H | L |
| A8 | Change | Account setup in onboarding | H | S |
| A9 | Add | Buffer gauges (daily / max loss left) | H | M |
| G1–G2 | Add/Change | Grading panel: screenshot + rules together | H | M |
| G3 | Change | Auto-tags from data and missed rules | H | M |
| G4 | Change | Import never blocks on stops; fix in grading | M | S |
| G5 | Add | Grading queue + "N to grade" | H | S |
| G6 | Change | Quick missed / discretion entry | M | S |
| J1–J2 | Change | Prepare → Grade → Close; short templates | M | M |
| J3 | Add | Today readiness card | H | M |
| J4 | Add | Mobile: Today + quick note | M | M |
| U1–U4 | Change | Hide "Soon", calmer titles, copy into tooltips, plain words | H | S |
| U5 | Add | Command palette and shortcuts | M | M |
| U6–U8 | Change | Ultrawide use, two-column settings, compact header | M | M |
| O1–O4 | Add/Change | Onboarding; per-user markets, sessions, time zone, risk and news rules | H | L |
| L1–L7 | Add/Change | Discipline loops | H | S–M |
| B1–B2 | Change (bug) | Model tab titles read "undefined"; Settings → Accounts pages have no title | L | S |
| B3 | Change (bug) | Mobile layout: collapsible sidebar, no sideways scroll | H | M |

---

## 6. Wireframes

### 6.1 Models — list and builder (inline, no edit route)

```
Models                                                    [+ New model ▾]
                                                            Blank
┌────────────────────────────────────────────────────┐      Duplicate…
│ ⋮⋮ ◎ SLQ              32 trades  +6.1R  PF 2.1  91% │      From template ▸ SLQ · Traditional SMC · SMC 2.0
│ ⋮⋮ ◇ Traditional SMC  18 trades  +3.9R  PF 1.8  88% │
│ ⋮⋮ △ SMC 2.0          11 trades  −0.4R  PF 0.9  79% │  ← drag to reorder; ⋮ rename · colour · archive
└────────────────────────────────────────────────────┘

SLQ                                   Overview  Rules  Trades  Missed  Notes  History
──────────────────────────────────────────────────────────────────────────────────
Rules · autosaved ✓ · Undo                                  Rule stats: all trades ▾
                                                  Kept   When kept  When missed   Cost
▾ I  Context & Window        Graded section ✓
  ⋮⋮ ☐ Inside an execution window                  100%    +0.9R       —            —
  ⋮⋮ ☐ News rules respected               HARD     100%    +0.9R       —            —
  ⋮⋮ + Add rule  (Enter)
▾ II Liquidity & DXY         Graded section ✓
  ⋮⋮ ☐ Exactly one side of the range swept           80%   +1.2R     −1.1R   −2.3R ●
  ⋮⋮ ☐ DXY swept and closed back inside on M15  HARD  80%  +1.2R     −1.1R   −2.3R ●
  ⋮⋮ ⓘ DXY direction: EUR/USD long → DXY sweeps a high …   (Info, not graded)
▾ V  Management              Graded section ✓
  ⋮⋮ ☐ Profit plan chosen before entry              60%   +1.5R     −0.6R   −1.2R ●
  ⋮⋮ ☐ No early exit   → adds tag  pre-target exit  60%
+ Add group

Click any rule to edit · "/" for kind (Check · Hard rule · Info) · applies to: every trade ▾
● = fewer than 10 trades, greyed
```

### 6.2 Add account — blueprint, size, rules as sentences

```
Add account                                                     Step 1 of 3
┌──────────────┬──────────────┬──────────────┬──────────┬──────────┐
│ Prop          │ Prop funded  │ Personal     │ Demo     │ Backtest │
│ challenge ●   │              │ broker       │          │          │
└──────────────┴──────────────┴──────────────┴──────────┴──────────┘
My blueprints:  FTMO 100k (mine)   ·   + Save any account as a blueprint

Step 2 of 3                                     ┌── Preview ──────────────┐
Name      [FTMO 100k · Phase 1        ]          │ FTMO 100k · Phase 1     │
Firm      [FTMO        ]  Currency [USD ▾]       │ Target   $110,000  0%   │
Size      (10k)(25k)(50k)(●100k)(200k)[custom]   │ Daily    $5,000 left    │
Starts    [25/11/2026]                           │ Max      $10,000 left   │
                                                 │ Days     0 of 4         │
Step 3 of 3 · Rules (typical values — check your firm's terms)  └─────────┘
 ✓ Lose no more than [5]% ($5,000) in a day, from the [balance ▾] at [00:00] [Europe/Prague ▾]
 ✓ Never fall below [10]% ($10,000) under the starting balance   [static ▾]
 ✓ Reach [10]% ($10,000) profit to pass
 ✓ Trade at least [4] days
 ☐ Weekly or monthly target
 Breakeven band ±[0.1]R            Show advanced ▸ (base balance, trailing base, source, news)

                                               [Cancel]   [Create account]
```

### 6.3 Grade a trade — the 30-second panel

```
Grade · 2 of 4 to grade                              ← →    Esc close   ↵ save & next
┌─────────────────────────────────────┬──────────────────────────────────────────┐
│  [screenshot — paste Ctrl+V]        │ Model   [SLQ ▾]  (last used on EUR/USD AM)│
│                                     │ Setup   [slq london sweep asia ▾]        │
│                                     │                                          │
│                                     │  ◔ 4 of 5 sections  ·  Verdict: OK       │
│                                     │                                          │
│ EUR/USD  Short  08:42 → 09:57       │ I   Context & Window              ✓ all  │
│ +1.95R  · risk 1.00% · 2.0R planned │   1 ☑ Inside an execution window         │
│ Window 8–9am · London · News clear  │   2 ☑ News rules respected (hard)        │
│ Stop 1.08525 ✓                      │ II  Liquidity & DXY                      │
│                                     │   3 ☑ One side of range swept            │
│ Emotion  (Calm)(Focused)(FOMO)…     │   4 ☐ DXY closed back inside on M15 (hard)│
│ Note  [one line…                 ]  │      ↳ Why? [closed 12:45, after limit ] │
│                                     │      ↳ adds tag: no dxy confirmation     │
│                                     │ …                                        │
│                                     │ Mistakes  [+ market chased] [+ …]        │
└─────────────────────────────────────┴──────────────────────────────────────────┘
 Keys: 1–9 toggle · A all met · M mistakes · E emotion · ↵ next      Verdict: Rule break
```

### 6.4 Today (pre-market, Whoop-style)

```
Today · Tue 26 Nov                        London open in 42m   ◐
┌ Buffers ───────────────┐ ┌ Discipline ──────────┐ ┌ News ─────────────────┐
│ Daily  $4,210 left 4.2R │ │ Yesterday  100%      │ │ 13:30 Core PCE         │
│ Max    $8,940 left 8.9R │ │ Streak     12 days   │ │ No entries 13:15–13:45 │
│ Risk today  1% (normal) │ │ Graded     all ✓     │ │                        │
└─────────────────────────┘ └──────────────────────┘ └────────────────────────┘
Plan  [Short template ▾]  ……                                [Start trading]
```

---

## 7. Proposed data shape (for the rebuild, to be specced in plan mode)

| Table | Replaces | Key columns |
|---|---|---|
| `models` | `strategies`, `strategy_versions` | name, icon, colour, description, sort, archived_at, template_key |
| `rule_groups` | `rule_groups`, `rubric_criteria` | model_id, title, sort, graded |
| `rules` | `rules`, `rubric_criteria`, `auto_fail_rules` | group_id, text, detail, kind (check / hard / info), applies_to, mistake_tag_id, sort, archived_at |
| `rule_history` | the version tables | rule_id, changed_at, before, after |
| `tag_categories`, `tags` | `taxonomy_versions`, `tag_categories`, `tags` | category: label, pick_one, models[] · tag: value, description, models[], archived_at |
| `trade_reviews` (Phase 4) | — | trade_id, model_id, **snapshot jsonb**, score, verdict |
| `trade_rule_results` (Phase 4) | `trade_rule_checks` | review_id, rule_id, result (met / missed / n.a.), reason |
| `account_blueprints` | — | kind, name, rules jsonb, is_system |
| `risk_profiles` | core `RULES` constants | risk_pct, daily_stop_pct, drawdown_step, news rules, sessions, time zone, instruments |

Everything keeps `user_id` + RLS. Migrations 0012–0014 are replaced, not patched: prod has 1 user and no trades.

---

## 8. Docs and decisions that conflict with the new direction

Approved 25 Nov (§9). This table is the original proposal; the live wording is in CLAUDE.md, the master plan and the design direction.

| Where | Today | Proposed |
|---|---|---|
| CLAUDE.md non-negotiable 1 | "Never invent a trading rule. Every rule … comes from playbook / audit_rubric / risk_management" | "Chartemis never hard-codes a user's trading rule. Users own their rules in the app. Ikram's docs seed the *templates* only." |
| CLAUDE.md non-negotiable 3 | "Editing a strategy creates a new version; reviews keep the version they were graded on" | "Reviews store a snapshot of the rules they were graded on; editing a model is live." |
| master-plan header and §1, §4, §5 Phase 3 | Docs are the source of truth; versioned strategies; three seeded models | App is the source of truth; unlimited models; templates |
| design-direction §2.9, §2.11 | Draft → Publish → diff (Q98); Tags versions; Q110 read-only structure | Inline editing; one tag library |
| Decisions Q98, Q100, Q102, Q103 (partly), Q104–Q111 | Model and taxonomy versioning rules | Mostly retired. Q18 (hard rule = rule break) and Q99 (applies-to scope) survive |
| 23 Nov "No firm names or presets" (Phase 2) | No defaults beyond the daily-loss prefill | Blueprints with typical values (decided 25 Nov, §9 Q-A) |
| feature-parity Discipline score | Mean of five star pass rates | Mean of graded-section pass rates (5 sections = same result for you) |

---

## 9. Suggested order (Phase 4 waits)

1. **Decide** (one plan-mode session): answer Q-A to Q-F below and update CLAUDE.md, master-plan, design-direction and a new `phase-3r.md` spec. Effort S.
2. **3R-i — Models rebuild:** new tables (replace 0012–0014), core rule and score functions, templates, inline Rules tab, model list CRUD, one tag library in Settings. Lab first for approval, then live. Effort L.
3. **3R-ii — Accounts:** blueprints, the three-step flow, buffers, promote account, `risk_profiles` with your values as the template. Effort M.
4. **3R-iii — Grading lab:** the grade panel and queue on fixtures (no DB), approved before Phase 4 so Phase 4 builds it for real. Effort M.
5. **3R-iv — Shell polish:** hide "Soon", calmer titles, copy into tooltips, onboarding skeleton, Today card. Effort S–M.
6. **Phase 4**, re-scoped around the queue, snapshots and per-user risk and session settings.

### Questions settled in step 1 (Ikram, 25 Nov 2026)

| # | Question | Decision |
|---|---|---|
| Q-A | Account blueprints with typical prop values? | **Yes.** Each category prefills typical values, all editable and labelled "Typical values — check your firm's terms". Users can save any account as their own blueprint. Named firm presets wait for later. This reverses the 23 Nov "no firm names or presets". |
| Q-B | Graded sections, plain checklists, or always five stars? | **Both, per group.** A rule group can be a graded section (it passes only when all its rules are met). Your I–V stars become five graded sections. A model with no graded sections shows "% of rules followed". |
| Q-C | When do risk, news and session rules become per-user? | **Now, in 3R, before Phase 4**, with Ikram's values as the template. |
| Q-D | A deleted or archived rule's history? | **Kept in reports under its last name**, marked "no longer in the model". Rewording a rule keeps its history. |
| Q-E | Inter page titles in place of Cinzel? | **Try it on the lab first**, in both themes, before deciding. |
| Q-F | The trading docs in the repo? | **Kept as the template source only** (SLQ, Traditional SMC, SMC 2.0 and the risk-rule template). App edits are never mirrored back into them. |

---

## 10. Sources

Public pages, read 25 Nov 2026. Vendor and affiliate sources are marked †.
- TradeZella help: [Groups and rules in the playbook](https://intercom.help/tradezella-4066d388d93c/en/articles/6986848-what-is-groups-and-rules-in-the-playbook) · [Getting started with the playbook](https://help.tradezella.com/en/articles/7020769-getting-started-with-the-playbook) · [Progress tracker rules](https://help.tradezella.com/en/articles/10371695-understanding-and-using-progress-tracker-rules) · [Prop firm traders](https://tradezella.com/solutions/prop-firm-traders)† · [Trading discipline blog](https://tradezella.com/blog/trading-discipline)†
- TradeZella reviews: [Trustpilot UK](https://uk.trustpilot.com/review/tradezella.com?page=8) · [Trustpilot analysis](https://tradingjournalcom.netlify.app/blog/trustpilot-analysis)† · [Traders Second Brain review](https://traderssecondbrain.com/guides/tradezella-review)†
- Edgewonk: [The Tiltmeter](https://edgewonk.zendesk.com/hc/en-us/articles/360010150259) · [Tiltmeter blog](https://edgewonk.com/blog/mastering-trading-discipline-with-edgewonks-tiltmeter)† · [Money Crashers review](https://www.moneycrashers.com/edgewonk-review/)
- TraderSync: [App Store](https://apps.apple.com/app/id1177329277) · [Google Play](https://play.google.com/store/apps/details?id=com.tradersync) · [Benzinga review](https://benzinga.com/money/tradersync-review)
- Tradervue / TradesViz: [TradesViz vs Tradervue](https://www.tradesviz.com/tradesviz-vs-tradervue/)† · [TradesViz prop firm compliance](https://www.tradesviz.com/blog/prop-firm-compliance-tracking/)† · [TraderSync vs Tradervue](https://tradingtoolshub.com/compare/tradersync-vs-tradervue/)†
- Journalytix: [Modest Money review](https://www.modestmoney.com/journalytix-review)†
- FX Replay: [Trading journal](https://fxreplay.com/features/trading-journal)† · [Free live journal update](https://fxreplay.com/product-updates/the-best-free-live-trading-journal-is-here)†
- In-repo: `design/reference/tradezella/raw/` (`faa64806` trade Strategy tab, `caa18fba` strategy Rules tab, `e3695629` Strategies list), `design/screens/` (24 Nov captures), migrations 0004 and 0012–0014, `packages/core/src/config/`.
