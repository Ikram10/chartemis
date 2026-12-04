import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

/** Phase 6: the backtest lab and the session workbench's lab twin (nothing is saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/backtest", "/lab/backtest/session", "/lab/backtest/compare", "/lab/app-shell/backtest", "/lab/app-shell/backtest/new", "/lab/app-shell/backtest/mar", "/lab/app-shell/backtest/mar/stats", "/lab/app-shell/backtest/stats"];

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
  await expect(page.getByRole("heading", { name: /SLQ · latest rules \(graded since 23 Nov 2026\)/ })).toBeVisible();
  await page.getByRole("link", { name: /View stats for SLQ · Rules as of/ }).click();
  await expect(page).toHaveURL(/cohort=/);
  const sets = page.getByRole("navigation", { name: "Rule sets" });
  await expect(sets.getByRole("link", { name: /SLQ · rules as of 10 Nov 2026/ })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("section[aria-labelledby='bt-stats-net']")).toContainText("+9.95R");
  await sets.getByRole("link", { name: /SLQ · latest rules ·/ }).click();
  await expect(sets.getByRole("link", { name: /SLQ · latest rules ·/ })).toHaveAttribute("aria-current", "page");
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
  await expect(page.getByRole("link", { name: "Add trade" }).last()).toBeVisible();
  await page.goto("/lab/app-shell/backtest/stats?model=x&cohort=bogus");
  await settled(page);
  await expect(page.getByRole("status").filter({ hasText: "That rule set isn't in your backtest" })).toBeVisible();
});
