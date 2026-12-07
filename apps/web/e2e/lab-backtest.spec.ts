import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

/** Phase 6: the backtest lab and the session workbench's lab twin (nothing is saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/backtest", "/lab/backtest/session", "/lab/backtest/compare", "/lab/app-shell/backtest", "/lab/app-shell/backtest/new", "/lab/app-shell/backtest/mar", "/lab/app-shell/backtest/mar/stats", "/lab/app-shell/backtest/stats", "/lab/app-shell/backtest?rules=edited", "/lab/app-shell/backtest/compare", "/lab/app-shell/backtest/new?accounts=none", "/lab/app-shell/backtest/may/stats"];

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
  await expect(r.getByText("Type the open as HH:MM, e.g. 08:20.")).toBeVisible();
  await expect(r.getByText("Type the entry price.")).toBeVisible();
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

test("the workbench: Esc saves to grade later, clears the row on the same date, and Undo archives it", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  const r = row(page);
  const date = await r.getByLabel("Market date").inputValue();
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await expect(r.getByLabel("Preview")).toContainText("R after costs");
  await expect(r.getByLabel("Preview")).not.toContainText("R after costs—");
  await page.keyboard.press("Escape");
  await expect(r.getByRole("status")).toHaveText("Saved. It waits in the Grade column below.");
  await expect(r.getByLabel(/^Open/)).toHaveValue("");
  await expect(r.getByLabel(/^Open/)).toBeFocused();
  await expect(r.getByLabel("Market date")).toHaveValue(date);
  await r.getByRole("button", { name: "Undo" }).click();
  await expect(r.getByRole("status")).toHaveText("Undone: the trade is archived and left out of every figure.");
  await expect(r.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("the workbench: Enter saves and opens the trade's grading", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/mar");
  await fill(page, { open: "08:20", close: "10:05", entry: "1.08620", stop: "1.08580", exit: "1.08700" });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/grade\/19-nov$/);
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
