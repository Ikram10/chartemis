import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./test";
import { settled } from "./settled";

/** Phase 6: the backtest lab and the session workbench's lab twin (nothing is saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/backtest", "/lab/backtest/session", "/lab/backtest/session/partials", "/lab/backtest/compare", "/lab/app-shell/backtest", "/lab/app-shell/backtest/new", "/lab/app-shell/backtest/mar", "/lab/app-shell/backtest/mar/stats", "/lab/app-shell/backtest/stats", "/lab/app-shell/backtest?rules=edited", "/lab/app-shell/backtest/compare", "/lab/app-shell/backtest/new?accounts=none", "/lab/app-shell/backtest/may/stats", "/lab/app-shell/backtest/mar/milestone", "/lab/app-shell/backtest/mar/bookmark", "/lab/app-shell/backtest/mar/archived"];

for (const theme of THEMES)
  for (const route of ROUTES)
    test(`axe: ${route} in ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });

const row = (page: Page) => page.getByRole("region", { name: /^Next trade/ }).filter({ visible: true });

async function fill(page: Page, values: { open: string; close: string; entry: string; stop: string; exit: string }) {
  const r = row(page);
  await r.getByLabel(/^Open/).fill(values.open);
  await r.getByLabel("Close", { exact: true }).fill(values.close);
  await r.getByLabel("Entry", { exact: true }).fill(values.entry);
  await r.getByLabel("Stop", { exact: true }).fill(values.stop);
  await r.getByLabel("Exit", { exact: true }).fill(values.exit);
}

test("the workbench: focus starts in the row, B/S set the side, N the next-day close", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await page.keyboard.press("s");
  await expect(r.getByRole("radio", { name: "Short" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("b");
  await expect(r.getByRole("radio", { name: "Long" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("n");
  await expect(r.getByRole("button", { name: "Next day" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("n");
  await expect(r.getByRole("button", { name: "Next day" })).toHaveAttribute("aria-pressed", "false");
});

test("the workbench: Save on a blank row names each problem and moves focus to the first", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  // Focus lands in the row once it has hydrated; Enter before that does nothing.
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await page.keyboard.press("Enter");
  // Each field says what it needs while in focus; the others are marked, and Save counts them (Ikram, 7 Dec 2026).
  await expect(r.locator("[data-field-hint]").getByText("Type the open as HH:MM, e.g. 08:20.")).toBeVisible();
  await expect(r.locator("[data-field-hint]").getByText("Type the entry price.")).toBeHidden();
  await expect(r.getByLabel("Entry", { exact: true })).toHaveAccessibleDescription("Type the entry price.");
  await expect(r.getByText(/^\d+ to fix$/)).toBeVisible();
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  // A close before the open asks for N.
  await fill(page, { open: "10:00", close: "09:00", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Enter");
  await expect(r.locator("[data-field-hint]").getByText(/The close is before the open/)).toBeVisible();
  await expect(r.getByLabel("Close", { exact: true })).toBeFocused();
  await page.keyboard.press("n");
  await expect(r.getByText(/The close is before the open/)).toHaveCount(0);
  await expect(r.getByLabel("Preview")).toContainText("Closes on");
});

test("the workbench: Shift+Enter saves to grade later, clears the row on the same date, and Undo archives it", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  const date = await r.getByLabel("Market date").inputValue();
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await expect(r.getByLabel("Preview")).toContainText("R after costs");
  await expect(r.getByLabel("Preview")).not.toContainText("R after costs—");
  await page.keyboard.press("Shift+Enter");
  await expect(r.getByRole("status")).toHaveText(/^Trade #\d+ saved\. It waits in the Grade column below\.$/);
  await expect(r.getByLabel(/^Open/)).toHaveValue("");
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await expect(r.getByLabel("Market date")).toHaveValue(date);
  await r.getByRole("button", { name: "Undo" }).click();
  await expect(r.getByRole("status")).toHaveText("Undone: the trade is archived and left out of every figure.");
  await expect(r.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("the workbench: Enter saves and opens the trade's grading in place (V1.2 P1)", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Grade the trade just saved" })).toBeVisible();
  await expect(page).toHaveURL(/\/lab\/app-shell\/backtest\/mar$/);
});

test("V1.2 P1: T, L and E set the exit and its reason; typing the exit makes it yours", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await r.getByLabel("Entry", { exact: true }).fill("1.08620");
  await r.getByLabel("Stop", { exact: true }).fill("1.08580");
  await r.getByLabel("Target (optional)").fill("1.08700");
  await page.keyboard.press("t");
  await expect(r.getByLabel("Exit · at target")).toHaveValue("1.08700");
  await page.keyboard.press("l");
  await expect(r.getByLabel("Exit · at stop")).toHaveValue("1.08580");
  // An exit at the stop follows the stop.
  await r.getByLabel("Stop", { exact: true }).fill("1.08570");
  await expect(r.getByLabel("Exit · at stop")).toHaveValue("1.08570");
  await page.keyboard.press("e");
  await expect(r.getByLabel("Exit · at entry")).toHaveValue("1.08620");
  await r.getByLabel("Exit · at entry").fill("1.08650");
  await expect(r.getByLabel("Exit", { exact: true })).toHaveValue("1.08650");
});

test("P1-1 / D4: Tab reaches Next day and Side radiogroup before Entry, and ? opens local shortcut sheet", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(r.getByLabel("Close", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(r.getByRole("button", { name: "Next day" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(r.getByRole("radio", { name: "Long" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(r.getByLabel("Entry", { exact: true })).toBeFocused();
  // Local ? shortcut sheet works from header button without adding <kbd> to the entry row itself.
  await expect(r.locator("kbd")).toHaveCount(0);
  await r.getByRole("button", { name: "Keyboard shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Backtest entry shortcuts" });
  await expect(dialog).toBeVisible();
  expect(await dialog.locator("kbd").count()).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("V1.2 P1: a short price completes from the last entry; a partial exit line checks its share", async ({ page }) => {
  await page.goto("/lab/backtest/session");
  const r = row(page);
  // The sample row's entry is 1.08620, so "480" is 1.08480.
  await r.getByLabel("Stop", { exact: true }).fill("480");
  await r.getByLabel("Stop", { exact: true }).blur();
  await expect(r.getByLabel("Stop", { exact: true })).toHaveValue("1.08480");
  await r.getByRole("button", { name: "Partial exit" }).click();
  const line = r.getByRole("list", { name: "Partial exits" }).getByRole("listitem").first();
  await line.getByLabel("% of size").fill("100");
  await line.getByLabel("Price").fill("760");
  await line.getByLabel("Time").fill("09:10");
  await page.keyboard.press("Enter");
  await expect(r.getByText("Type the % of the position closed here, above 0 and below 100.").first()).toBeVisible();
  await line.getByLabel("% of size").fill("50");
  await expect(r.getByText("Type the % of the position closed here, above 0 and below 100.")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(r.getByRole("status")).toContainText("Lab: nothing is saved.");
  await line.getByRole("button", { name: "Remove partial exit 1" }).click();
  await expect(r.getByRole("list", { name: "Partial exits" })).toHaveCount(0);
});

test("audit P0-7: MAE and MFE in the row are checked against every fill; Esc drops the line", async ({ page }) => {
  await page.goto("/lab/backtest/session");
  const r = row(page);
  await r.getByRole("button", { name: "MAE / MFE" }).click();
  const line = r.getByRole("group", { name: "MAE and MFE" });
  await expect(line.getByLabel("MAE (worst price)")).toBeFocused();
  // A long's MAE above its entry (1.08620) can't be the worst price reached.
  await line.getByLabel("MAE (worst price)").fill("1.08700");
  await line.getByLabel("MFE (best price)").fill("1.09500");
  await page.keyboard.press("Enter");
  await expect(r.getByText("MAE is the worst price reached: at or below the entry and every exit.").first()).toBeVisible();
  await expect(line.getByLabel("MAE (worst price)")).toBeFocused();
  await line.getByLabel("MAE (worst price)").fill("1.08550");
  await expect(r.getByText(/^MAE is the worst price reached/)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(r.getByRole("status")).toContainText("Lab: nothing is saved.");
  await line.getByLabel("MFE (best price)").press("Escape");
  await expect(r.getByRole("group", { name: "MAE and MFE" })).toHaveCount(0);
  await expect(r.getByRole("button", { name: "MAE / MFE" })).toBeFocused();
});

test("audit P0-7: a session's Stats show how far the trades ran", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar/stats");
  const card = page.getByRole("region", { name: "Reached while open" });
  await expect(card).toContainText("Average MFE");
  await expect(card).toContainText("Winners kept");
});

test("V1.2 P1: the partial-exit sample shows its line and the exit at target", async ({ page }) => {
  await page.goto("/lab/backtest/session/partials");
  const r = row(page);
  await expect(r.getByLabel("Exit · at target")).toHaveValue("1.08900");
  await expect(r.getByRole("list", { name: "Partial exits" }).getByLabel("% of size")).toHaveValue("50");
  await expect(r.getByLabel("Preview")).not.toContainText("R after costs—");
});

test("V1.2 P1: + Instrument opens Add an instrument, which checks its fields", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await r.getByRole("button", { name: "Add instrument" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an instrument" });
  await expect(dialog.getByLabel("Symbol")).toBeFocused();
  await dialog.getByRole("button", { name: "Add instrument" }).click();
  await expect(dialog.getByText(/^A symbol is 1–20 letters/)).toBeVisible();
  await expect(dialog.getByLabel("Symbol")).toBeFocused();
  await dialog.getByLabel("Symbol").fill("EURUSD");
  await dialog.getByRole("button", { name: "Add instrument" }).click();
  await expect(dialog.getByText("EURUSD is already one of your instruments.")).toBeVisible();
  await dialog.getByLabel("Symbol").fill("GBPUSD");
  await dialog.getByRole("button", { name: "Add instrument" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Lab: nothing is saved.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  // Focus returns to what opened it; the next opening starts blank.
  await expect(r.getByRole("button", { name: "Add instrument" })).toBeFocused();
  await r.getByRole("button", { name: "Add instrument" }).click();
  await expect(dialog.getByLabel("Symbol")).toHaveValue("");
});

test("V1.2 P1: a completed price shows what it reads as, and a likely typo makes Save ask once", async ({ page }) => {
  await page.goto("/lab/backtest/session");
  const r = row(page);
  // Wait for hydration (focus lands in the row), so the typed price isn't lost.
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  // The sample row's last entry is 1.08620: "10848" reads as 1.10848, 2% away.
  await r.getByLabel("Entry", { exact: true }).fill("10848");
  await expect(r.getByText("→ 1.10848")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(r.getByRole("status")).toContainText("A typo?");
  await expect(r.getByLabel("Entry", { exact: true })).toHaveAccessibleDescription(/from your last entry/);
  await expect(r.getByLabel("Entry", { exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(r.getByRole("status")).toContainText("Lab: nothing is saved.");
});

test("V1.2 P1: a new partial line takes focus; Esc on it drops the line, never saves", async ({ page }) => {
  await page.goto("/lab/backtest/session");
  const r = row(page);
  await r.getByRole("button", { name: "Partial exit" }).click();
  const line = r.getByRole("list", { name: "Partial exits" }).getByRole("listitem").first();
  await expect(line.getByLabel("Time")).toBeFocused();
  await page.keyboard.press("t");
  await expect(line.getByLabel("Time")).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(r.getByRole("list", { name: "Partial exits" })).toHaveCount(0);
  await expect(r.getByRole("button", { name: "Partial exit" })).toBeFocused();
  await expect(r.getByRole("status")).toContainText("Partial exit 1 removed.");
});

test("6C: a session's Trades · Stats tabs, its figures in R only, and the rule sets from /backtest", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await settled(page);
  await page.getByRole("navigation", { name: "Session" }).getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/backtest\/mar\/stats$/);
  await expect(page.getByRole("link", { name: "Stats" })).toHaveAttribute("aria-current", "page");
  const net = page.locator("section[aria-labelledby='bt-stats-net']");
  await expect(net).toContainText("12 trades");
  await expect(net).toContainText("+5.13R");
  await expect(net).toContainText("Counted apart: 2 discretionary, 1 not graded yet.");
  // R only: no Lots column, whatever the view mode.
  await expect(page.getByRole("columnheader", { name: "Lots" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "SLQ · rules" })).toBeVisible();

  await page.goto("/lab/app-shell/backtest");
  await settled(page);
  await expect(page.getByRole("heading", { name: /SLQ · present rules \(graded since 23 Nov 2026\)/ })).toBeVisible();
  await page.getByRole("link", { name: /View stats for SLQ · Rules as of/ }).click();
  await expect(page).toHaveURL(/cohort=/);
  const sets = page.getByRole("navigation", { name: "Rule sets" });
  await expect(sets.getByRole("link", { name: /SLQ · rules as of 10 Nov 2026/ })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("section[aria-labelledby='bt-stats-net']")).toContainText("+9.95R");
  await sets.getByRole("link", { name: /SLQ · present rules ·/ }).click();
  await expect(sets.getByRole("link", { name: /SLQ · present rules ·/ })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("section[aria-labelledby='bt-stats-net']")).toContainText("+5.13R");
});

test("6C: Trades ↔ Stats keeps the header and focus on the tab; a stale rule-set link says so", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await settled(page);
  const tabs = page.getByRole("navigation", { name: "Session" });
  await tabs.getByRole("link", { name: "Stats" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/mar\/stats$/);
  await expect(tabs.getByRole("link", { name: "Stats" })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: "Stats" })).toBeFocused();
  // The same actions on both tabs.
  await expect(page.getByRole("link", { name: "Import CSV" }).last()).toBeVisible();
  await page.goto("/lab/app-shell/backtest/stats?model=x&cohort=bogus");
  await settled(page);
  await expect(page.getByRole("status").filter({ hasText: "That rule set isn't in your backtest" })).toBeVisible();
});

test("6C-ii (Q193): rules edited since the last grade: the hero says so, with no figures", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest?rules=edited");
  await settled(page);
  const hero = page.locator("section[aria-labelledby='bt-current']");
  await expect(hero.getByRole("heading", { name: "SLQ · present rules" })).toBeVisible();
  await expect(hero).toContainText("No trades graded on your present SLQ rules yet");
  await expect(hero).not.toContainText("+");
});

test("Compare keeps both expectancy samples and the figures table within a phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/app-shell/backtest/compare");
  await settled(page);
  const hero = page.locator("section[aria-labelledby='cmp-gap']");
  await expect(hero.getByText("12 total · 12 with R")).toHaveCount(2);
  await expect(page.getByRole("row", { name: /Trades with R/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("6C-ii: Compare from the hero, then switch the live side and the backtest set by keyboard", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest");
  await settled(page);
  await page.locator("section[aria-labelledby='bt-current']").getByRole("link", { name: "Compare with live" }).click();
  await expect(page).toHaveURL(/\/compare\?model=slq&cohort=/);
  await expect(page.getByRole("heading", { level: 1, name: "Live vs Backtest" })).toBeVisible();
  const live = page.getByRole("combobox", { name: "Live side" });
  await live.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: "All live trades on SLQ" }).click();
  await expect(page).toHaveURL(/live=all/);
  await page.getByRole("combobox", { name: "Backtest side" }).click();
  await page.getByRole("option", { name: /Rules as of 10 Nov 2026/ }).click();
  await expect(page).toHaveURL(/cohort=77be7c77f7714bd3/);
  await expect(page.getByText("no longer in the model").first()).toBeVisible();
  await page.goto("/lab/app-shell/backtest/compare?model=slq&cohort=bogus");
  await settled(page);
  await expect(page.getByRole("status").filter({ hasText: "That rule set isn't in your backtests" })).toBeVisible();
});

test("6C-ii (Q194): a session on two rule sets pools them, and each set filters", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/may/stats");
  await settled(page);
  const sets = page.getByRole("navigation", { name: "Rule sets" });
  await expect(sets.getByRole("link", { name: /^All rule sets/ })).toHaveAttribute("aria-current", "page");
  const net = page.locator("section[aria-labelledby='bt-stats-net']");
  await expect(net).toContainText("8 trades");
  await expect(net).toContainText("span 2 rule sets");
  await sets.getByRole("link", { name: /rules as of/ }).click();
  await expect(page).toHaveURL(/cohort=77be7c77f7714bd3/);
  await expect(net).toContainText("4 trades");
  await expect(net).not.toContainText("rule sets");
});

test("6C-ii (Q195): with no backtest account, New session says Save makes one", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/new?accounts=none");
  await settled(page);
  await expect(page.getByText("Backtest · 100,000 USD", { exact: true })).toBeVisible();
  await expect(page.getByText("Made for you when you save")).toBeVisible();
});

test("V1.2 P0-4: a GBP session with no USD rate says how to add one; locked rates read as text", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/apr");
  // Said before anything is typed, with the way out as a link.
  await expect(row(page).getByText("EUR/USD is valued in USD and this account is in GBP.")).toBeVisible();
  const link = row(page).getByRole("link", { name: "Add a USD rate" });
  await expect(link).toBeVisible();
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Enter");
  // In the lab Enter only says nothing is saved; the notice stays once, never doubled.
  await expect(row(page).getByText("EUR/USD is valued in USD and this account is in GBP.")).toHaveCount(1);
  await page.goto("/lab/app-shell/backtest/new?accounts=gbp-locked");
  await settled(page);
  await expect(page.getByText("1 USD = 0.79 GBP", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Locked: this session has trades, so its rates stay as they were.").filter({ visible: true })).toBeVisible();
});

test("V1.2 P0-3: Add trade on a GBP session reads money in £ and converts the instrument's costs", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/add-trade/gbp");
  await expect(page.getByRole("columnheader", { name: /Commission \(£\)/ })).toBeVisible();
  await page.getByRole("button", { name: /^Apply the instrument.s costs$/ }).click();
  await expect(page.getByText(/−£/).first()).toBeVisible();
});

test("V1.2 P1: Grade #N opens the grading drawer; Esc steps back, then closes it, and focus returns to Grade #N", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await settled(page);
  const grade = page.getByRole("button", { name: "Grade #15" });
  await grade.click();
  const drawer = page.getByRole("dialog", { name: "Grade #15" });
  await expect(drawer).toBeVisible();
  const panel = drawer.locator('[aria-labelledby="grade-title"]');
  await expect(panel).toBeFocused();
  // No key help on screen (Ikram, 8 Dec 2026): Esc closes the drawer.
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(grade).toBeFocused();
  await expect(page.getByText("#15 left to grade.")).toBeAttached();
});

test("V1.2 P1: Enter on the row saves and grades in the drawer; Save there closes it", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await fill(page, { open: "08:20", close: "09:10", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Grade the trade just saved" });
  await expect(drawer).toBeVisible();
  // Save is ignored in the panel's first moment (a second Enter from the row), so wait as a person would.
  await page.waitForTimeout(450);
  await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  // A needed tag first: pick it, then save.
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText(/^The trade just saved graded: /)).toBeAttached();
  await expect(row(page).getByLabel(/^Open/)).toBeFocused();
});

test("V1.2 P1: the running strip shows every logged trade on a quieter line", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await expect(page.getByRole("region", { name: "This session so far" })).toContainText("All 15 logged, graded or not:");
});

test("V1.2 P1: a session's Stats show where the edge lives (instruments, side, setups, exits, instrument by session)", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar/stats");
  await settled(page);
  for (const name of ["Instruments", "Long vs short", "Setups", "Sessions", "Exit"]) await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const grid = page.getByRole("region", { name: "Instruments by session", exact: true });
  await expect(grid).toContainText("USD/CAD");
  await expect(grid).toContainText("New York");
  await expect(page.locator("section", { has: page.getByRole("heading", { name: "Exit", exact: true }) })).toContainText("At entry");
});

test("Audit: a session trade's grade page leads back to its session, not to the /grade queue", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest-grade/mar");
  // No queue chip that would open /grade/<id>, where a backtest trade can't be graded.
  await expect(page.getByRole("navigation", { name: "Trades to grade" })).toHaveCount(0);
  const back = page.getByRole("link", { name: "Back to the session" });
  await expect(back).toHaveAttribute("href", "/lab/app-shell/backtest/mar");
  // One trade on its own: Save returns, so there is no "next".
  await expect(page.getByRole("button", { name: /^Save & next/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Save\b/ }).first()).toBeVisible();
});

test("Audit: the session's grading drawer saves with Save, not Save & next", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await page.getByRole("button", { name: /Grade #15/ }).first().click();
  const drawer = page.getByRole("dialog", { name: "Grade #15" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: /^Save & next/ })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: /^Save\b/ }).first()).toBeVisible();
});

test("Audit: the session list shows each verdict, typed exits, and Grade again opens the drawer", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const list = page.locator("section", { has: page.getByRole("heading", { name: "Trades in this session" }) });
  await expect(list.getByRole("img", { name: /All rules kept|Passed model/ }).first()).toBeAttached();
  await expect(list).toContainText("typed");
  await list.getByRole("button", { name: "Grade again #1", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Grade #1" })).toBeVisible();
});

test("Audit: Stop needed clears in the bar and the list once a valid stop is typed", async ({ page }) => {
  await page.goto("/lab/grade/12-oct");
  const bar = page.locator("p", { hasText: "Trade 2 of 2" });
  await expect(bar).toContainText("Stop needed");
  await page.getByLabel(/^Initial stop/).fill("1.11979");
  await page.getByLabel(/^Initial stop/).press("Tab");
  await expect(bar).not.toContainText("Stop needed");
  await page.getByRole("button", { name: "All trades" }).click();
  await expect(page.getByRole("menu", { name: "All trades" }).getByRole("group", { name: "October 2026" })).toContainText("Mon 12");
});

test("V1.2 P2-b: by mouse, Exit at fills the exit, and Save, grade later saves without grading", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await r.getByLabel(/^Open/).fill("08:20");
  await r.getByLabel("Close", { exact: true }).fill("10:05");
  await r.getByLabel("Entry", { exact: true }).fill("1.08620");
  await r.getByLabel("Stop", { exact: true }).fill("1.08580");
  const exitAt = r.getByRole("group", { name: "Exit at" });
  // Audit P2-7: no target typed yet, so there is no Target button (hidden, not disabled); Stop and Entry show.
  await expect(exitAt.getByRole("button", { name: "Target" })).toHaveCount(0);
  await expect(exitAt.getByRole("button", { name: "Stop" })).toBeVisible();
  await r.getByLabel("Target (optional)").fill("1.08700");
  await exitAt.getByRole("button", { name: "Target" }).click();
  await expect(r.getByRole("textbox", { name: /^Exit/ })).toHaveValue("1.08700");
  await expect(exitAt.getByRole("button", { name: "Target" })).toHaveAttribute("aria-pressed", "true");
  await r.getByRole("button", { name: "Save, grade later" }).click();
  await expect(r.getByRole("status")).toHaveText(/^Trade #\d+ saved\. It waits in the Grade column below\.$/);
  // No key hints on screen (Ikram, 8 Dec 2026); the keys still work.
  await expect(r.locator("kbd")).toHaveCount(0);
});

test("V1.2 P2-b: the running strip draws the session's curve by trade number", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await expect(page.getByRole("img", { name: /^Cumulative net R by trade number: \+5\.13R after 12 trades$/ })).toBeVisible();
});

test("Q191: Esc clears the row without saving, with Restore", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  const date = await r.getByLabel("Market date").inputValue();
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Escape");
  await expect(r.getByRole("status")).toHaveText("Row cleared. Nothing was saved.");
  await expect(r.getByLabel(/^Open/)).toHaveValue("");
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("");
  await expect(r.getByLabel("Market date")).toHaveValue(date);
  await expect(r.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await r.getByRole("button", { name: "Restore" }).click();
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("1.08620");
  await expect(r.getByLabel(/^Open/)).toHaveValue("08:20");
  await expect(r.getByRole("button", { name: "Restore" })).toHaveCount(0);
});

test("Q192: a session's trade can be removed after a confirm, and restored", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await settled(page);
  const list = page.locator("section[aria-labelledby='session-trades']");
  const bin = list.getByRole("button", { name: /^Remove trade #\d+$/ }).first();
  const name = (await bin.getAttribute("aria-label")) ?? "";
  const n = name.replace("Remove trade #", "");
  await bin.click();
  await expect(list.getByText(`Remove #${n}?`)).toBeVisible();
  await list.getByRole("button", { name: "Cancel" }).click();
  await expect(list.getByRole("button", { name })).toBeFocused();
  await list.getByRole("button", { name }).click();
  await list.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(list.getByRole("status")).toContainText(`Trade #${n} removed.`);
  await expect(list.getByRole("button", { name: "Restore" })).toBeFocused();
  await list.getByRole("button", { name: "Restore" }).click();
  await expect(list.getByRole("status")).toHaveText(`Trade #${n} is back in the session.`);
});

test("P1-1: Compare breaks the gap into friction, rules and the rest, from backtest to live expectancy", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/compare?model=slq&friction=0.05");
  await settled(page);
  const gap = page.locator("section[aria-labelledby='cmp-gap-steps']");
  await expect(gap.getByRole("heading", { name: "Where the gap comes from" })).toBeVisible();
  const steps = gap.getByRole("listitem");
  await expect(steps.first()).toContainText("Backtest expectancy");
  await expect(steps.nth(1)).toContainText("Friction");
  await expect(steps.nth(1)).toContainText("−0.05R");
  await expect(gap).toContainText("Outcome variance and overlap");
  await expect(steps.last()).toContainText("Live expectancy");
});

test("Backtest Stats: likely ranges and the longest runs, from 10 trades with R (fixtures.md)", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar/stats");
  await expect(page.getByText("likely 19–68%").first()).toBeVisible();
  await expect(page.getByText("likely −0.60R to +1.46R").first()).toBeVisible();
  await expect(page.getByText("longest run 1 W · 2 L").first()).toBeVisible();
});

test("V1.2 P2: a stop far from your usual one on the pair makes Save ask once", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  // The lab session's earlier EUR/USD stops have a median of 6 pips; 20 pips is 3.3×.
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08420", exit: "1.08700" });
  await page.keyboard.press("Shift+Enter");
  await expect(r.getByRole("status")).toContainText("A typo?");
  // The stop is marked; its words float under it while it has focus.
  await expect(r.locator("[data-field-hint]").getByText(/Stop is 3\.3× your usual 6 pips on EUR\/USD/)).toBeVisible();
  await expect(r.getByLabel("Stop", { exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Enter");
  await expect(r.getByRole("status")).toContainText("It waits in the Grade column below.");
});

test("Audit P2-7: the row's preview and Exit at wait for prices", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await expect(r.getByRole("group", { name: "Exit at" })).toHaveCount(0);
  const preview = r.getByRole("group", { name: "Preview" });
  await expect(preview).toContainText("Type the times, entry, stop and exit to see R, size, risk and costs.");
  await expect(preview).not.toContainText("—");
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await expect(preview).toContainText("R after costs");
  await expect(preview).not.toContainText("Type the entry");
});

test("Rules kept: the session list shows 5/5 with ✕ or the A+ laurel, and Grade again on hover or focus", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const list = page.locator("section", { has: page.getByRole("heading", { name: "Trades in this session" }) });
  // Each graded trade shows the rules kept (11–12 Dec 2026); the simplified label stays for screen readers and tooltip.
  await expect(list.getByRole("img", { name: /^All rules kept · 5\/5 · A\+$/ }).first()).toBeAttached();
  await expect(list.getByTitle("A+").first()).toBeAttached();
  await expect(list.locator("[data-mark]").first()).toBeVisible();
  const again = list.getByRole("button", { name: "Grade again #1", exact: true });
  await expect(again).toBeVisible();
  await expect(again).toHaveCSS("text-decoration-color", "rgba(0, 0, 0, 0)");
  await again.focus();
  await expect(again).not.toHaveCSS("text-decoration-color", "rgba(0, 0, 0, 0)");
});

test("Audit P2-3: a sample milestone says what it means and links Compare", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar/milestone");
  const strip = page.getByRole("region", { name: "This session so far" });
  await expect(strip).toContainText("30 trades: enough to compare with live.");
  await expect(strip.getByRole("link", { name: "Compare with live" })).toHaveAttribute("href", /\/lab\/app-shell\/backtest\/compare\?model=/);
  // Not on the session as it is (12 rule-following trades).
  await page.goto("/lab/app-shell/backtest/mar");
  await expect(page.getByRole("region", { name: "This session so far" })).not.toContainText("enough to compare");
});

test("Audit P1-4: Compare gives the gap a likely range and says whether it could be noise", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/compare");
  await settled(page);
  const hero = page.locator("section[aria-labelledby='cmp-gap']");
  await expect(hero).not.toContainText("differences may be noise");
  await expect(hero.getByRole("note")).toHaveText(/likely range includes 0|likely (trails|beats) the backtest|too few to judge the gap/);
});

// N06 (#181): the replay bookmark strip above the entry row.
const strip = (page: Page) => page.locator("[data-bookmark]").filter({ visible: true });

test("N06: Resume fills the row's date, open and pair and focuses Entry; twice then one Save is one trade", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar/bookmark");
  const b = strip(page);
  const r = row(page);
  await expect(b).toContainText("Tue 17 Mar 2026 · 10:35 London · EUR/USD · M5");
  await expect(b).toContainText("Next: London sweep of the Asia low into 1.0720");
  await expect(b.getByRole("link", { name: /Open chart/ })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(b.getByText(/^Saved 2 days ago$/)).toBeVisible();
  const trades = page.locator("table tbody tr").filter({ visible: true });
  const before = await trades.count();
  await b.getByRole("button", { name: "Resume" }).click();
  await b.getByRole("button", { name: "Resume" }).click();
  await expect(r.getByLabel("Market date")).toHaveValue("2026-03-17");
  await expect(r.getByLabel(/^Open/)).toHaveValue("10:35");
  await expect(r.getByLabel("Entry", { exact: true })).toBeFocused();
  await expect(b.locator("[data-bookmark-status]")).toHaveText(/Row set to Tue 17 Mar 2026 · 10:35 · EUR\/USD\. Nothing was saved\./);
  // Resuming saved nothing.
  await expect(trades).toHaveCount(before);
  await r.getByLabel("Close", { exact: true }).fill("11:20");
  await r.getByLabel("Entry", { exact: true }).fill("1.08620");
  await r.getByLabel("Stop", { exact: true }).fill("1.08580");
  await r.getByLabel("Exit", { exact: true }).fill("1.08700");
  await page.keyboard.press("Shift+Enter");
  await expect(r.getByRole("status")).toHaveText(/^Trade #\d+ saved\./);
  await expect(trades).toHaveCount(before + 1);
  // R3: offered, one click, never automatic; the offer is announced and replaces the old "Row set" line.
  await expect(b).toContainText("Tue 17 Mar 2026 · 10:35");
  await expect(b.locator("[data-bookmark-status]")).toHaveText("");
  await expect(b.getByRole("status").filter({ hasText: "Trade saved, closed 11:20." })).toHaveCount(1);
  await b.getByRole("button", { name: "Move bookmark to 11:20" }).click();
  await expect(b).toContainText("Tue 17 Mar 2026 · 11:20 London · EUR/USD · M5");
  await expect(b).toContainText("Next: London sweep of the Asia low into 1.0720");
  await expect(b.getByRole("button", { name: /Move bookmark/ })).toHaveCount(0);
  await expect(b.locator("[data-bookmark-status]")).toHaveText("Bookmark moved to 11:20.");
});

test("N06: Edit checks its fields, Esc changes nothing, Save bookmark keeps it", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar/bookmark");
  const b = strip(page);
  await b.getByRole("button", { name: "Edit" }).click();
  const form = b.getByRole("form", { name: "Edit bookmark" });
  await expect(form.getByLabel("Market date")).toBeFocused();
  await form.getByLabel("Chart link (optional)").fill("javascript:alert(1)");
  await form.getByLabel(/^Time \(/).fill("10:50");
  await form.getByRole("button", { name: "Save bookmark" }).click();
  await expect(form.getByText("A chart link must start with https:// and be a full web address.")).toBeVisible();
  await expect(form.getByLabel("Chart link (optional)")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  await expect(b.getByRole("button", { name: "Edit" })).toBeFocused();
  await expect(b).toContainText("10:35 London");
  await b.getByRole("button", { name: "Edit" }).click();
  await form.getByLabel(/^Time \(/).fill("1050");
  await form.getByRole("button", { name: "H1" }).click();
  await form.getByRole("button", { name: "Skipped setup", exact: true }).click();
  await expect(form.getByLabel("Skipped setup 3, time")).toBeFocused();
  await form.getByLabel("Skipped setup 3, time").fill("10:40");
  await form.getByLabel("Skipped setup 3, note").fill("Inside bar, no sweep");
  await form.getByRole("button", { name: "Save bookmark" }).click();
  await expect(form).toHaveCount(0);
  await expect(b).toContainText("Tue 17 Mar 2026 · 10:50 London · EUR/USD · H1");
  await b.getByRole("button", { name: "Skipped 3" }).click();
  await expect(b.getByRole("listitem")).toHaveCount(3);
  await expect(b.getByText(/^Saved just now$/)).toBeVisible();
});

test("N06: a blank session offers Add bookmark; an archived one shows it as text only", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const b = strip(page);
  await expect(b).toContainText("No bookmark yet · Add one when you stop");
  await expect(b.getByRole("button", { name: "Resume" })).toHaveCount(0);
  await b.getByRole("button", { name: "Add bookmark" }).click();
  await expect(b.getByRole("form", { name: "Edit bookmark" })).toBeVisible();
  await page.goto("/lab/app-shell/backtest/mar/archived");
  const a = strip(page);
  await expect(a).toContainText("Tue 17 Mar 2026 · 10:35 London");
  await expect(a.getByRole("button", { name: /Resume|Edit/ })).toHaveCount(0);
  await expect(row(page)).toHaveCount(0);
});
