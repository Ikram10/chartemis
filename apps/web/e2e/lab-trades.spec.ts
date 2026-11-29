import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/trades/day", "/lab/trades/week", "/lab/trades/table", "/lab/trades/table?columns=open"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
  // The Table view streams its query-dependent part; let it settle before checking colours.
  await page.waitForLoadState("networkidle");
}

/** Visible elements only: a query route can leave a hidden streamed copy in the DOM (handoff, known issues). */
const visible = (page: Page, selector: string) => page.locator(selector).filter({ visible: true });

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

test("Day view: newest day first and open; another day opens with the keyboard; a row links to its trade", async ({ page }) => {
  await open(page, "/lab/trades/day");
  const toggles = page.getByRole("article").getByRole("button", { name: /Nov 2026$/ });
  await expect(toggles.first()).toHaveText(/Thu, 19 Nov 2026/);
  await expect(toggles.first()).toHaveAttribute("aria-expanded", "true");
  const second = toggles.nth(1);
  await expect(second).toHaveAttribute("aria-expanded", "false");
  await second.focus();
  await page.keyboard.press("Enter");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: /Open EUR\/USD short, 19 Nov 08:42/ }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/19-nov$/);
});

test("Week view: Monday to Friday tiles, newest week first, and the week's Discipline score", async ({ page }) => {
  await open(page, "/lab/trades/week");
  const first = page.getByRole("article").first();
  await expect(first).toContainText("16 – 20 Nov 2026");
  const tiles = first.getByRole("list", { name: /Monday to Friday/ }).getByRole("listitem");
  await expect(tiles).toHaveCount(5);
  await expect(tiles.first()).toContainText("Mon 16");
  await expect(tiles.last()).toContainText("Fri 20");
  await expect(first).toContainText("Discipline score");
  await expect(first).toContainText("93");
  await expect(first).toContainText("of 3 reviewed trades");
});

test("Table view: net +10.57R, then $, then R without money in privacy", async ({ page }) => {
  await open(page, "/lab/trades/table");
  const summary = visible(page, "section[aria-labelledby=trades-summary]");
  await expect(summary).toContainText("+10.57R");
  const group = page.getByRole("radiogroup", { name: "View mode" });
  await group.getByRole("radio", { name: "Account currency" }).click();
  await expect(summary).toContainText("+$10,554.45");
  await group.getByRole("radio", { name: /Privacy/ }).click();
  await expect(summary).toContainText("+10.57R");
  await expect(summary).toContainText("+2.99R");
  await expect(page.getByRole("main")).not.toContainText("$10,554.45");
});

test("Table view: the column chooser hides a column; selection shows the bulk actions; one page of 12", async ({ page }) => {
  await open(page, "/lab/trades/table?columns=open");
  const table = visible(page, "section[aria-labelledby=trades-table] table");
  await expect(table.getByRole("columnheader", { name: "Model" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Model" }).click();
  await expect(table.getByRole("columnheader", { name: "Model" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await table.getByRole("checkbox", { name: /Select EUR\/USD short, 19 Nov/ }).click();
  await expect(visible(page, "[aria-label='Bulk actions']")).toContainText("1 selected");
  await expect(visible(page, "nav[aria-label=Pages]")).toContainText("1–12 of 12");
});

test("privacy on the Week view hides lots and commissions, keeps R", async ({ page }) => {
  await open(page, "/lab/trades/week");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  const first = page.getByRole("article").first();
  await expect(first).toContainText("+3.78R");
  const html = await first.innerHTML();
  expect(html).not.toContain("44.07");
  expect(html).not.toContain("$220.35");
});
