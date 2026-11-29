import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/notebook",
  "/lab/notebook/trade/16-nov",
  "/lab/notebook/trade/12-oct",
  "/lab/notebook/trade/19-nov",
  "/lab/notebook/trade/19-nov/templates",
  "/lab/notebook/day/18-nov",
  "/lab/notebook/day/19-nov",
  "/lab/notebook/day/4-nov",
  "/lab/notebook/recap/18-nov",
  "/lab/notebook/my-notes",
] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("folders are a tree with counts; arrows move, Enter opens a folder", async ({ page }) => {
  await open(page, "/lab/notebook");
  const tree = page.getByRole("tree", { name: "Folders" });
  await expect(tree.getByRole("treeitem", { name: /Trade Notes/ })).toHaveAttribute("aria-selected", "true");
  await expect(tree.getByRole("treeitem", { name: /All notes/ })).toContainText("40");
  await tree.getByRole("treeitem", { name: /Trade Notes/ }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(tree.getByRole("treeitem", { name: /Daily Journal/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tree.getByRole("treeitem", { name: /Daily Journal/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("status").filter({ hasText: /notes?$/ })).toHaveText("14 notes");
});

test("search filters the list and announces the count", async ({ page }) => {
  await open(page, "/lab/notebook");
  await page.getByLabel("Search notes").fill("usd/cad");
  await expect(page.getByRole("status").filter({ hasText: /match/ })).toHaveText("4 notes match “usd/cad”");
  await expect(page.getByRole("list", { name: "Trade Notes notes" }).getByRole("listitem")).toHaveCount(4);
});

test("focus order runs folders → search → note list → editor", async ({ page }) => {
  await open(page, "/lab/notebook");
  // The tree is one tab stop; End reaches Trash inside it.
  await page.getByRole("treeitem", { name: /Trade Notes/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("treeitem", { name: /Trash/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Add folder" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Search notes")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("list", { name: "Trade Notes notes" }).getByRole("link").first()).toBeFocused();
  // Out of the note list, the next stop is the editor's first control.
  const list = page.getByRole("list", { name: "Trade Notes notes" });
  for (let i = 0; i < 60 && (await list.evaluate((el) => el.contains(document.activeElement))); i++) await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Favorite" })).toBeFocused();
});

test("an unreviewed trade's note is listed, highlighted and empty", async ({ page }) => {
  await open(page, "/lab/notebook/trade/19-nov");
  const current = page.getByRole("list", { name: "Trade Notes notes" }).locator("[aria-current=page]");
  await expect(current).toContainText("19 Nov");
  await expect(current).toContainText("Not reviewed");
  await expect(current).toBeInViewport();
  await expect(page.getByText("Trade note · Not reviewed yet")).toBeVisible();
});

test("today's journal is open, not finished; 12 Oct's open note is scrolled into view", async ({ page }) => {
  await open(page, "/lab/notebook/day/19-nov");
  await expect(page.getByText(/Daily Journal · In progress · plan done 07:12/)).toBeVisible();
  await open(page, "/lab/notebook/trade/12-oct");
  await expect(page.getByRole("list", { name: "Trade Notes notes" }).locator("[aria-current=page]")).toBeInViewport();
});

test("View trade details opens the trade page", async ({ page }) => {
  await open(page, "/lab/notebook");
  await page.getByRole("link", { name: "View trade details" }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/18-nov$/);
});

test("a trade with no note offers a template; the star table is the trade default", async ({ page }) => {
  await open(page, "/lab/notebook/trade/19-nov");
  await page.getByRole("button", { name: "Use a template" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose template" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Trade review \(star table\).*Default/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Trade review \(full\).*Audit rubric §2/ })).toBeVisible();
});

test("privacy masks money and size in the strip and the list; R and pips stay", async ({ page }) => {
  await open(page, "/lab/notebook");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  const strip = page.getByRole("region", { name: "Note summary" });
  await expect(strip).toContainText("−1.06R");
  await expect(strip).toContainText("pips");
  await expect(strip).not.toContainText("$");
  await expect(strip).not.toContainText("%");
  await expect(strip.getByText("•••")).toHaveCount(4);
  await expect(page.getByRole("list", { name: "Trade Notes notes" })).not.toContainText("$");
});

test("12 Oct: the old note's levels are a flagged legacy line, not used", async ({ page }) => {
  await open(page, "/lab/notebook/trade/12-oct");
  await expect(page.getByText(/Legacy review note, not used/)).toBeVisible();
  await expect(page.getByText(/differs from the trade target/)).toBeVisible();
  await expect(page.getByText("Data quality").filter({ visible: true }).first()).toBeVisible();
});

test("day journal: summed day result and the sample memo; 4 Nov has no trades", async ({ page }) => {
  await open(page, "/lab/notebook/day/6-nov");
  await expect(page.getByText(/Breakeven day/)).toBeVisible();
  await expect(page.getByText(/^PRE-MARKET BIAS MEMO —/)).toBeVisible();
  await open(page, "/lab/notebook/day/4-nov");
  await expect(page.getByText("No trades this day")).toBeVisible();
});

test("the sidebar Notebook item opens the Notebook", async ({ page }) => {
  await open(page, "/lab/dashboard");
  await page.getByRole("link", { name: "Notebook" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/lab\/notebook$/);
});
