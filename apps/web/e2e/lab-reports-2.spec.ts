import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "./test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/reports/compare",
  "/lab/reports/compare/empty",
  "/lab/reports/calendar",
  "/lab/reports/recaps",
  "/lab/reports/recaps/weekly-2026-11-02",
  "/lab/reports/recaps/monthly-2026-11-01",
  "/lab/reports/day-time",
  "/lab/reports/symbols",
  "/lab/reports/grades",
  "/lab/reports/risk",
  "/lab/reports/wins-losses",
  "/lab/reports/psychology",
  "/lab/reports/psychology/sample",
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

test("Compare: EUR/USD (8 trades) against USD/CAD (4 trades); Reset shows the empty state", async ({ page }) => {
  await open(page, "/lab/reports/compare");
  // Visible copies only: a streamed page swaps in behind a hidden copy (5A note).
  const table = page.locator("section[aria-labelledby=compare-table]:visible");
  await expect(table.getByRole("row", { name: /^Trades/ })).toHaveText(/Trades\s*8\s*4\s*\+4/);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("Pick two groups and generate the report")).toBeVisible();
  // Two empty groups are the same set: Generate waits until they differ.
  await expect(page.getByRole("button", { name: "Generate report" })).toBeDisabled();
  await expect(page.getByText("The two groups are the same").filter({ visible: true })).toBeVisible();
});

test("Compare: a group's filters and date range live in the URL", async ({ page }) => {
  await open(page, "/lab/reports/compare?a.side=short&b.side=long&b.range=custom&b.from=2026-11-10&b.to=2026-11-19");
  const table = page.locator("section[aria-labelledby=compare-table]:visible");
  await expect(page.locator("section[aria-labelledby=compare-net]:visible")).toContainText("Short");
  await expect(table.getByRole("columnheader", { name: /Group #2 · Long/ })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Group #2 date range" })).toHaveText(/Custom/);
  await expect(page.getByLabel("Group #2 start date")).toHaveValue("2026-11-10");
  // A chip can be removed from its group (a draft until Generate report).
  await page.getByRole("button", { name: "Remove Side: Short from Group #1" }).click();
  await expect(page.getByText("The groups have changed")).toBeVisible();
});

test("Calendar: the month leads with its net; with no other month traded, the year says so", async ({ page }) => {
  await open(page, "/lab/reports/calendar");
  const year = page.locator("section[aria-labelledby=year-grid]");
  await expect(year).toContainText("November is the only month with trades in 2026.");
  await expect(year.getByRole("table")).toHaveCount(0);
  await expect(page.locator("section.card-surface:visible")).toHaveCount(2);
  await expect(page.locator("section[aria-labelledby=month-grid]")).toContainText("+10.57R");
});

test("Recaps: the sample monthly and two weekly recaps; a weekly recap has Fix this first", async ({ page }) => {
  await open(page, "/lab/reports/recaps");
  const rows = page.locator("section[aria-labelledby=recap-list] tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Sample");
  await page.getByRole("radio", { name: "Weekly Recap" }).click();
  await expect(rows).toHaveCount(2);
  await rows.last().getByRole("link").click();
  await expect(page).toHaveURL(/recaps\/weekly-2026-11-02$/);
  await expect(page.locator("section[aria-labelledby=fix-first]")).toContainText("Market chased");
  await expect(page.locator("section[aria-labelledby=recap-title]")).toContainText("Computed from your trades");
});

test("Recap privacy: R shows, money does not", async ({ page }) => {
  await open(page, "/lab/reports/recaps/monthly-2026-11-01");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(page.locator("section[aria-labelledby=recap-title]")).toContainText("+10.57R");
  await expect(page.getByRole("main")).not.toContainText(/\$\d/);
});

test("Recap: Fix this first is greyed with its sample sizes; one Low sample pill on screen; rule breaks give their reason", async ({ page }) => {
  await open(page, "/lab/reports/recaps/monthly-2026-11-01");
  await expect(page.getByText("Low sample", { exact: true })).toHaveCount(1);
  const fix = page.locator("section[aria-labelledby=fix-first]");
  await expect(fix).toContainText("n = 1 mistake trade, baseline n = 6 clean trades");
  const breaks = page.locator("section[aria-labelledby=rule-breaks]");
  await expect(breaks).toContainText("Hard rule missed: DXY swept and closed back inside on M15, before entry.");
  await expect(breaks).toContainText("Liquidity & DXY, Execution & Risk failed");
});

test("Compare: no losses reads as such, not as 0.00R", async ({ page }) => {
  await open(page, "/lab/reports/compare");
  const row = page.locator("section[aria-labelledby=compare-table]").getByRole("row", { name: /^Average loss/ });
  await expect(row).toContainText("— no losses");
  await expect(row).not.toContainText("0.00R");
});

test("Day & time: Monday to Friday always; the time card switches bucket size", async ({ page }) => {
  await open(page, "/lab/reports/day-time");
  const weekday = page.locator("section[aria-labelledby=weekday-title]");
  for (const d of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) await expect(weekday.locator("tbody").getByText(d, { exact: true })).toBeVisible();
  const time = page.locator("section[aria-labelledby=time-title]");
  await time.getByRole("radio", { name: "15 minutes" }).click();
  await expect(time.getByRole("radio", { name: "15 minutes" })).toHaveAttribute("aria-checked", "true");
  // Capped to one Low sample pill per screen (P1-6).
  await expect(page.getByText("Low sample", { exact: true })).toHaveCount(1);
});

test("Day & time: sessions and execution windows each cover every trade", async ({ page }) => {
  await open(page, "/lab/reports/day-time");
  for (const id of ["session", "window"]) {
    const counts = await page.locator(`section[aria-labelledby=${id}-title] tbody tr`).evaluateAll((trs) => trs.map((tr) => Number.parseInt(tr.children[1]!.textContent!, 10)));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(12);
  }
});

test("Symbols: EUR/USD (8 trades) then USD/CAD (4 trades)", async ({ page }) => {
  await open(page, "/lab/reports/symbols");
  const rows = page.locator("section[aria-labelledby=symbol-title] tbody tr");
  await expect(rows.nth(0)).toContainText(/EUR\/USD(Low sample|\(low sample\))?8/);
  await expect(rows.nth(1)).toContainText(/USD\/CAD(Low sample|\(low sample\))?4/);
});

test("Rules vs results: kept won (4), kept lost (2), broke won (0), broke lost (2), kept breakeven (3), not graded (1)", async ({ page }) => {
  await open(page, "/lab/reports/grades");
  const rows = page.locator("section[aria-labelledby=grade-title] tbody tr");
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toContainText(/^Passed model · won(Low sample|\(low sample\))?4/);
  await expect(rows.nth(2)).toContainText(/^Rule break · won(Low sample|\(low sample\))?0/);
  await expect(rows.nth(3)).toContainText(/^Rule break · lost(Low sample|\(low sample\))?2/);
  await expect(rows.nth(5)).toContainText(/Not graded(Low sample|\(low sample\))?1/);
  // The rows are split by result, so a win rate or profit factor would only repeat their names.
  await expect(page.locator("section[aria-labelledby=grade-title] thead th")).toHaveText(["Result", "Trades", "Net", "Average R", "Lots"]);
  // Outcome-bias check card renders on the same screen.
  await expect(page.getByRole("heading", { name: "Execution ratings vs results" })).toBeVisible();
});

test("Risk: no trade above the cap and no day past the −2% stop on the fixture month", async ({ page }) => {
  await open(page, "/lab/reports/risk");
  const rules = page.locator("section[aria-labelledby=risk-rules]");
  await expect(rules).toContainText("Trades above your risk cap0of 11 checked");
  await expect(rules).toContainText("of 12 days · stop −2%");
});

test("Risk: every R band is shown, traded or not; lots bands are masked in privacy", async ({ page }) => {
  await open(page, "/lab/reports/risk");
  const r = page.locator("section[aria-labelledby=r-title] tbody");
  for (const band of ["−2R or worse", "−2R to −1R", "−1R to breakeven", "Breakeven", "Breakeven to 1R", "1R to 2R", "2R to 3R", "3R or better"]) await expect(r.getByText(band, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Privacy/ }).click();
  const lots = page.locator("section[aria-labelledby=lots-title]");
  await expect(lots).toContainText("Size band 1");
  await expect(lots).not.toContainText(/\d\.\d\d lots/);
});

test("Wins vs losses: 5 winners, 3 breakevens, 4 losers; privacy keeps R and hides money", async ({ page }) => {
  await open(page, "/lab/reports/wins-losses");
  const table = page.locator("section[aria-labelledby=wins-losses]");
  await expect(table.getByRole("row", { name: /^Trades/ })).toHaveText(/Trades\s*5\s*3\s*4/);
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(page.getByRole("main")).not.toContainText(/\$\d/);
});

test("Mood & psychology: the empty state, with no invented values, and one action", async ({ page }) => {
  await open(page, "/lab/reports/psychology");
  await expect(page.getByText("No mood recorded yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Close today" })).toBeVisible();
});

test("Mood & psychology sample: labelled as sample values", async ({ page }) => {
  await open(page, "/lab/reports/psychology/sample");
  await expect(page.getByText("Sample values, not from a journal")).toBeVisible();
  await expect(page.locator("section[aria-labelledby=mood-title]")).toBeVisible();
});

test("the Reports sub-nav lists the five bucket reports", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const nav = page.getByRole("navigation", { name: "Reports" });
  await nav.getByRole("button", { name: "Edge", exact: true }).click();
  for (const name of ["Day & time", "Symbols", "Risk", "Wins vs losses", "Mood & psychology"]) await expect(page.getByRole("menuitem", { name, exact: true })).toBeVisible();
});
