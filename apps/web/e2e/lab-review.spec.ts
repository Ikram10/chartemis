import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "./test";

const THEMES = ["midnight", "marble"] as const;
const VIEWPORTS = [
  { label: "1440px", width: 1440, height: 900, mobile: false },
  { label: "375px", width: 375, height: 812, mobile: true },
] as const;

const AXE_ROUTES = [
  "/lab/review",
  "/lab/review/2026-11-09/new",
  "/lab/review/2026-11-02",
  "/lab/review/2026-10-26",
  "/lab/review/sample-full",
  "/lab/review/sample-incomplete",
] as const;

const MATRIX_AXE_ROUTES = ["/lab/review", "/lab/review/sample-full", "/lab/review/sample-incomplete"] as const;

async function open(
  page: Page,
  path: string,
  theme: (typeof THEMES)[number] = "midnight",
  viewport: { width: number; height: number } = { width: 1440, height: 900 },
) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES) {
  for (const path of AXE_ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme} at 1440px`, async ({ page }) => {
      await open(page, path, theme, { width: 1440, height: 900 });
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
  for (const path of MATRIX_AXE_ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme} at 375px`, async ({ page }) => {
      await open(page, path, theme, { width: 375, height: 812 });
      // Scope 375px axe to main so pre-existing TopBar StreakIndicator ("13d" vs "13 days" label-content-name-mismatch) does not mask review defects.
      const results = await new AxeBuilder({ page: await settled(page) })
        .include("main")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
}

for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    test(`matrix (${theme} · ${vp.label}): sample-full spotlight links, privacy redaction, multi-miss LastWatch, W1/W4/W5, and a11y controls`, async ({ page }) => {
      await open(page, "/lab/review/sample-full", theme, vp);

      // Zero horizontal overflow in every theme × viewport combination.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // DayStrip layout: 5-row vertical list at 375px (W4 A), 5-column row at 1440px.
      const dayItems = page.getByRole("list", { name: "Monday to Friday" }).getByRole("listitem");
      await expect(dayItems).toHaveCount(5);
      const dayBoxes = await Promise.all([0, 1, 2, 3, 4].map((i) => dayItems.nth(i).boundingBox()));
      if (vp.mobile) {
        for (let i = 1; i < dayBoxes.length; i++) {
          expect(Math.abs(dayBoxes[i]!.x - dayBoxes[0]!.x)).toBeLessThan(2);
          expect(dayBoxes[i]!.y).toBeGreaterThan(dayBoxes[i - 1]!.y);
        }
        // Net hero aligns left with "The week" heading on mobile (F4).
        const weekHeadingBox = await page.getByRole("heading", { name: "The week" }).boundingBox();
        const netLabelBox = await page.getByText("Net", { exact: true }).boundingBox();
        expect(Math.abs(netLabelBox!.x - weekHeadingBox!.x)).toBeLessThan(2);
        // Unsaved week shows "Write your review" jump link on mobile (F7).
        await expect(page.getByRole("link", { name: "Write your review" })).toBeVisible();
      } else {
        for (let i = 1; i < dayBoxes.length; i++) {
          expect(Math.abs(dayBoxes[i]!.y - dayBoxes[0]!.y)).toBeLessThan(2);
          expect(dayBoxes[i]!.x).toBeGreaterThan(dayBoxes[i - 1]!.x);
        }
        await expect(page.getByRole("link", { name: "Write your review" })).toBeHidden();
      }

      // LastWatch exposes distinct links for every missed trade (no single-target "Inspect 2 misses").
      const last = page.getByRole("region", { name: "Last week's rule to watch" });
      await expect(last).toContainText("kept 1 of 3 · 2 missed");
      const missedList = last.getByRole("list", { name: "Missed trades for watched rule" });
      await expect(missedList.getByRole("link")).toHaveCount(2);
      await expect(missedList.getByRole("link", { name: "16 Nov (EUR/USD long)" })).toHaveAttribute("href", "/lab/trade/16-nov?tab=strategy");
      await expect(missedList.getByRole("link", { name: "19 Nov (EUR/USD short)" })).toHaveAttribute("href", "/lab/trade/19-nov?tab=strategy");

      // Spotlight slots: exact matching trade hrefs and W3 A evidence links.
      const spotlight = page.getByRole("region", { name: "Trades to look at" });
      const slots = spotlight.getByRole("listitem");
      await expect(slots).toHaveCount(3);

      const slot1 = slots.nth(0);
      await expect(slot1).toContainText("Profitable rule break");
      await expect(slot1.getByRole("link", { name: "16 Nov · EUR/USD long · SLQ" })).toHaveAttribute("href", "/lab/trade/16-nov");
      await expect(slot1.getByRole("link", { name: "Open trade" })).toHaveAttribute("href", "/lab/trade/16-nov?tab=strategy");
      await expect(slot1.getByRole("link", { name: "Note" })).toHaveAttribute("href", "/lab/trade/16-nov?pane=notes");
      await expect(slot1.getByRole("link", { name: "Screenshots (2)" })).toHaveAttribute("href", "/lab/trade/16-nov?tab=attachments");

      const slot2 = slots.nth(1);
      await expect(slot2).toContainText("Disciplined loss");
      await expect(slot2).toContainText("All rules kept");
      await expect(slot2.getByRole("link", { name: "17 Nov · USD/CAD long · Traditional SMC" })).toHaveAttribute("href", "/lab/trade/17-nov");
      await expect(slot2.getByRole("link", { name: "Open trade" })).toHaveAttribute("href", "/lab/trade/17-nov?tab=strategy");
      await expect(slot2.getByRole("link", { name: "Note" })).toHaveAttribute("href", "/lab/trade/17-nov?pane=notes");
      await expect(slot2.getByRole("link", { name: "Screenshots (1)" })).toHaveAttribute("href", "/lab/trade/17-nov?tab=attachments");

      const slot3 = slots.nth(2);
      await expect(slot3).toContainText("Recurring mistake");
      await expect(slot3).toContainText("Market chased");
      await expect(slot3).toContainText("× 2 this week");
      await expect(slot3.getByRole("link", { name: "18 Nov · EUR/USD long · SMC 2.0" })).toHaveAttribute("href", "/lab/trade/18-nov");
      await expect(slot3.getByRole("link", { name: "Open trade" })).toHaveAttribute("href", "/lab/trade/18-nov?tab=strategy");
      await expect(slot3.getByRole("link", { name: "Note" })).toHaveAttribute("href", "/lab/trade/18-nov?pane=notes");
      await expect(slot3.getByRole("link", { name: "Screenshots (1)" })).toHaveAttribute("href", "/lab/trade/18-nov?tab=attachments");
      await expect(slot3.getByRole("link", { name: "View all 2 trades with market chased" })).toHaveAttribute("href", "/lab/trades/table");

      // Privacy toggle redacts note excerpts while keeping R values and Note links.
      await expect(spotlight).toContainText("entered NY sweep before DXY confirmed");
      await page.getByRole("button", { name: /Privacy/ }).click();
      await expect(spotlight).not.toContainText("entered NY sweep before DXY confirmed");
      await expect(spotlight).toContainText("Note excerpt hidden in privacy mode.");
      await expect(spotlight).toContainText("+1.95R");
      await expect(slot1.getByRole("link", { name: "Note" })).toBeVisible();
      await page.getByRole("button", { name: /Privacy/ }).click();
      await expect(spotlight).toContainText("entered NY sweep before DXY confirmed");

      // W1 A deduplication: 16 Nov (Slot 1) and 18 Nov (Slot 3) omitted from lower card; 19 Nov remains.
      const other = page.getByRole("region", { name: "Other rule breaks and mistakes" });
      await expect(other).toContainText("19 Nov · EUR/USD short · SLQ");
      await expect(other).not.toContainText("16 Nov · EUR/USD long · SLQ");
      await expect(other).not.toContainText("18 Nov · EUR/USD long · SMC 2.0");

      // W5 A rule filter inside WatchPicker (> 12 rules).
      const watch = page.getByRole("group", { name: "One rule to watch next week" });
      await watch.getByRole("button", { name: "Choose another" }).click();
      const filter = watch.getByRole("searchbox", { name: "Filter rules" });
      await filter.fill("DXY");
      const radios = watch.getByRole("radiogroup", { name: "Rule to watch" }).getByRole("radio");
      expect(await radios.count()).toBeGreaterThan(0);
      expect(await radios.count()).toBeLessThan(10);
      await watch.getByRole("button", { name: "Done choosing" }).click();

      // Mobile tooltip collision (F5) and tap-to-pin LowSamplePill (F6).
      if (vp.mobile) {
        const tipBtn = page.getByRole("button", { name: "How rule cost is worked out" });
        await tipBtn.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          window.scrollBy(0, rect.top - 72);
        });
        await tipBtn.click();
        const headerBox = await page.locator("header").first().boundingBox();
        const tooltip = page.getByRole("tooltip").filter({ visible: true }).first();
        await expect(tooltip).toBeVisible();
        const tipBox = await tooltip.boundingBox();
        expect(tipBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
        await tipBtn.click();

        const lowPill = page.getByRole("button", { name: /Low sample/ }).first();
        await lowPill.click();
        await expect(page.getByRole("tooltip").filter({ visible: true }).first()).toBeVisible();
      }
    });

    test(`matrix (${theme} · ${vp.label}): sample-incomplete prompt, exact links, 4-week fallback, and non-blocking save`, async ({ page }) => {
      await open(page, "/lab/review/sample-incomplete", theme, vp);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      const week = page.getByRole("region", { name: "The week" });
      await expect(week).toContainText("2 of 4 trades not graded yet");
      await expect(week.getByRole("link", { name: "Grade remaining" })).toHaveAttribute("href", "/lab/grade/19-nov");

      const spotlight = page.getByRole("region", { name: "Trades to look at" });
      await expect(spotlight).toContainText("From 2 of 4 graded trades");
      await expect(spotlight).toContainText("Passed model · 4/5");
      await expect(spotlight).toContainText("× 1 this week · 3rd time in 4 weeks");
      await expect(spotlight.getByRole("link", { name: "16 Nov · EUR/USD long · SLQ" })).toHaveAttribute("href", "/lab/trade/16-nov");
      await expect(spotlight.getByRole("link", { name: "Note" })).toHaveAttribute("href", "/lab/trade/16-nov?pane=notes");
      await expect(spotlight.getByRole("link", { name: "Screenshots (2)" })).toHaveAttribute("href", "/lab/trade/16-nov?tab=attachments");
      await expect(spotlight.getByRole("link", { name: "17 Nov · USD/CAD long · Traditional SMC" })).toHaveAttribute("href", "/lab/trade/17-nov");
      await expect(spotlight.getByRole("link", { name: "Screenshots (1)" })).toHaveAttribute("href", "/lab/trade/17-nov?tab=attachments");

      // Incomplete grades never block writing or saving the review.
      const mine = page.locator("section[aria-labelledby=review-yours-title]");
      await mine.getByRole("textbox", { name: /^Keep/ }).fill("Wait for limit fills");
      await mine.getByRole("button", { name: "Save review" }).click();
      await expect(mine.getByRole("status")).toHaveText("Review saved.");
      if (vp.mobile) {
        await expect(page.getByRole("link", { name: "View your review" })).toBeVisible();
      }
    });
  }
}

test("evidence navigation: Screenshots (N) links open populated lab Attachments previews matching N", async ({ page }) => {
  await open(page, "/lab/review/sample-full", "midnight", { width: 1440, height: 900 });
  const slots = page.getByRole("region", { name: "Trades to look at" }).getByRole("listitem");

  // Slot 1: 16 Nov -> 2 screenshots
  await slots.nth(0).getByRole("link", { name: "Screenshots (2)" }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/16-nov\?tab=attachments$/);
  const attach16 = page.locator("section[aria-labelledby=trade-attachments]").filter({ visible: true });
  await expect(attach16).toContainText("2 screenshots");
  const list16 = attach16.getByRole("list", { name: "Trade screenshots" });
  await expect(list16.getByRole("img")).toHaveCount(2);
  await expect(list16).toContainText("16 Nov, M15");
  await expect(list16).toContainText("16 Nov, M1 entry");

  // Slot 2: 17 Nov -> 1 screenshot
  await open(page, "/lab/review/sample-full", "marble", { width: 1440, height: 900 });
  await page.getByRole("region", { name: "Trades to look at" }).getByRole("listitem").nth(1).getByRole("link", { name: "Screenshots (1)" }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/17-nov\?tab=attachments$/);
  const attach17 = page.locator("section[aria-labelledby=trade-attachments]").filter({ visible: true });
  await expect(attach17).toContainText("1 screenshot");
  await expect(attach17.getByRole("list", { name: "Trade screenshots" }).getByRole("img")).toHaveCount(1);
  await expect(attach17).toContainText("17 Nov, M15 setup");

  // Slot 3: 18 Nov -> 1 screenshot
  await open(page, "/lab/review/sample-full", "midnight", { width: 375, height: 812 });
  await page.getByRole("region", { name: "Trades to look at" }).getByRole("listitem").nth(2).getByRole("link", { name: "Screenshots (1)" }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/18-nov\?tab=attachments$/);
  const attach18 = page.locator("section[aria-labelledby=trade-attachments]").filter({ visible: true });
  await expect(attach18).toContainText("1 screenshot");
  await expect(attach18.getByRole("list", { name: "Trade screenshots" }).getByRole("img")).toHaveCount(1);
  await expect(attach18).toContainText("18 Nov, M5 entry");
});

test("spotlight trade navigation: clicking each spotlight trade on sample-full and sample-incomplete matches date, pair, direction, model, and screenshots 1:1", async ({ page }) => {
  const routes = [
    {
      path: "/lab/review/sample-full",
      cases: [
        { link: "16 Nov · EUR/USD long · SLQ", url: /\/lab\/trade\/16-nov$/, day: "16 Nov", pair: "EURUSD", direction: "Long", model: "SLQ", screenshots: 2 },
        { link: "17 Nov · USD/CAD long · Traditional SMC", url: /\/lab\/trade\/17-nov$/, day: "17 Nov", pair: "USDCAD", direction: "Long", model: "Traditional SMC", screenshots: 1 },
        { link: "18 Nov · EUR/USD long · SMC 2.0", url: /\/lab\/trade\/18-nov$/, day: "18 Nov", pair: "EURUSD", direction: "Long", model: "SMC 2.0", screenshots: 1 },
      ],
    },
    {
      path: "/lab/review/sample-incomplete",
      cases: [
        { link: "16 Nov · EUR/USD long · SLQ", url: /\/lab\/trade\/16-nov$/, day: "16 Nov", pair: "EURUSD", direction: "Long", model: "SLQ", screenshots: 2 },
        { link: "17 Nov · USD/CAD long · Traditional SMC", url: /\/lab\/trade\/17-nov$/, day: "17 Nov", pair: "USDCAD", direction: "Long", model: "Traditional SMC", screenshots: 1 },
      ],
    },
  ] as const;

  for (const r of routes) {
    for (const c of r.cases) {
      await open(page, r.path, "midnight", { width: 1440, height: 900 });
      await page.getByRole("region", { name: "Trades to look at" }).getByRole("link", { name: c.link }).click();
      await expect(page).toHaveURL(c.url);
      await expect(page.locator("h1").filter({ visible: true })).toHaveText(c.pair);
      const main = page.getByRole("main");
      await expect(main).toContainText(c.day);
      await expect(main).toContainText(c.direction);
      await expect(main).toContainText(c.model);
      await page.getByRole("tab", { name: "Attachments" }).click();
      const attach = page.locator("section[aria-labelledby=trade-attachments]").filter({ visible: true });
      await expect(attach.getByRole("list", { name: "Trade screenshots" }).getByRole("img")).toHaveCount(c.screenshots);
    }
  }
});

test("LastWatch multi-miss navigation: clicking each missed trade link opens its own Strategy tab", async ({ page }) => {
  await open(page, "/lab/review/sample-full", "midnight", { width: 1440, height: 900 });
  const missedList = page.getByRole("region", { name: "Last week's rule to watch" }).getByRole("list", { name: "Missed trades for watched rule" });

  await missedList.getByRole("link", { name: "16 Nov (EUR/USD long)" }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/16-nov\?tab=strategy$/);
  await expect(page.getByRole("main")).toContainText("16 Nov");
  await expect(page.locator("section[aria-labelledby=trade-rubric]").filter({ visible: true })).toBeVisible();

  await open(page, "/lab/review/sample-full", "marble", { width: 375, height: 812 });
  const missedListMobile = page.getByRole("region", { name: "Last week's rule to watch" }).getByRole("list", { name: "Missed trades for watched rule" });
  await missedListMobile.getByRole("link", { name: "19 Nov (EUR/USD short)" }).click();
  await expect(page).toHaveURL(/\/lab\/trade\/19-nov\?tab=strategy$/);
  await expect(page.getByRole("main")).toContainText("19 Nov");
  await expect(page.locator("section[aria-labelledby=trade-rubric]").filter({ visible: true })).toBeVisible();
});

test("the week's mistake shows actual net alongside its difference from this week's clean trades", async ({ page }) => {
  await open(page, "/lab/review/2026-11-02");
  const mistakes = page.getByRole("region", { name: "Rule breaks and mistakes" });
  await expect(mistakes).toContainText("Market chased");
  await expect(mistakes).toContainText("1 trade with R");
  await expect(mistakes).toContainText("Actual net −1.06R");
  await expect(mistakes).toContainText("Difference vs clean −3.01R");
  await expect(mistakes).toContainText("Clean baseline · +1.95R per trade · 2 trades");
});

test("a week not reviewed yet: C01 counts, WatchPicker rule filter (W5 A), and Save reads as a note", async ({ page }) => {
  await open(page, "/lab/review/2026-11-02/new");
  const mine = page.locator("section[aria-labelledby=review-yours-title]");
  const watch = mine.getByRole("group", { name: "One rule to watch next week" });
  await expect(watch).toContainText("Limit order");
  await expect(watch).toContainText("Cost you −1.99R this week (missed 1, kept 1).");
  await expect(watch.getByRole("img", { name: "Kept 1 of 2" })).toBeVisible();

  // Choose another: radio list with W5 A client-side filter (> 12 rules).
  await watch.getByRole("button", { name: "Choose another" }).click();
  const filter = watch.getByRole("searchbox", { name: "Filter rules" });
  await expect(filter).toBeVisible();
  await filter.fill("DXY");
  const list = watch.getByRole("radiogroup", { name: "Rule to watch" });
  const filteredRadios = list.getByRole("radio");
  expect(await filteredRadios.count()).toBeGreaterThan(0);
  expect(await filteredRadios.count()).toBeLessThan(10);
  await filter.fill("");

  await expect(list.getByRole("radio", { checked: true })).toHaveCount(1);
  await list.getByRole("radio", { name: "No rule" }).check();
  await expect(watch).toContainText("No rule picked.");
  await watch.getByRole("button", { name: "Use the suggestion" }).click();
  await expect(watch).toContainText("Cost you −1.99R");
  await watch.getByRole("button", { name: "Done choosing" }).click();

  const keep = mine.getByRole("textbox", { name: /^Keep/ });
  await keep.fill("Closing every day in the journal");
  // Enter moves to the next line; leaving with an unsaved review asks first.
  await keep.press("Enter");
  await expect(mine.getByRole("textbox", { name: /^Stop/ })).toBeFocused();
  page.once("dialog", (d) => void d.dismiss());
  await page.getByRole("navigation", { name: "Weeks" }).getByRole("link", { name: /^Week of 26 Oct/ }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02\/new$/);
  await mine.getByRole("button", { name: "Save review" }).click();
  await expect(mine.getByRole("status")).toHaveText("Review saved.");
  await expect(mine).toContainText("Week reviewed");
  await expect(mine).toContainText("Closing every day in the journal");
  await expect(mine.getByRole("button", { name: "Edit" })).toBeFocused();
  await mine.getByRole("button", { name: "Edit" }).click();
  await expect(mine.getByRole("textbox", { name: /^Keep/ })).toBeFocused();
});

test("a saved week: chips, last week's rule closed, 1-slot spotlight skips absent categories, cost bars with kept/missed counts", async ({ page }) => {
  await open(page, "/lab/review");
  const mine = page.locator("section[aria-labelledby=review-yours-title]");
  await expect(mine).toContainText("Week reviewed · Sat 14 Nov, 10:20");
  await expect(mine).toContainText("No breakeven before target.");
  const weeks = page.getByRole("navigation", { name: "Weeks" });
  await expect(weeks.getByRole("link")).toHaveCount(3);
  await expect(weeks.getByRole("link", { name: "Week of 9 Nov, reviewed" })).toHaveAttribute("aria-current", "page");
  await expect(weeks.getByRole("link", { name: "Week of 26 Oct, not reviewed" })).toBeVisible();
  const week = page.getByRole("region", { name: "The week" });
  await expect(week.locator("dl")).toContainText("Daily checks met5 of 5");
  await expect(week.locator("dl")).toContainText("Journaled days5 of 5");
  await expect(week.locator("dl")).toContainText("Discipline score95");
  const last = page.getByRole("region", { name: "Last week's rule to watch" });
  await expect(last).toContainText("Limit order");
  await expect(last).toContainText("kept 2 of 2");
  await expect(last.getByRole("link", { name: "Last week" })).toHaveAttribute("href", "/lab/review/2026-11-02");

  // Spotlight on 9 Nov: only Disciplined loss renders (absent categories omitted).
  const spotlight = page.getByRole("region", { name: "Trades to look at" });
  await expect(spotlight).toContainText("Disciplined loss");
  await expect(spotlight).toContainText("All rules kept");
  await expect(spotlight).toContainText("9 Nov · EUR/USD short · SLQ");
  await expect(spotlight).not.toContainText("Profitable rule break");
  await expect(spotlight).not.toContainText("Recurring mistake");

  await expect(page.getByRole("list", { name: "Monday to Friday" }).getByRole("listitem")).toHaveCount(5);
  await weeks.getByRole("link", { name: /^Week of 2 Nov/ }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02$/);
  const missed = page.locator("section[aria-labelledby=review-missed]").filter({ visible: true });
  await expect(missed).toContainText("−1.99R");
  await expect(missed).toContainText("1 kept · 1 missed");

  // The recap's results sit here now, with what changed since the week before (design plan step 6).
  await open(page, "/lab/review/2026-11-09");
  await expect(page.getByRole("main")).toContainText("Since the week before (4 trades)");
  await expect(page.getByRole("main")).toContainText("Net down 0.73R, was +3.76R");
  await expect(page.getByRole("main")).toContainText("Discipline score up 10, was 85");
  await expect(page.getByRole("main")).toContainText("Rule you watched kept 2 of 2, was 1 of 2");
  const results = page.locator("section[aria-labelledby=review-results]").filter({ visible: true });
  await expect(results.getByRole("region", { name: "By model" }).getByRole("row", { name: /SLQ/ })).toBeVisible();
  await expect(results.getByRole("region", { name: "By setup" })).toBeVisible();

  await open(page, "/lab/app-shell/day");
  const card = page.locator("section[aria-labelledby=today]");
  await expect(card).toContainText("Rule to watch");
  await expect(card).toContainText("SLQ · Kept 1 of 1 this week");
  await expect(card.getByRole("img", { name: "Kept 1 of 1" })).toBeVisible();

  // Saved week uses "View your review" jump link on mobile (F7).
  await open(page, "/lab/review", "midnight", { width: 375, height: 812 });
  await expect(page.getByRole("link", { name: "View your review" })).toBeVisible();
});

test("a quiet week has no suggestion, shows zero-trade LastWatch, and offers 1-click carry-over", async ({ page }) => {
  await open(page, "/lab/review/2026-10-26");
  const week = page.getByRole("region", { name: "The week" });
  await expect(week).toContainText("No trades this week.");
  await expect(week.locator("dl")).toContainText("Daily checks met3 of 5");
  await expect(week.locator("dl")).toContainText("Journaled days3 of 5");
  await expect(week).not.toContainText("Discipline score");
  const last = page.getByRole("region", { name: "Last week's rule to watch" });
  await expect(last).toContainText("No trades this week");
  const watch = page.getByRole("group", { name: "One rule to watch next week" });
  await expect(watch).toContainText("No graded trades this week, so nothing is suggested.");
  await watch.getByRole("button", { name: "Keep watching last week's rule" }).click();
  await expect(watch).toContainText("Limit order.");
});
