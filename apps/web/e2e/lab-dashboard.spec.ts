import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;

async function openDashboard(page: Page, theme: (typeof THEMES)[number] = "midnight", path = "/lab/dashboard") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
}

/** The Net KPI numeral: the innermost card around the "Net …" heading. */
const netKpi = (page: Page) =>
  page.getByRole("heading", { level: 3, name: /^(Net |Gross pips$)/ }).locator("xpath=ancestor::section[1]").locator("p.type-kpi-hero");

test("the Dashboard opens in the shell with the active nav item and R by default", async ({ page }) => {
  await openDashboard(page);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: "R multiple" })).toBeChecked();
  await expect(netKpi(page)).toContainText("+10.57R");
});

for (const theme of THEMES) {
  test(`axe: no accessibility violations on the Dashboard in ${theme}`, async ({ page }) => {
    await openDashboard(page, theme);
    const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
    expect(summary).toEqual([]);
  });
}

test("the view-mode switch changes every amount: R → $ → % → pips → privacy (R, no money)", async ({ page }) => {
  await openDashboard(page);
  const group = page.getByRole("radiogroup", { name: "View mode" });

  await group.getByRole("radio", { name: "Account currency" }).click();
  await expect(netKpi(page)).toContainText("+$10,554.45");
  await expect(page.getByRole("heading", { name: "Cumulative net $" })).toBeVisible();

  await group.getByRole("radio", { name: "Percent of starting balance" }).click();
  await expect(netKpi(page)).toContainText("+10.55%");

  await group.getByRole("radio", { name: "Gross pips" }).click();
  await expect(netKpi(page)).toContainText("+124.5 pips");
  await expect(page.getByRole("heading", { level: 3, name: "Gross pips" })).toBeVisible();

  // Privacy hides money and size, not results (Ikram, 19 Nov 2026).
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(netKpi(page)).toContainText("+10.57R");
  await expect(page.getByRole("main")).not.toContainText("$10,554.45");
  await expect(page.getByRole("main")).not.toContainText("110,554");
  await expect(netKpi(page)).not.toContainText("+10.55%");
});

test("?filters=open shows the Filters panel; a pick shows as a count and a removable chip", async ({ page }) => {
  await openDashboard(page, "midnight", "/lab/dashboard?filters=open");
  await expect(page.getByRole("tablist", { name: "Filter categories" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Long" }).click();
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("button", { name: /1 filter/ })).toBeVisible();
  await page.getByRole("button", { name: "Remove filter Side: Long" }).click();
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveCount(0);
});

test("the collapsed rail keeps every item reachable, with a tooltip", async ({ page }) => {
  await openDashboard(page, "midnight", "/lab/collapsed");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByText("Add trade")).toHaveCount(0);
  await nav.getByRole("link", { name: "Dashboard" }).focus();
  await expect(page.locator('[data-slot="tooltip-content"]')).toContainText("Dashboard");

  await page.getByRole("button", { name: "Expand the sidebar" }).click();
  await expect(nav.getByRole("link", { name: "Add trade" })).toBeVisible();
});

test("every interactive element can be reached by Tab and shows a focus ring", async ({ page }) => {
  await openDashboard(page);
  const seen = new Set<string>();
  const withoutRing: string[] = [];
  for (let step = 0; step < 120; step++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      el.dataset.tabSeen ??= String(performance.now()) + Math.random();
      const style = getComputedStyle(el);
      const ring =
        (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0) ||
        (style.boxShadow !== "none" && style.boxShadow !== "");
      const name = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || el.tagName;
      return { id: el.dataset.tabSeen, ring, name: `${el.tagName.toLowerCase()} "${name}"` };
    });
    if (!info) continue;
    if (seen.has(info.id)) break;
    seen.add(info.id);
    if (!info.ring) withoutRing.push(info.name);
  }
  expect(withoutRing).toEqual([]);
  expect(seen.size).toBeGreaterThan(20);
});

test("5B: the Health tab shows the computed score and each axis (fixtures.md Health)", async ({ page }) => {
  await openDashboard(page);
  await page.getByRole("tab", { name: "Health" }).click();
  const card = page.getByRole("region", { name: "Scores" });
  await expect(card.getByText("Placeholder shape, not computed")).toHaveCount(0);
  await expect(card.getByRole("tabpanel", { name: "Health" }).locator("p.type-kpi")).toHaveText("93");
  await expect(card).toContainText("12 trades with R");
  await expect(card).toContainText("3.54");
  await expect(card).toContainText("−1.14%");
  await expect(card).toContainText("8.92");
  await page.getByRole("tab", { name: "Discipline" }).click();
  await expect(card.getByRole("tabpanel", { name: "Discipline" }).locator("p.type-kpi")).toHaveText("91");
});

test("PR 4: the live twin draws its eight cards, Expectancy KPI, Net R secondary readout, Recent trades Grade column, Calendar day win %, and TodayBanner signals", async ({ page }) => {
  await openDashboard(page, "midnight", "/lab/app-shell/with-trades?side=long");
  for (const name of ["Cumulative net R", "Scores", "Daily net R", "Recent trades", "Account balance", "Calendar", "Drawdown, realised", "Progress tracker"])
    await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  // The scatter plots are in Reports → Day & time; the slim Progress card stays (Ikram, 10 and 11 Dec 2026).
  for (const name of ["Trade time performance", "Trade duration performance"])
    await expect(page.getByRole("region", { name, exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^13 days discipline streak/ })).toHaveAttribute("href", "/lab/progress");
  // P1-3: Recent trades drops the dead 1-tab underline and adds a compact Grade column.
  await expect(page.getByRole("tab", { name: "Open positions" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Recent trades" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Recent trades", exact: true }).getByRole("columnheader", { name: "Grade" })).toBeVisible();
  // P1-5 / D2: Expectancy replaces Day win % in Row 1; Day win % sits in Calendar header; Net R shows $ / % secondary readout.
  await expect(page.getByRole("heading", { level: 3, name: "Expectancy" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Day win %" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Calendar" })).toContainText(/day win/);
  // P1-2: TodayBanner surfaces Rule to watch and Next news event.
  const today = page.getByRole("region", { name: "Today", exact: true });
  await expect(today).toContainText("Rule to watch:");
  await expect(today).toContainText("Core PCE");
  await page.getByRole("link", { name: "Previous month" }).click();
  await expect(page).toHaveURL(/side=long&month=2026-10/);
  await expect(page.getByRole("region", { name: "Calendar" })).toContainText("October 2026");
  await page.getByRole("link", { name: "This month" }).click();
  await expect(page).toHaveURL(/with-trades\?side=long$/);
  // On the current month "This month" is marked current, not a link.
  await expect(page.getByRole("link", { name: "This month" })).toHaveCount(0);
});

for (const theme of THEMES) {
  test(`axe: the live twin's full grid in ${theme}`, async ({ page }) => {
    await openDashboard(page, theme, "/lab/app-shell/with-trades");
    const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
  });
}

test("5B-ii: four columns from 2200px (3xl), three at 1440; Recent trades shows 6 rows", async ({ page }) => {
  const tracks = () => page.getByTestId("dashboard-grid").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  const recentRows = () => page.getByRole("region", { name: "Trades", exact: true }).locator("tbody tr:visible").count();
  await page.setViewportSize({ width: 2560, height: 1440 });
  await openDashboard(page);
  expect(await tracks()).toBe(4);
  expect(await recentRows()).toBe(6);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(tracks).toBe(3);
  await expect.poll(recentRows).toBe(6);
});

test("V1.2 P2-a: trades in pips and points turn the pips view off and read in R; one step names it", async ({ page }) => {
  await openDashboard(page, "midnight", "/lab/app-shell/with-trades?steps=mixed");
  const group = page.getByRole("radiogroup", { name: "View mode" });
  const pips = group.getByRole("radio", { name: /Gross pips, ticks or points \(off: your trades use pips and points/ });
  await expect(pips).toBeDisabled();
  // The reason is on the page too, not only on hover.
  await expect(page.getByRole("note")).toContainText("Pips view is off: your trades use pips and points");
  await expect(page.getByRole("heading", { level: 3, name: "Net R" })).toBeVisible();

  await page.goto("/lab/app-shell/with-trades?steps=tick");
  await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
  await group.getByRole("radio", { name: "Gross ticks" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Gross ticks" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cumulative gross ticks" })).toBeVisible();
});

test("Rules vs results: the Scores card tab shows % within the rules and a 2×2 with net R, and the filter narrows it", async ({ page }) => {
  await page.goto("/lab/app-shell/with-trades");
  const scores = page.getByRole("region", { name: "Scores" });
  await scores.getByRole("tab", { name: "Rules vs results" }).click();
  // The fixture month: 9 of 11 graded kept their rules = 82%; 4 kept/won, 2 kept/lost, 0 broke/won, 2 broke/lost, 3 breakevens.
  const mix = scores.locator("[data-process-mix]");
  await expect(mix.locator("[data-within]")).toHaveText("82%");
  await expect(mix).toHaveAttribute(
    "aria-label",
    "Rules vs results: 82% within the rules, of 11; Kept rules · won 4, +13.00R; Kept rules · lost 2, −2.11R; Broke rules · won 0; Broke rules · lost 2, −2.11R; 3 breakeven",
  );
  await expect(mix.locator('[data-outcome="lucky-win"] svg')).toHaveCount(0);
  // The filter keeps only the results picked.
  await page.goto("/lab/app-shell/with-trades?outcome=earned-win");
  await scores.getByRole("tab", { name: "Rules vs results" }).click();
  await expect(mix).toHaveAttribute("aria-label", "Rules vs results: 100% within the rules, of 4; Kept rules · won 4, +13.00R; Kept rules · lost 0; Broke rules · won 0; Broke rules · lost 0");
});

test("once trades exist the Dashboard has two labelled bands (audit P2-8)", async ({ page }) => {
  await page.goto("/lab/app-shell/with-trades");
  const edge = page.getByRole("heading", { name: "Your edge" });
  const account = page.getByRole("heading", { name: "Your account today" });
  await expect(edge).toBeVisible();
  await expect(account).toBeVisible();
  // The edge band leads; today's room and limits follow it.
  const [e, a] = await Promise.all([edge.boundingBox(), account.boundingBox()]);
  expect(e!.y).toBeLessThan(a!.y);
  // Today's room sits in the Today strip at the top (UI upgrade PR 2); the account band keeps the challenge cards.
  const strip = page.getByRole("region", { name: "Today", exact: true });
  await expect(strip).toContainText("Can still lose today");
  await expect(strip.getByRole("link", { name: "All limits" })).toBeVisible();
  const s = await strip.boundingBox();
  expect(s!.y).toBeLessThan(e!.y);
});

test("before any trade neither band heading shows", async ({ page }) => {
  await page.goto("/lab/app-shell/with-account");
  await expect(page.getByRole("heading", { name: "Your edge" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your account today" })).toBeHidden();
});
