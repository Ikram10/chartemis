import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

async function openTable(
  page: Page,
  url: string,
  theme: "midnight" | "marble" = "midnight",
  viewport?: { width: number; height: number },
) {
  if (viewport) await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Trades" })).toBeVisible();
  if (url.includes("design=premium") && url.includes("/trades/table")) {
    await expect(page.locator('[data-trades-table-shell="s2c"]')).toBeVisible();
  }
  await settled(page);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${label}: page horizontal overflow (${scrollWidth} > ${clientWidth})`).toBeLessThanOrEqual(clientWidth);

  const grid = page.locator('[data-trades-table-grid="s2c"]');
  if (await grid.isVisible()) {
    const outerOverflow = await grid.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(
      outerOverflow.scrollWidth,
      `${label}: outer table grid overflow (${outerOverflow.scrollWidth} > ${outerOverflow.clientWidth})`,
    ).toBeLessThanOrEqual(outerOverflow.clientWidth);

    const innerContainer = grid.locator('[data-slot="table-container"]');
    await expect(innerContainer).toBeVisible();
    const innerOverflow = await innerContainer.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(
      innerOverflow.scrollWidth,
      `${label}: nested [data-slot="table-container"] overflow (${innerOverflow.scrollWidth} > ${innerOverflow.clientWidth})`,
    ).toBeLessThanOrEqual(innerOverflow.clientWidth);
  }
}

async function assertNoOverlappingBoxes(locator: Locator, label: string, minSize = 0) {
  const count = await locator.count();
  const boxes: { x: number; y: number; width: number; height: number; text: string }[] = [];
  for (let i = 0; i < count; i++) {
    const el = locator.nth(i);
    if (!(await el.isVisible())) continue;
    const box = await el.boundingBox();
    if (!box) continue;
    const text = ((await el.textContent()) ?? (await el.getAttribute("aria-label")) ?? "").trim().slice(0, 28);
    if (minSize > 0) {
      expect(box.width, `${label} [${text}] width`).toBeGreaterThanOrEqual(minSize - 0.5);
      expect(box.height, `${label} [${text}] height`).toBeGreaterThanOrEqual(minSize - 0.5);
    }
    boxes.push({ ...box, text });
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(
        overlapX > 0.5 && overlapY > 0.5,
        `${label}: "${a.text}" overlaps "${b.text}" (${overlapX.toFixed(1)}×${overlapY.toFixed(1)}px)`,
      ).toBe(false);
    }
  }
}

async function downloadCsvText(page: Page): Promise<string> {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /^Export CSV/ }).click(),
  ]);
  const stream = await download.createReadStream();
  if (!stream) throw new Error("Expected CSV download stream");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/, "");
}

/* ---------------------------------- Accessibility (axe) ---------------------------------- */

for (const theme of THEMES) {
  test(`axe: zero violations on S2C Trades Table at 1440px (${theme})`, async ({ page }) => {
    await openTable(page, "/lab/app-shell/trades/table?design=premium", theme, { width: 1440, height: 900 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });

  test(`axe: zero violations on S2C Trades Table at 375px (${theme})`, async ({ page }) => {
    await openTable(page, "/lab/app-shell/trades/table?design=premium", theme, { width: 375, height: 812 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });

  test(`axe: zero violations on S2C table-states fixture (${theme})`, async ({ page }) => {
    await openTable(page, "/lab/app-shell/trades/table-states?design=premium", theme, { width: 1440, height: 900 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });

  test(`axe: zero violations on S2C table-mixed-currencies fixture (${theme})`, async ({ page }) => {
    await openTable(page, "/lab/app-shell/trades/table-mixed-currencies?design=premium", theme, { width: 1440, height: 900 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });
}

/* -------------------------- Standard fixture parity & 7 sorts -------------------------- */

test("standard fixture parity: exact totals, timestamps, CSV, 9 columns, 7 sorts & desktop geometry", async ({ page }) => {
  // Capture unstyled baseline first
  await openTable(page, "/lab/app-shell/trades/table", "midnight", { width: 1440, height: 900 });
  const baseSummary = (await page.locator("[data-trades-bar] dl").innerText()).replace(/\s+/g, " ").trim();
  const baseTimestamps = await page.locator("tbody tr td:first-child").allInnerTexts();
  const baseCsv = await downloadCsvText(page);

  // Now open S2C premium Table
  await openTable(page, "/lab/app-shell/trades/table?design=premium", "midnight", { width: 1440, height: 900 });
  const premSummary = (await page.locator('[data-trades-table-summary="s2c"] dl').innerText()).replace(/\s+/g, " ").trim();
  expect(premSummary).toBe(baseSummary);
  expect(premSummary).toContain("+10.57R");
  expect(premSummary).toContain("5 W · 3 BE · 4 L");
  expect(premSummary).toContain("11 of 12 graded");

  const grid = page.locator('[data-trades-table-grid="s2c"]');
  await expect(grid).toBeVisible();
  const premTimestamps = await grid.locator("tbody tr td:first-child").allInnerTexts();
  expect(premTimestamps).toEqual(baseTimestamps);

  const premCsv = await downloadCsvText(page);
  expect(premCsv).toBe(baseCsv);

  // Desktop targets: 36px view switch, 36px raised header, 44px+ rows, no Calendar rail
  const viewSwitch = page.locator('[data-trades-view-switch="s2c"]');
  await expect(viewSwitch.getByRole("link", { name: "Table" })).toHaveAttribute("aria-current", "page");
  expect((await viewSwitch.boundingBox())?.height).toBeCloseTo(36, 0);
  expect(await page.locator("[data-trades-calendar]").count()).toBe(0);

  const headerBox = await grid.locator("thead tr").first().boundingBox();
  expect(headerBox?.height).toBeCloseTo(36, 0);
  const rowBox = await grid.locator("tbody tr").first().boundingBox();
  expect(rowBox?.height).toBeGreaterThanOrEqual(43.5);

  // 9 columns: 7 sortable + 2 informational (Window, Execution)
  const headers = grid.locator("thead th");
  await expect(headers).toHaveCount(9);
  await expect(headers.nth(4)).toHaveText("Window");
  await expect(headers.nth(4).locator("button")).toHaveCount(0);
  await expect(headers.nth(4)).not.toHaveAttribute("aria-sort");
  await expect(headers.nth(6)).toHaveText("Execution");
  await expect(headers.nth(6).locator("button")).toHaveCount(0);
  await expect(headers.nth(6)).not.toHaveAttribute("aria-sort");

  // Default sort: Opened descending (newest first)
  await expect(headers.nth(0)).toHaveAttribute("aria-sort", "descending");

  // Separate Execution stars from Rules kept (no duplicate stars inside Rules kept cell)
  const gradedRow = grid.locator("tbody tr").nth(1); // 18 Nov
  await expect(gradedRow.locator("td").nth(5)).toContainText("5/5");
  await expect(gradedRow.locator("td").nth(5).locator('[aria-label*="execution rating"]')).toHaveCount(0);
  await expect(gradedRow.locator("td").nth(6).locator('[aria-label*="execution rating"]')).toHaveCount(1);

  // Exercise all 7 sortable headers in both directions
  const sortableCols = [
    { index: 0, name: "Opened", initialAfterClick: "ascending" },
    { index: 1, name: "Pair", initialAfterClick: "ascending" },
    { index: 2, name: "Side", initialAfterClick: "ascending" },
    { index: 3, name: "Model", initialAfterClick: "ascending" },
    { index: 5, name: "Rules kept", initialAfterClick: "descending" },
    { index: 7, name: "Net", initialAfterClick: "descending" },
    { index: 8, name: "Net R", initialAfterClick: "descending" },
  ] as const;

  for (const col of sortableCols) {
    const th = headers.nth(col.index);
    const btn = th.getByRole("button", { name: col.name, exact: true });
    await btn.click();
    await expect(th).toHaveAttribute("aria-sort", col.initialAfterClick);
    const secondDir = col.initialAfterClick === "ascending" ? "descending" : "ascending";
    await btn.click();
    await expect(th).toHaveAttribute("aria-sort", secondDir);
  }
});

/* ---------------- table-states: 101 rows, pagination, 51 matches, CSV & edge records ---------------- */

test("table-states: 101 rows, 25/50/100 pagination, 51-match search, page-2 CSV & summary population", async ({ page }) => {
  await openTable(page, "/lab/app-shell/trades/table-states?design=premium", "midnight", { width: 1440, height: 900 });
  const grid = page.locator('[data-trades-table-grid="s2c"]');
  const summary = page.locator('[data-trades-table-summary="s2c"]');

  // Default 50 per page: 1–50, 51–100, 101–101
  await expect(page.getByRole("status")).toHaveText("Showing 1–50 of 101 trades");
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await expect(grid.locator("tbody tr")).toHaveCount(50);

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("status")).toHaveText("Showing 51–100 of 101 trades");
  await expect(page.getByText("Page 2 of 3")).toBeVisible();

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("status")).toHaveText("Showing 101–101 of 101 trades");
  await expect(page.getByText("Page 3 of 3")).toBeVisible();
  await expect(grid.locator("tbody tr")).toHaveCount(1);

  // Page sizes 25 / 100 / 50 give 5 / 2 / 3 pages and return to page 1
  const sizeSelect = page.getByRole("combobox", { name: "Rows per page" });
  await sizeSelect.click();
  await page.getByRole("option", { name: "25 per page" }).click();
  await expect(page.getByText("Page 1 of 5")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Showing 1–25 of 101 trades");

  await sizeSelect.click();
  await page.getByRole("option", { name: "100 per page" }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Showing 1–100 of 101 trades");

  await sizeSelect.click();
  await page.getByRole("option", { name: "50 per page" }).click();
  await expect(page.getByText("Page 1 of 3")).toBeVisible();

  // Sort resets to page 1 and keeps missing numeric values last in both directions
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  await grid.getByRole("button", { name: "Net R", exact: true }).click();
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  // Jump to last page (page 3) -> missing-R row is at the bottom
  await page.getByRole("button", { name: "Next page" }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  const lastRowDesc = await grid.locator("tbody tr").last().innerText();
  expect(lastRowDesc).toMatch(/No stop|—/);

  // Flip Net R to ascending -> still returns to page 1, and missing-R stays last on page 3
  await grid.getByRole("button", { name: "Net R", exact: true }).click();
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  const lastRowAsc = await grid.locator("tbody tr").last().innerText();
  expect(lastRowAsc).toMatch(/No stop|—/);

  // Reset sort to Opened descending
  await grid.getByRole("button", { name: "Opened", exact: true }).click();

  // Search "london-sweep" -> 51 matches (49 live + 1 missed + 1 sample)
  const search = page.getByRole("searchbox", { name: /Search trades/ });
  await search.fill("london-sweep");
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Showing 1–50 of 51 trades");
  await expect(summary).toContainText("51 of 101 matching");
  // Summary uses all 49 live trades across both pages, excluding missed & sample (47 of 49 have R)
  await expect(summary).toContainText("of 47 with R");
  await expect(summary).toContainText("of 49 graded");

  // Visit page 2: 1 row renders, CSV contains all 51 in sorted order
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("status")).toHaveText("Showing 51–51 of 51 trades");
  await expect(grid.locator("tbody tr")).toHaveCount(1);

  const csv = await downloadCsvText(page);
  const lines = csv.trim().split(/\r?\n/);
  expect(lines).toHaveLength(52); // 1 header + 51 matching rows
  expect(csv).toContain(",Missed,");
  expect(csv).toContain(",Sample,");
});

test("edge records, destinations, row clicks, modifier clicks and inert synthetic rows", async ({ page }) => {
  await openTable(page, "/lab/app-shell/trades/table-states?design=premium", "midnight", { width: 1440, height: 900 });
  const grid = page.locator('[data-trades-table-grid="s2c"]');

  // Edge records visible on page 1
  await expect(grid).toContainText("US100.CASH");
  await expect(grid).toContainText("Institutional Liquidity Sweep Model");
  await expect(grid).toContainText("+$14,820.50");
  await expect(grid).toContainText("XAUUSD.PRO");
  await expect(grid).toContainText("−$11,240.75");
  await expect(grid).toContainText("Discretionary");
  await expect(grid).toContainText("Missed");
  await expect(grid).toContainText("Sample");
  await expect(grid).toContainText("No stop");
  await expect(grid).toContainText("Not graded");

  // Synthetic row 1 (US100.CASH) is inert: no link, no navigation on click
  const syntheticRow = grid.locator('tbody tr[data-trade-id="00000000-0000-4000-9300-000000000001"]');
  await expect(syntheticRow.locator("a")).toHaveCount(0);
  await syntheticRow.click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trades\/table-states\?design=premium/);

  // Real fixture row (19 Nov ungraded): has both trade link and Grade link
  const nov19Row = grid.locator("tbody tr").filter({ hasText: "19 Nov 2026, 08:42" });
  await expect(nov19Row.locator("a[data-row-link]")).toHaveAttribute("href", "/lab/app-shell/trade/19-nov");
  await expect(nov19Row.getByRole("link", { name: "Grade" })).toHaveAttribute("href", "/lab/grade/19-nov");

  // Modifier click on row does not trigger router.push
  await nov19Row.locator("td").nth(2).click({ modifiers: ["Control"] });
  await expect(page).toHaveURL(/\/lab\/app-shell\/trades\/table-states\?design=premium/);

  // Plain row click navigates to the trade page
  await nov19Row.locator("td").nth(2).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trade\/19-nov$/);
});

/* --------------------------- Search & Evidence intersection --------------------------- */

test("search multi-word, no-match recovery, evidence intersection & preserving design=premium", async ({ page }) => {
  await openTable(page, "/lab/app-shell/trades/table?design=premium", "midnight", { width: 1440, height: 900 });
  const search = page.getByRole("searchbox", { name: /Search trades/ });

  // Case-insensitive multi-word search (pair + direction + model)
  await search.fill("usd/cad LONG traditional");
  await expect(page.getByRole("status")).toContainText("of 2 trades");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("status")).toHaveText("Showing 1–12 of 12 trades");

  // No matches keeps summary & toolbar visible, recovers on Clear search
  await search.fill("nonexistent-symbol-xyz");
  await expect(page.locator('[data-trades-table-summary="s2c"]')).toBeVisible();
  await expect(search).toBeVisible();
  await expect(page.getByRole("button", { name: /^Export CSV/ })).toBeVisible();
  await expect(page.getByText(/No trades match/)).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).last().click();
  await expect(page.getByRole("status")).toHaveText("Showing 1–12 of 12 trades");

  // Open with Evidence + filters in premium mode
  await openTable(
    page,
    "/lab/app-shell/trades/table?design=premium&evidence=rule%3Aslq.s2.dxy-confirmed&side=long",
    "midnight",
    { width: 1440, height: 900 },
  );
  await expect(page.getByRole("main").getByText(/^Behind the figure · SLQ: /)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Showing 1–1 of 1 trade");

  // Clearing search cannot widen beyond active filters/evidence
  await search.fill("zzz");
  await page.getByRole("button", { name: "Clear search" }).last().click();
  await expect(page.getByRole("status")).toHaveText("Showing 1–1 of 1 trade");

  // Removing evidence retains side=long and design=premium
  await page.getByRole("link", { name: /^Remove behind the figure/ }).click();
  await expect(page).toHaveURL(/design=premium/);
  await expect(page).toHaveURL(/side=long/);
  await expect(page).not.toHaveURL(/evidence=/);
  await expect(page.locator('[data-trades-table-shell="s2c"]')).toBeVisible();

  // Removing filter chip retains design=premium
  await page.getByRole("button", { name: /Remove filter/ }).click();
  await expect(page).toHaveURL(/design=premium/);
  await expect(page).not.toHaveURL(/side=/);

  // Unknown evidence yields zero rows
  await openTable(page, "/lab/app-shell/trades/table?design=premium&evidence=rule%3Anope", "midnight", { width: 1440, height: 900 });
  await expect(page.getByText("No trades match the active filters.")).toBeVisible();
});

/* ------------------- Mixed currencies, mixed steps, units & privacy ------------------- */

test("table-mixed-currencies & mixed steps: fallbacks, disabled controls, unit modes, privacy sorting & CSV", async ({ page }) => {
  // 1. Single-currency standard Table: exercise all 4 display units ($ -> % -> pips -> R) + Privacy
  await openTable(page, "/lab/app-shell/trades/table?design=premium", "midnight", { width: 1440, height: 900 });
  const stdSummary = page.locator('[data-trades-table-summary="s2c"]');
  const stdGrid = page.locator('[data-trades-table-grid="s2c"]');

  await page.getByRole("radio", { name: "Account currency" }).click();
  await expect(stdSummary).toContainText("+$10,554.45");
  await expect(stdGrid.locator("thead")).toContainText("Net");

  await page.getByRole("radio", { name: /Percent/ }).click();
  await expect(stdSummary).toContainText("%");
  await expect(stdGrid.locator("thead")).toContainText("Net %");

  await page.getByRole("radio", { name: /Gross pips/ }).click();
  await expect(stdSummary).toContainText("pips");
  await expect(stdGrid.locator("thead")).toContainText("Gross pips");

  await page.getByRole("radio", { name: "R multiple" }).click();
  await expect(stdSummary).toContainText("+10.57R");

  // 2. Single-currency mixed steps (table-mixed): $ and % enabled, pips disabled so incompatible steps are never combined
  await openTable(page, "/lab/app-shell/trades/table-mixed?design=premium", "midnight", { width: 1440, height: 900 });
  await expect(page.getByRole("radio", { name: "Account currency" })).toBeEnabled();
  await expect(page.getByRole("radio", { name: /Percent/ })).toBeEnabled();
  await expect(page.getByRole("radio", { name: /Gross pips, ticks or points/ })).toBeDisabled();

  // 3. Mixed currencies + mixed steps (table-mixed-currencies): money, percent & pips disabled; R & privacy active
  await openTable(page, "/lab/app-shell/trades/table-mixed-currencies?design=premium", "midnight", { width: 1440, height: 900 });
  const summary = page.locator('[data-trades-table-summary="s2c"]');
  const grid = page.locator('[data-trades-table-grid="s2c"]');

  await expect(page.getByRole("radio", { name: /Account currency/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Percent/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Gross pips, ticks or points/ })).toBeDisabled();
  await expect(summary).toContainText("R");
  await expect(grid).toContainText("$");
  await expect(grid).toContainText("£");

  // Privacy mode: summary keeps R, Net masked, no money/size in accessible names, CSV omits money & size
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(summary).toContainText("R");
  await expect(grid).not.toContainText("$");
  await expect(grid).not.toContainText("£");

  const ariaLabels = await grid.locator("a, button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""));
  for (const label of ariaLabels) {
    expect(label).not.toMatch(/\$|£|lots|contracts/);
  }

  // In privacy mode, Net sorts by R
  await grid.getByRole("button", { name: "Net", exact: true }).click();
  const firstR = (await grid.locator("tbody tr").first().locator("td").last().innerText()).trim();
  expect(firstR).toMatch(/^\+/);

  const privacyCsv = await downloadCsvText(page);
  const headerLine = privacyCsv.split(/\r?\n/)[0]!;
  expect(headerLine).not.toContain("Currency");
  expect(headerLine).not.toContain("Size");
  expect(headerLine).not.toContain("Gross,");
  expect(headerLine).toContain("Net R");
});

/* ---------------- Responsive breakpoints, resize preservation, coarse & overflow ---------------- */

test("responsive sweep: zero overflow across 375–5120px, 2880px cap, breakpoint & resize preservation", async ({ page }) => {
  await openTable(page, "/lab/app-shell/trades/table-states?design=premium", "midnight", { width: 1440, height: 900 });

  // Apply search, sort and page 2 on desktop, then resize down to 375px and back to 1440px
  await page.getByRole("searchbox", { name: /Search trades/ }).fill("london-sweep");
  await page.locator('[data-trades-table-grid="s2c"]').getByRole("button", { name: "Pair", exact: true }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("status")).toHaveText("Showing 51–51 of 51 trades");

  // Resize below breakpoint -> narrow sort bar + cards visible, table hidden, state preserved
  await page.setViewportSize({ width: 375, height: 812 });
  await settled(page);
  await expect(page.locator('[data-trades-table-cards="s2c"]')).toBeVisible();
  await expect(page.locator('[data-trades-table-sort="s2c"]')).toBeVisible();
  await expect(page.locator('[data-trades-table-grid="s2c"]')).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Showing 51–51 of 51 trades");
  await expect(page.getByRole("searchbox", { name: /Search trades/ })).toHaveValue("london-sweep");

  // Toggle sort direction from narrow direction button -> returns to page 1 and updates shared state
  await page.locator('[data-trades-table-sort="s2c"]').getByRole("button", { name: /Sort direction/ }).click();
  await expect(page.getByRole("status")).toHaveText("Showing 1–50 of 51 trades");

  // Resize back to 1440px -> table visible, cards hidden, Pair is now descending
  await page.setViewportSize({ width: 1440, height: 900 });
  await settled(page);
  await expect(page.locator('[data-trades-table-grid="s2c"]')).toBeVisible();
  await expect(page.locator('[data-trades-table-cards="s2c"]')).toBeHidden();
  await expect(page.locator('[data-trades-table-grid="s2c"] thead th').nth(1)).toHaveAttribute("aria-sort", "descending");

  // Clear search for width sweep
  await page.getByRole("button", { name: "Clear search" }).click();

  // Exact container breakpoint probes around @[1040px] (1155/1156 with 68px rail; 1335/1336 with 248px sidebar),
  // Codex P2-1 widths (1080, 1120, 1280), 200% zoom (720px), and 2559/2560px gutter threshold
  const widths = [375, 720, 820, 1024, 1080, 1120, 1155, 1156, 1279, 1280, 1335, 1336, 1440, 1920, 2559, 2560, 3440, 3600, 5120] as const;
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 768 ? 812 : 1080 });
    await settled(page);
    await assertNoHorizontalOverflow(page, `w=${width}`);
    // Strictly one accessible representation visible at every width
    const cardsVisible = await page.locator('[data-trades-table-cards="s2c"]').isVisible();
    const gridVisible = await page.locator('[data-trades-table-grid="s2c"]').isVisible();
    expect(cardsVisible !== gridVisible, `w=${width}: exactly one representation visible`).toBe(true);

    if (width === 1155 || width === 1335) expect(cardsVisible, `w=${width}: just below 1040px container uses stacked cards`).toBe(true);
    if (width === 1156 || width === 1336) expect(gridVisible, `w=${width}: at 1040px container uses 9-column table`).toBe(true);

    if (width >= 3440) {
      const shellBox = await page.locator('[data-trades-table-shell="s2c"]').boundingBox();
      expect(shellBox?.width, `w=${width}: 2880px cap`).toBeLessThanOrEqual(2880.5);
    }
  }
});

test("coarse pointer (hasTouch): all interactive S2C controls >= 44×44px with zero overlap at phone, tablet & desktop", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  try {
    await openTable(page, "/lab/app-shell/trades/table-states?design=premium", "midnight", { width: 375, height: 812 });
    expect(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches)).toBe(true);

    // Check phone (375), tablet (820, 1024), and desktop (1440)
    const viewports = [
      { width: 375, height: 812, label: "phone-375" },
      { width: 820, height: 1080, label: "tablet-820" },
      { width: 1024, height: 1080, label: "tablet-1024" },
      { width: 1440, height: 900, label: "desktop-1440" },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await settled(page);
      await assertNoHorizontalOverflow(page, `coarse-${vp.label}`);

      // View switch links
      await assertNoOverlappingBoxes(page.locator('[data-trades-view-switch="s2c"] a'), `${vp.label} view switch`, 44);

      // Search input, Clear search button & Export CSV (Clear sits inside input's reserved right padding, never overlapping Export CSV)
      const search = page.getByRole("searchbox", { name: /Search trades/ });
      await search.fill("EUR");
      await assertNoOverlappingBoxes(
        page.locator('[data-trades-table-summary="s2c"] input[type="search"], [data-trades-table-summary="s2c"] button[aria-label^="Export CSV"]'),
        `${vp.label} search input & Export CSV`,
        44,
      );
      await assertNoOverlappingBoxes(
        page.locator('[data-trades-table-summary="s2c"] button[aria-label="Clear search"], [data-trades-table-summary="s2c"] button[aria-label^="Export CSV"]'),
        `${vp.label} clear search & Export CSV`,
        44,
      );
      await page.getByRole("button", { name: "Clear search" }).click();

      // Sorting controls (narrow Sort by + direction OR desktop 7 sort header buttons)
      if (await page.locator('[data-trades-table-sort="s2c"]').isVisible()) {
        await assertNoOverlappingBoxes(
          page.locator('[data-trades-table-sort="s2c"] button'),
          `${vp.label} narrow sort controls`,
          44,
        );
      } else {
        await assertNoOverlappingBoxes(
          page.locator('[data-trades-table-grid="s2c"] thead button'),
          `${vp.label} desktop sort headers`,
          44,
        );
      }

      // Active records interactive targets: score buttons, No stop buttons, Pair links, Grade links
      const recordsScope = (await page.locator('[data-trades-table-cards="s2c"]').isVisible())
        ? page.locator('[data-trades-table-cards="s2c"]')
        : page.locator('[data-trades-table-grid="s2c"] tbody');
      // Verify score tooltip triggers, No stop buttons, instrument links, and Grade links
      const scoreButtons = recordsScope.locator('button[aria-label*="rules kept"], button[aria-label*="Rule break"], button[aria-label*="Within the rules"], button[aria-label*="A+"]');
      const noStopButtons = recordsScope.getByRole("button", { name: "No stop" });
      const pairLinks = recordsScope.locator("a[data-row-link]");
      const gradeLinks = recordsScope.getByRole("link", { name: "Grade" });

      expect(await scoreButtons.count(), `${vp.label} has score buttons`).toBeGreaterThan(0);
      expect(await noStopButtons.count(), `${vp.label} has No stop buttons`).toBeGreaterThan(0);
      expect(await pairLinks.count(), `${vp.label} has instrument links`).toBeGreaterThan(0);
      expect(await gradeLinks.count(), `${vp.label} has Grade links`).toBeGreaterThan(0);

      await assertNoOverlappingBoxes(scoreButtons.first(), `${vp.label} score button`, 44);
      await assertNoOverlappingBoxes(noStopButtons.first(), `${vp.label} No stop button`, 44);
      await assertNoOverlappingBoxes(pairLinks.first(), `${vp.label} instrument link`, 44);
      await assertNoOverlappingBoxes(gradeLinks.first(), `${vp.label} Grade link`, 44);

      // Verify no overlaps within the first row/card containing both Pair link and Grade link (19 Nov)
      const nov19Container = (await page.locator('[data-trades-table-cards="s2c"]').isVisible())
        ? recordsScope.locator("li").filter({ hasText: "19 Nov 2026, 08:42" }).first()
        : recordsScope.locator("tr").filter({ hasText: "19 Nov 2026, 08:42" }).first();
      await assertNoOverlappingBoxes(nov19Container.locator("a, button"), `${vp.label} 19 Nov controls`, 44);

      // Pagination controls (Rows per page combobox, Previous, Next)
      await assertNoOverlappingBoxes(
        page.locator('[data-trades-table-pagination="s2c"] button'),
        `${vp.label} pagination controls`,
        44,
      );
    }

    // Also verify Evidence + Filter chip removal targets >= 44×44px with zero overlap at phone, tablet & desktop
    await openTable(
      page,
      "/lab/app-shell/trades/table?design=premium&evidence=rule%3Aslq.s2.dxy-confirmed&side=long",
      "midnight",
      { width: 375, height: 812 },
    );
    for (const vp of [
      { width: 375, height: 812, label: "chips-375" },
      { width: 820, height: 1080, label: "chips-820" },
      { width: 1440, height: 900, label: "chips-1440" },
    ] as const) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await settled(page);
      await assertNoOverlappingBoxes(
        page.getByRole("main").locator('a[aria-label^="Remove behind the figure"], button[aria-label^="Remove filter"]'),
        vp.label,
        44,
      );
    }
  } finally {
    await context.close();
  }
});

/* ---------------------------------- Isolation & Tabs ---------------------------------- */

test("isolation: Day ↔ Week ↔ Table preserves query params; zero S2A/B on Table and zero S2C elsewhere", async ({ page }) => {
  await openTable(page, "/lab/app-shell/trades/table?design=premium", "midnight", { width: 1440, height: 900 });
  expect(await page.locator('[data-trades-week-shell], [data-trades-day-shell], [data-trades-week-gutter], [data-trades-day-gutter]').count()).toBe(0);
  expect(await page.locator('[data-trades-table-shell="s2c"]').count()).toBe(1);

  // Switch Table -> Week -> Day -> Table preserving design=premium
  await page.locator('[data-trades-view-switch="s2c"]').getByRole("link", { name: "Week" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trades\/week\?design=premium/);
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toBeVisible();
  await expect(
    page.locator('[data-trades-table-shell="s2c"], [data-trades-table-grid="s2c"], [data-trades-table-panel="s2c"]').filter({ visible: true }),
  ).toHaveCount(0);

  await page.locator('[data-trades-view-switch="s2a"]').getByRole("link", { name: "Day" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trades\/day\?design=premium/);
  await expect(page.locator('[data-trades-day-shell="s2b"]')).toBeVisible();
  await expect(
    page.locator('[data-trades-table-shell="s2c"], [data-trades-table-grid="s2c"], [data-trades-table-panel="s2c"]').filter({ visible: true }),
  ).toHaveCount(0);

  await page.locator('[data-trades-view-switch="s2b"]').getByRole("link", { name: "Table" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trades\/table\?design=premium/);
  await expect(page.locator('[data-trades-table-shell="s2c"]')).toBeVisible();

  // Fresh visits to premium Week, premium Day, and default lab Table have zero S2C markers in DOM
  for (const url of ["/lab/app-shell/trades/week?design=premium", "/lab/app-shell/trades/day?design=premium", "/lab/app-shell/trades/table"]) {
    await openTable(page, url, "midnight", { width: 1440, height: 900 });
    expect(
      await page
        .locator('[data-trades-table-shell="s2c"], [data-trades-table-grid="s2c"], [data-trades-table-panel="s2c"], [data-trades-table-summary="s2c"]')
        .count(),
    ).toBe(0);
  }
});
