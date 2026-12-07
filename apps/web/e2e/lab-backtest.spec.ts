import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

/** Phase 6: the backtest lab and the session workbench's lab twin (nothing is saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/backtest", "/lab/backtest/session", "/lab/backtest/session/partials", "/lab/backtest/compare", "/lab/app-shell/backtest", "/lab/app-shell/backtest/new", "/lab/app-shell/backtest/mar", "/lab/app-shell/backtest/mar/stats", "/lab/app-shell/backtest/stats", "/lab/app-shell/backtest?rules=edited", "/lab/app-shell/backtest/compare", "/lab/app-shell/backtest/new?accounts=none", "/lab/app-shell/backtest/may/stats"];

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
  await r.getByLabel("Exit (T · L · E)").fill(values.exit);
}

test("the workbench: focus starts in the row, B/S set the side, N the next-day close", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await page.keyboard.press("s");
  await expect(r.getByRole("radio", { name: "Short (S)" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("b");
  await expect(r.getByRole("radio", { name: "Long (B)" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("n");
  await expect(r.getByRole("button", { name: "Next day (N)" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("n");
  await expect(r.getByRole("button", { name: "Next day (N)" })).toHaveAttribute("aria-pressed", "false");
});

test("the workbench: Save on a blank row names each problem and moves focus to the first", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  // Focus lands in the row once it has hydrated; Enter before that does nothing.
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await page.keyboard.press("Enter");
  // Each field says what it needs while in focus; the others are marked, and Save counts them (Ikram, 7 Dec 2026).
  await expect(r.getByText("Type the open as HH:MM, e.g. 08:20.")).toBeVisible();
  await expect(r.getByText("Type the entry price.")).toBeHidden();
  await expect(r.getByLabel("Entry", { exact: true })).toHaveAccessibleDescription("Type the entry price.");
  await expect(r.getByText("5 to fix")).toBeVisible();
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  // A close before the open asks for N.
  await fill(page, { open: "10:00", close: "09:00", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Enter");
  await expect(r.getByText(/The close is before the open/)).toBeVisible();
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
  await expect(r.getByRole("status")).toHaveText("Saved. It waits in the Grade column below.");
  await expect(r.getByLabel(/^Open/)).toHaveValue("");
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await expect(r.getByLabel("Market date")).toHaveValue(date);
  await r.getByRole("button", { name: "Undo" }).click();
  await expect(r.getByRole("status")).toHaveText("Undone: the trade is archived and left out of every figure.");
  await expect(r.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("Q191: Esc clears the row; a typed row asks first, keeping the date and side", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  const date = await r.getByLabel("Market date").inputValue();
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Escape");
  await expect(r.getByRole("status")).toHaveText("Esc again discards this row. Shift+Enter saves it for later.");
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("1.08620");
  await page.keyboard.press("Escape");
  await expect(r.getByRole("status")).toHaveText("Row cleared.");
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("");
  await expect(r.getByLabel("Market date")).toHaveValue(date);
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  // Put it back restores the row; clearing again needs the two presses again.
  await r.getByRole("button", { name: "Put it back" }).click();
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("1.08620");
  await expect(r.getByRole("button", { name: "Put it back" })).toHaveCount(0);
  await r.getByLabel(/^Open/).focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("");
  // An empty row clears at once, with nothing to say.
  await page.keyboard.press("Escape");
  await expect(r.getByText(/^Esc again discards/)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
  await expect(r.getByLabel("Exit (T · L · E)")).toHaveValue("1.08650");
});

test("V1.2 P1: Tab goes from Close straight to Entry (Next day and Side are keys)", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(r.getByLabel("Close", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(r.getByLabel("Entry", { exact: true })).toBeFocused();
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
  await r.getByLabel("Entry", { exact: true }).fill("1.08620");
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
  // The dialog's Esc is not the row's: nothing is armed or cleared (ux-review V1.2 P2).
  await expect(r.getByText(/^Esc again discards/)).toHaveCount(0);
  await expect(r.getByLabel("Entry", { exact: true })).toHaveValue("1.08620");
  // Focus returns to what opened it; the next opening starts blank.
  await expect(r.getByRole("button", { name: "Add instrument" })).toBeFocused();
  await r.getByRole("button", { name: "Add instrument" }).click();
  await expect(dialog.getByLabel("Symbol")).toHaveValue("");
});

test("V1.2 P1: a completed price shows what it reads as, and a likely typo makes Save ask once", async ({ page }) => {
  await page.goto("/lab/backtest/session");
  const r = row(page);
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
  // Keys help open: the first Esc closes only the help.
  await page.keyboard.press("?");
  await expect(panel).toHaveAttribute("data-keys-open", "");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeVisible();
  await expect(panel).not.toHaveAttribute("data-keys-open", "");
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

test("Q192: Remove asks first, renumbers the session, and Undo brings the trade back", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const list = page.getByRole("region", { name: "Trades in this session" });
  const rows = list.getByRole("row");
  const before = await rows.count();
  const menus = list.getByRole("button", { name: /^Actions for trade #/ });
  const firstName = await menus.first().getAttribute("aria-label");
  const n = Number(firstName!.replace(/\D/g, ""));
  // Remove an older trade, so the newer ones renumber.
  await list.getByRole("button", { name: `Actions for trade #${n - 1}` }).click();
  await page.getByRole("menuitem", { name: "Remove trade" }).click();
  const dialog = page.getByRole("dialog", { name: `Remove trade #${n - 1}?` });
  await expect(dialog).toContainText("the trades after it are renumbered");
  await expect(dialog.getByRole("button", { name: "Keep it" })).toBeFocused();
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(rows).toHaveCount(before - 1);
  await expect(list.getByRole("button", { name: `Actions for trade #${n}` })).toHaveCount(0);
  await expect(list.getByRole("status")).toContainText(`#${n - 1} removed.`);
  await list.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(before);
  await expect(list.getByRole("status")).toHaveText(`#${n - 1} is back.`);
  await expect(list.getByRole("button", { name: `Actions for trade #${n}` })).toBeVisible();
});

test("V1.2 P2: a stop far from your usual one on the pair makes Save ask once", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  // The lab session's earlier EUR/USD stops have a median of 6 pips; 20 pips is 3.3×.
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08420", exit: "1.08700" });
  await page.keyboard.press("Shift+Enter");
  await expect(r.getByRole("status")).toContainText("A typo?");
  // The stop is marked; its words float under it while it has focus.
  await expect(r.getByText(/Stop is 3\.3× your usual 6 pips on EUR\/USD/)).toBeVisible();
  await expect(r.getByLabel("Stop", { exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Enter");
  await expect(r.getByRole("status")).toHaveText("Saved. It waits in the Grade column below.");
});

test("V1.2 P2: the session's default pair is picked from your instruments, or Any instrument", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/new");
  const pair = page.getByLabel("Default pair");
  await pair.click();
  await expect(page.getByRole("option", { name: "Any instrument" })).toBeVisible();
  await expect(page.getByRole("option", { name: "EUR/USD" })).toBeVisible();
  await page.getByRole("option", { name: "Any instrument" }).click();
  await expect(pair).toContainText("Any instrument");
});
