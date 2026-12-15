import { expect, test, type Locator } from "@playwright/test";
import { endpoint, gradingServer, replayTrade, session, sessionCookie, trade, weekly } from "./grading-server";

// The production build must use the same placeholders as CI. One worker owns the loopback port.
test.describe.configure({ mode: "default" });
test.skip(process.env.NEXT_PUBLIC_SUPABASE_URL !== endpoint || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== "placeholder-key", "Build and run with the CI placeholders.");

let db: Awaited<ReturnType<typeof gradingServer>>;
const hidden = "chartemis_grade_hide_results";
const result = /\+1\.95R|\+\$1,950\.00|09:15/;
const back = `/backtest/${session}`;
test.beforeEach(async ({ context, baseURL }) => {
  db = await gradingServer();
  await context.addCookies([sessionCookie(baseURL!), { name: hidden, value: "1", url: baseURL! }]);
});
test.afterEach(async () => { await db?.close(); });

// Keep all live route tests on the same worker: they share the loopback Supabase port.
for (const theme of ["midnight", "marble"]) {
  for (const width of [375, 1440]) {
    test(`live onboarding in ${theme} at ${width}px`, async ({ page }, info) => {
      db.onboarding();
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.goto("/");
      const starters = page.getByRole("list", { name: "Starter setups" });
      await expect(starters).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(starters.getByRole("listitem")).toContainText([
        /London\/NY FX.*cTrader CSV.*Europe\/London.*USD.*EUR\/USD, USD\/CAD/,
        /US Indices \/ Futures.*cTrader CSV.*America\/New_York.*USD.*MES, MNQ, ES, NQ/,
        /Blank custom.*Your time zone.*Account currency.*Your instruments/,
      ]);
      await expect(page.getByRole("link", { name: "Set up your first live trade" })).toBeVisible();
      const notice = page.getByText(/Only cTrader history CSV is supported/);
      await expect(notice).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath("starters.png"), fullPage: true });

      await notice.getByRole("link", { name: "Instruments" }).click();
      await expect(page).toHaveURL("/settings/instruments");
      await page.getByRole("button", { name: "Contract and costs" }).click();
      const panel = page.getByRole("group", { name: "EURUSD contract and costs" });
      await panel.getByLabel("Size (lots)").fill("1");
      await panel.getByLabel("Entry price").fill("1.1000");
      await panel.getByLabel("Exit price").fill("1.1010");
      const gross = panel.getByLabel("Expected gross (USD)");
      await gross.fill("1000");
      await expect(panel).toContainText("Mismatch");
      await gross.fill("100");
      await expect(panel).toContainText("Matches broker spec");
      await expect(panel).toContainText("No R (add initial stop)");
      await panel.getByLabel("Initial stop").fill("1.0990");
      await panel.getByLabel("Commission in USD").fill("5");
      await expect(panel).toContainText("+0.95R");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath("contract.png"), fullPage: true });
      expect(db.calls.saves).toBe(0);
    });

    test(`weekly evidence in ${theme} at ${width}px`, async ({ page, context, baseURL }, info) => {
      db.weeklyReview();
      await context.addCookies([{ name: "chartemis.accounts", value: weekly.account, url: baseURL! }]);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      const review = "/review/2026-11-16";
      await page.goto(review);
      const spotlight = page.getByRole("region", { name: "Trades to look at" });
      await expect(spotlight).toContainText("Private weekly evidence");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(spotlight.getByRole("link", { name: "Open trade" })).toHaveCount(3);
      expect(db.calls.evidence).toHaveLength(1);
      expect(db.calls.evidence[0]!.get("id")).toBe(`in.(${trade},${weekly.loss},${weekly.mistake})`);
      expect(db.calls).toMatchObject({ lists: 0, signed: 0, batches: 0 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath("weekly.png"), fullPage: true });

      const privacy = page.getByRole("button", { name: /Privacy/ });
      await privacy.click();
      await expect(spotlight).not.toContainText("Private weekly evidence");
      const response = await page.reload();
      await expect(spotlight).toContainText("Note excerpt hidden");
      expect(await response!.text()).not.toContain("Private weekly evidence");
      expect(db.calls.evidence.at(-1)!.get("select")).toBe("id,notes(id),attachments(count)");
      await expect(spotlight.getByRole("link", { name: "Note", exact: true })).toBeVisible();
      await privacy.click();
      await expect(spotlight).toContainText("Private weekly evidence");
      for (const [label, tab, region] of [["Note", "notes", "Trade note"], ["Screenshots (1)", "attachments", "Trade screenshots"]] as const) {
        await spotlight.getByRole("link", { name: label, exact: true }).click();
        await expect(page).toHaveURL(`/trades/${trade}?tab=${tab}`);
        await expect(page.getByRole("tab", { name: "Screenshots & notes" })).toHaveAttribute("aria-selected", "true");
        const target = page.getByRole("region", { name: region, exact: true });
        await expect(target).toBeFocused();
        await expect(target).toBeInViewport();
        await page.goto(review);
      }
      await spotlight.getByRole("link", { name: "View all 2 trades with Sample mistake" }).click();
      await expect(page).toHaveURL(`/trades?range=custom&from=2026-11-16&to=2026-11-20&tag=${weekly.tag}&graded=yes&disc=exclude&scope=journal`);
      await expect(page.getByRole("status").filter({ hasText: "Active live accounts" })).toBeVisible();
      await expect(page.getByText("Showing 1–2 of 2 trades")).toBeVisible();
      for (const id of [trade, weekly.mistake]) await expect(page.locator(`table a[href="/trades/${id}"]`).first()).toBeVisible();
      await expect(page.locator(`a[href="/trades/${replayTrade}"]`)).toHaveCount(0);
      expect((await context.cookies()).find((c) => c.name === "chartemis.accounts")?.value).toBe(weekly.account);
    });
  }
}

test("four-week journal links count weekday closes and leave normal Trades on the selected account", async ({ page, context, baseURL }) => {
  db.weeklyReview(true);
  await context.addCookies([{ name: "chartemis.accounts", value: weekly.account, url: baseURL! }]);
  await page.goto("/review/2026-11-16");
  await page.getByRole("link", { name: "View all 2 trades with Sample mistake" }).click();
  await expect(page).toHaveURL(`/trades?range=custom&from=2026-10-26&to=2026-11-20&tag=${weekly.tag}&graded=yes&disc=exclude&scope=journal`);
  await expect(page.getByText("Showing 1–2 of 2 trades")).toBeVisible();
  for (const id of [weekly.prior, weekly.mistake]) await expect(page.locator(`table a[href="/trades/${id}"]`).first()).toBeVisible();
  await expect(page.locator(`a[href="/trades/${weekly.weekend}"]`)).toHaveCount(0);
  await page.goto("/trades");
  await expect(page.getByText("Showing 1–1 of 1 trade")).toBeVisible();
  await expect(page.locator(`table a[href="/trades/${trade}"]`).first()).toBeVisible();
});

async function upload(target: Locator, method: "paste" | "drop") {
  await target.evaluate((element, event) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["fixture"], "sample.png", { type: "image/png" }));
    element.dispatchEvent(event === "paste"
      ? new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true })
      : new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  }, method);
}

test.describe("before hydration", () => {
  test.use({ javaScriptEnabled: false });
  for (const url of ["/grade", `${back}/grade/${replayTrade}`]) {
    test(`${url} renders a hidden trade on the server`, async ({ page }) => {
      await page.goto(url);
      const panel = page.locator('[aria-labelledby="grade-title"]');
      await expect(panel.first()).toContainText("Screenshots hidden");
      await expect(panel.first()).toContainText("Opened");
      // Next streams the markup alongside a loading shell. Check both, even with JS disabled.
      expect((await page.locator("main").allTextContents()).join(" ")).not.toMatch(result);
      await expect(page.locator('[aria-label="Trades to grade"] .text-laurel')).toHaveCount(0);
      await page.context().addCookies([{ name: hidden, value: "0", url: new URL("/", page.url()).href }]);
      await page.reload();
      await expect(panel.first()).toContainText("+1.95R");
    });
  }
});

for (const theme of ["midnight", "marble"]) {
  for (const width of [375, 1440]) {
    test(`live gallery and reveal in ${theme} at ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
        localStorage.setItem("chartemis.grade.hideResults", "0");
      }, theme);
      await page.goto("/grade");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const card = page.getByRole("region", { name: "The trade" });
      const gallery = page.getByRole("region", { name: /^Screenshots/ });
      await expect(page.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
      await expect(card).not.toContainText(result);
      await expect(gallery).toContainText("Screenshots hidden");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath("hidden.png"), fullPage: true });
      for (const method of ["paste", "drop"] as const) {
        await upload(gallery, method);
        await expect.poll(() => db.calls.registered).toBe(method === "paste" ? 1 : 2);
        await expect(gallery).toContainText("Preview stays hidden");
      }
      expect(db.calls).toMatchObject({ lists: 0, uploads: 2, signed: 0, batches: 0 });
      await expect(gallery.locator("img")).toHaveCount(0);
      if (width === 375) {
        await gallery.getByRole("button", { name: "Show" }).click();
        await expect(gallery.locator("img")).toHaveCount(3);
        await expect(card).not.toContainText(result);
      }
      await card.getByRole("button", { name: "Reveal result" }).click();
      await expect(card).toContainText("+1.95R");
      await expect(gallery.locator("img")).toHaveCount(3);
      expect(db.calls).toMatchObject({ lists: 1, signed: 0, batches: 1 });
      await page.reload();
      await expect(card).toContainText("Hidden");
      await expect(card).not.toContainText(result);
      await expect(gallery.locator("img")).toHaveCount(0);
    });
  }
}

for (const scoped of [false, true]) {
  test(scoped ? "live scoped rules require Reveal before Save" : "live standard model saves directly while hidden", async ({ page }) => {
    if (scoped) db.addScopedRules();
    await page.goto("/grade");
    const met = (name: string) => page.getByRole("radiogroup", { name }).getByRole("radio", { name: "Met", exact: true });
    await met("Sample check").click();
    const bar = page.getByRole("region", { name: "Score and verdict" }).filter({ visible: true });
    if (scoped) {
      await expect(page.getByRole("radiogroup", { name: /Sample (winner|loser|breakeven)/ })).toHaveCount(0);
      await bar.getByRole("button", { name: "Reveal to finish" }).click();
      await expect(met("Sample winner")).toBeFocused();
      await expect(page.getByRole("radiogroup", { name: /Sample (loser|breakeven)/ })).toHaveCount(0);
      expect(db.calls.saves).toBe(0);
      await met("Sample winner").click();
    }
    await bar.getByRole("button", { name: "Save & next" }).click();
    await expect.poll(() => db.calls.saves).toBe(1);
    if (!scoped) expect(db.calls.lists).toBe(0);
  });
}

test("Enter masks the live session through server revalidation and drawer loading", async ({ page }) => {
  db.emptySession();
  await page.goto(back);
  await expect(page.getByRole("heading", { name: "No trades yet" })).toBeVisible();
  const row = page.getByRole("region", { name: /^Next trade/ }).filter({ visible: true });
  await row.getByLabel(/^Open/).fill("08:30");
  await row.getByLabel("Close", { exact: true }).fill("09:15");
  await row.getByLabel("Entry", { exact: true }).fill("1.08500");
  await row.getByLabel("Stop", { exact: true }).fill("1.08400");
  const exit = row.getByLabel("Exit", { exact: true });
  await exit.fill("1.08700");
  // A screenshot forces an extra async upload between the save action's refresh and drawer open.
  await upload(row, "paste");
  await expect(row).toContainText("Screenshot held");
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      for (const node of document.querySelectorAll('section[aria-label="This session so far"], section[aria-labelledby="session-trades"], [data-slot="sheet-content"]')) {
        if (/\+1\.95R|1 \/ 0 \/ 0|Manual|\+\$1,950\.00/.test(node.textContent ?? "")) {
          document.body.dataset.leak = "yes";
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await exit.press("Enter");
  const drawer = page.locator('[data-slot="sheet-content"]');
  const strip = page.locator('section[aria-label="This session so far"]').filter({ visible: true });
  await expect(drawer.getByRole("region", { name: "The trade" })).toContainText("Hidden");
  expect(db.calls).toMatchObject({ registered: 1, lists: 0, signed: 0, batches: 0 });
  await expect(strip).toContainText("All 1 logged, graded or not: Hidden");
  const cells = page.locator('section[aria-labelledby="session-trades"] tbody tr').first().locator("td");
  await expect(cells.nth(4)).toHaveText("Hidden");
  await expect(cells.nth(5)).toHaveText("Hidden");
  await expect(page.locator("body")).not.toHaveAttribute("data-leak", "yes");
  await drawer.getByRole("button", { name: "Reveal result" }).click();
  await expect(strip).toContainText("+1.95R");
  await expect(cells.nth(5)).toContainText("+1.95R");

  // Closing without a refresh must not pin the next drawer to the previous SSR cookie.
  await drawer.getByRole("switch", { name: "Hide results" }).click();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("link", { name: "Grade #1" }).click();
  await expect(drawer.getByRole("region", { name: "The trade" })).toContainText("+1.95R");
});
