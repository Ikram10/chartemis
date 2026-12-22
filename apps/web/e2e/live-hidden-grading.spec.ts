import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { CTRADER_COLUMNS } from "@chartemis/core";
import { expect, test, type Locator, type Page } from "./test";
import { endpoint, gradingServer, replayTrade, session, sessionCookie, stopTrades, trade, weekly } from "./grading-server";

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

for (const theme of ["midnight", "marble"]) {
  for (const width of [375, 1440]) {
    test(`live Settings Risk shows the premium rows and autosaves in ${theme} at ${width}px`, async ({ page }) => {
      db.riskSettings();
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.goto("/settings/risk");
      await expect(page.getByRole("main").locator("[data-risk-preview=s4]")).toBeVisible();
      const rail = page.getByRole("complementary", { name: "In money" });
      await expect(rail).toContainText("$1,019.50");
      // The separate Mistakes tag card stays after Drawdown.
      const drawdown = (await page.getByRole("region", { name: "Drawdown" }).boundingBox())!;
      const tag = (await page.getByRole("heading", { name: /tag/i }).last().boundingBox())!;
      expect(tag.y).toBeGreaterThan(drawdown.y + drawdown.height);
      const risk = page.getByRole("spinbutton", { name: "Risk per trade, %", exact: true });
      await risk.fill("0.75");
      await risk.press("Enter");
      await expect(rail).toContainText("$764.6");
      await expect.poll(() => db.calls.settings.length).toBe(1);
      expect(db.calls.settings[0]).toMatchObject({ p_rev: 3 });
      expect(JSON.stringify(db.calls.settings[0]!.p_settings)).toContain("0.75");
      // Another tab wins: the page says so and never overwrites it.
      db.settingsChangedElsewhere();
      await page.getByRole("switch", { name: "Orders", exact: true }).click();
      await expect(page.getByRole("button", { name: "Show the latest" })).toBeVisible();
      // The save cleared every page's cache: a lab page with an address part must still be rebuilt.
      expect((await page.request.get("/lab/app-shell/trade/16-nov")).status()).toBe(200);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    });
  }
}

// Keep all live route tests on the same worker: they share the loopback Supabase port.
const answer = (page: Page, rule: string, choice = "Met") =>
  page.getByRole("radiogroup", { name: rule }).getByRole("radio", { name: choice, exact: true });

async function maskedDraft(page: Page, width: number) {
  await expect(page.getByRole("main")).not.toContainText(result);
  await expect(page.getByRole("radiogroup", { name: /Sample (winner|loser|breakeven)/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^Screenshots/ })).toContainText("Screenshots hidden");
  expect(db.calls).toMatchObject({ lists: 0, signed: 0, batches: 0, saves: 0 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

/** Progress's 13-week trade read: the only one asking for each trade's costs and model by opening time. */
const isHistory = (read: string) => read.startsWith("trades?") && read.includes("awaiting") === false && read.includes("commission,swap,model_id,discretionary,source,r_status");

test("live Today opens without waiting for the 13-week history, and each read runs once", async ({ page }) => {
  db.weeklyReview();
  const release = db.holdReads(isHistory);
  try {
    await page.goto("/today", { waitUntil: "commit" });
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    // The plan is there while the history is still being read for the streak.
    await expect(main.getByRole("button", { name: /Save|Start/ }).first()).toBeVisible();
    await expect(main.locator("[data-slot=panel-skeleton]")).toHaveCount(0);
  } finally {
    release();
  }
  await page.waitForLoadState("networkidle");
  const count = (match: (read: string) => boolean) => db.reads.filter(match).length;
  expect(count(isHistory)).toBe(1);
  expect(count((r) => r.startsWith("progress_rules?"))).toBe(1);
  expect(count((r) => r.startsWith("instruments?"))).toBe(1);
});

test("live Trades keeps its rows on screen while a filter refreshes", async ({ page }) => {
  db.weeklyReview();
  await page.goto("/trades");
  const main = page.getByRole("main");
  const rows = main.locator('[data-trades-table-records] a[href^="/trades/"]:visible');
  await expect(rows.first()).toBeVisible();
  const before = await rows.count();
  await page.waitForLoadState("networkidle");
  const asked = db.reads.length;
  const release = db.holdReads((r) => r.startsWith("trades?") || r.startsWith("rpc/history_"));
  try {
    await main.getByRole("button", { name: /^Filters/ }).click();
    await page.getByRole("dialog").getByText("Long", { exact: true }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: /^(Apply|Show)/ }).click();
    // The filter is applied and its read is on hold; the old rows stay.
    await expect.poll(() => db.reads.length).toBeGreaterThan(asked);
    await page.waitForTimeout(600);
    expect(await rows.count()).toBe(before);
    await expect(main.locator("[data-slot=panel-skeleton]")).toHaveCount(0);
  } finally {
    release();
  }
});

for (const theme of ["midnight", "marble"]) {
  for (const width of [375, 1440, 1920]) {
    test(`live Reports Performance shows the premium layout in ${theme} at ${width}px`, async ({ page }) => {
      db.weeklyReview();
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.goto("/reports/performance");
      const body = page.getByRole("main").locator("[data-perf-preview=s5a]");
      await expect(body).toBeVisible();
      await expect(body.getByRole("heading", { name: /^Net result/ })).toBeVisible();
      const charts = body.locator("[data-perf-chart]");
      const [a, b] = [(await charts.nth(0).boundingBox())!, (await charts.nth(1).boundingBox())!];
      if (width === 1920) expect(Math.abs(a.y - b.y)).toBeLessThan(1);
      else expect(b.y).toBeGreaterThan(a.y + a.height - 1);
      const sections = body.locator("[data-perf-sections]");
      if (width === 375) await sections.getByRole("combobox", { name: "Section" }).selectOption("days");
      else {
        await expect(sections.getByRole("tab")).toHaveText(["Summary", "Trades", "Trading days"]);
        await sections.getByRole("tab", { name: "Trading days" }).click();
      }
      // The old panel stays for a moment while the tabs change.
      await expect(sections.getByRole("tabpanel", { includeHidden: false })).toHaveCount(1);
      await expect(sections.getByRole("tabpanel", { includeHidden: false })).toContainText(/day/i);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
      // Fixture links never reach a signed-in page.
      expect(await page.locator('main a[href^="/lab"]').count()).toBe(0);
    });
  }
}

for (const theme of ["midnight", "marble"]) {
  for (const width of [375, 1440]) {
    test(`live draft interruption and conflict in ${theme} at ${width}px`, async ({ page, context }, info) => {
      db.interruptibleTrade();
      db.addScopedRules();
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.goto("/grade");
      await expect(page.getByRole("navigation", { name: "Trades to grade" })).toContainText("1 to grade");
      await context.setOffline(true);
      await expect(page.getByRole("status").filter({ hasText: "Offline" })).toBeVisible();
      await answer(page, "Sample check").click();
      const stop = page.getByLabel("Initial stop (needed for R)");
      await stop.fill("1.084");
      await expect(stop).toBeFocused();
      // Leave without blur or network. Only the pagehide copy can restore the stop.
      await page.goto("about:blank");
      expect(db.drafts.size).toBe(0);
      await context.setOffline(false);
      await page.goto(`/grade/${trade}`);
      const resume = page.getByRole("status").filter({ hasText: "Resuming draft" });
      await expect(resume).toContainText("1 rule left to grade");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(stop).toHaveValue("1.084");
      await expect(answer(page, "Sample check")).toBeChecked();
      await maskedDraft(page, width);
      await page.screenshot({ path: info.outputPath("resumed.png"), fullPage: true });
      await resume.getByRole("button", { name: "Resume at next decision" }).click();
      const next = answer(page, "Second check");
      await expect(next).toBeFocused();
      await expect.poll(() => db.drafts.get(trade)?.body.stopText).toBe("1.084");

      // A second device has seen the result and answered a winner-only rule.
      db.otherDeviceDraft();
      await page.reload();
      const conflict = page.getByRole("alert").filter({ hasText: "changed on another device" });
      await expect(conflict).toContainText("This device: 1 rule · stop set · Other device: 1 rule · stop set");
      await expect(resume).toHaveCount(0);
      await maskedDraft(page, width);
      await page.screenshot({ path: info.outputPath("conflict.png"), fullPage: true });
      await page.reload();
      await conflict.getByRole("button", { name: "Use the other device's" }).click();
      await expect(answer(page, "Sample check", "Missed")).toBeChecked();
      await page.getByRole("button", { name: "Next unanswered rule" }).click();
      await expect(next).toBeFocused();
      await page.keyboard.press("Space");
      await expect(next).toBeChecked();
      await maskedDraft(page, width);
      await page.getByRole("button", { name: "Reveal to finish" }).click();
      await expect(page.getByRole("region", { name: "The trade" })).toContainText("+1.95R");
      await expect(answer(page, "Sample winner")).toBeChecked();
    });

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
      await expect(page.getByRole("main").getByText("Showing 1–2 of 2 trades")).toBeVisible();
      if (width === 375) await page.getByRole("button", { name: /^View ·/ }).click();
      await expect(page.getByText("Active live accounts", { exact: true })).toBeVisible();
      await expect(page.locator("header [data-slot=account-selector-trigger]:visible")).toHaveCount(0);
      for (const id of [trade, weekly.mistake]) await expect(page.locator(`[data-trades-table-records] a[href="/trades/${id}"]:visible`).first()).toBeVisible();
      await expect(page.locator(`a[href="/trades/${replayTrade}"]`)).toHaveCount(0);
      expect((await context.cookies()).find((c) => c.name === "chartemis.accounts")?.value).toBe(weekly.account);
    });
  }
}

for (const choice of ["Drop this draft", "Keep this one"]) {
  test(`live draft — ${choice} preserves the full historical snapshot`, async ({ page }) => {
    db.previousGrade();
    const before = structuredClone(db.snapshot);
    expect(before).not.toBeNull();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/grade/${trade}`);
    await expect(page.getByText("Resuming draft")).toBeVisible();
    // The saved review remains, but its draft ended on the other device during editing.
    db.drafts.delete(trade);
    await answer(page, "Sample check", "Missed").click();
    const conflict = page.getByRole("alert").filter({ hasText: "saved grade wins" });
    await expect(conflict).toBeVisible();
    await expect(page.getByRole("button", { name: "Save & next" })).toBeDisabled();
    await answer(page, "Sample check", "Missed").press("Enter");
    await maskedDraft(page, 375);
    await conflict.getByRole("button", { name: choice }).press("Enter");
    await expect(conflict).toHaveCount(0);
    const keep = choice === "Keep this one";
    if (keep) {
      const ruleId = before!.groups[0]!.rules[0]!.id;
      await expect.poll(() => db.drafts.get(trade)?.body.results[ruleId]).toBe("missed");
    }
    await page.reload();
    await expect(page.getByRole("main").getByText(/Saving replaces that grade/)).toBeVisible();
    await expect(page.getByText("Resuming draft")).toHaveCount(keep ? 1 : 0);
    await maskedDraft(page, 375);
    expect(db.drafts.has(trade)).toBe(keep);
    expect(db.snapshot).toStrictEqual(before);
  });
}

test("live draft sync resumes online without another edit and reaches a fresh phone", async ({ page, context, browser, baseURL }) => {
  await page.goto("/grade");
  await context.setOffline(true);
  await expect(page.getByText(/Offline — edits/)).toBeVisible();
  await page.clock.install();
  await answer(page, "Sample check", "Missed").click();
  await page.clock.fastForward(2000);
  expect(db.drafts.size).toBe(0);
  await context.setOffline(false);
  await expect.poll(() => db.drafts.has(trade)).toBe(true);
  const phone = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  try {
    await phone.addCookies(await context.cookies());
    const mobile = await phone.newPage();
    await mobile.goto("/grade");
    await expect(mobile.getByText("Resuming draft")).toBeVisible();
    await expect(answer(mobile, "Sample check", "Missed")).toBeChecked();
    await maskedDraft(mobile, 375);
    db.failDraftRead();
    await mobile.reload();
    await expect(mobile.getByText("Resuming draft")).toBeVisible();
    await expect(answer(mobile, "Sample check", "Missed")).toBeChecked();
  } finally {
    await phone.close();
  }
});

test("live draft and replay edits survive switching populations without sharing answers", async ({ page, context }) => {
  const editOffline = async (url: string, choice: string) => {
    await page.goto(url);
    await expect(answer(page, "Sample check")).toHaveAttribute("aria-checked", "false");
    await context.setOffline(true);
    await answer(page, "Sample check", choice).click();
    await page.goto("about:blank");
    await context.setOffline(false);
  };
  await editOffline("/grade", "Missed");
  await editOffline(`${back}/grade/${replayTrade}`, "Met");
  expect(db.drafts.size).toBe(0);
  await page.goto("/grade");
  await expect(answer(page, "Sample check", "Missed")).toBeChecked();
  await expect(page.locator(`a[href="/grade/${replayTrade}"]`)).toHaveCount(0);
  await page.goto(`${back}/grade/${replayTrade}`);
  await expect(answer(page, "Sample check")).toBeChecked();
  await expect(page.getByText("Resuming draft")).toHaveCount(0);
});

test("four-week journal links count weekday closes and leave normal Trades on the selected account", async ({ page, context, baseURL }) => {
  db.weeklyReview(true);
  await context.addCookies([{ name: "chartemis.accounts", value: weekly.account, url: baseURL! }]);
  await page.goto("/review/2026-11-16");
  await page.getByRole("link", { name: "View all 2 trades with Sample mistake" }).click();
  await expect(page).toHaveURL(`/trades?range=custom&from=2026-10-26&to=2026-11-20&tag=${weekly.tag}&graded=yes&disc=exclude&scope=journal`);
  await expect(page.getByText("Showing 1–2 of 2 trades")).toBeVisible();
  for (const id of [weekly.prior, weekly.mistake]) await expect(page.locator(`[data-trades-table-records] a[href="/trades/${id}"]:visible`).first()).toBeVisible();
  await expect(page.locator(`a[href="/trades/${weekly.weekend}"]`)).toHaveCount(0);
  await page.goto("/trades");
  await expect(page.getByRole("main").getByText("Showing 1–1 of 1 trade")).toBeVisible();
  await expect(page.locator("header [data-slot=account-selector-trigger]:visible")).toContainText("Live");
  await expect(page.locator(`[data-trades-table-records] a[href="/trades/${trade}"]:visible`).first()).toBeVisible();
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
    const badge = page.locator('[data-slot="grade-pending-badge"]');
    await expect(badge).toContainText("1");
    await bar.getByRole("button", { name: "Save & next" }).click();
    await expect(badge).toHaveCount(0);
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

test("live shell follows applied accounts, units and pending grades", async ({ page, context }) => {
  db.shellAccounts();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/trades/day");
  const trigger = page.locator('header [data-slot="account-selector-trigger"]');
  const pop = page.locator('[data-slot="popover-content"]');
  const badge = page.locator('[data-slot="grade-pending-badge"]');
  const pct = page.getByRole("radio", { name: /Percent of starting balance/ });
  const money = page.getByRole("radio", { name: /Account currency/ });
  const select = async (name: string) => {
    await trigger.click();
    await expect(pop).not.toContainText("Replay");
    await pop.getByRole("checkbox", { name: new RegExp(name) }).click();
    await pop.getByRole("button", { name: "Apply" }).click();
    await expect(pop).toBeHidden();
  };
  await expect(badge).toContainText("1");
  await expect(pct).toBeDisabled();
  await expect(money).toBeDisabled();
  await trigger.click();
  await pop.getByRole("checkbox", { name: /Sterling/ }).click();
  await pop.getByRole("button", { name: "Cancel" }).click();
  expect((await context.cookies()).some((c) => c.name === "chartemis.accounts")).toBe(false);
  await select("Live");
  await pct.click();
  await expect(page.getByRole("main")).toContainText("1.95%");
  await expect(pct).toHaveAttribute("aria-checked", "true");
  await select("Sterling");
  await expect(page.getByRole("main")).toContainText("1.95R");
  await expect(page.getByRole("main")).not.toContainText("1.95%");
  await expect(pct).toBeDisabled();
  await expect(page.getByRole("radio", { name: "R multiple" })).toHaveAttribute("aria-checked", "true");
  await select("Live");
  await expect(pct).toHaveAttribute("aria-checked", "true");
  await expect(badge).toHaveCount(0);
  await money.click();
  await page.setViewportSize({ width: 375, height: 812 });
  const view = page.getByRole("button", { name: /^View ·/ });
  await expect(view).toContainText("£");
  await page.reload();
  await expect(trigger).toContainText("Sterling");
  // The account cookie survives reload. The in-memory unit store starts in R.
  await expect(view).toContainText("· R");
  await view.click();
  await money.click();
  await view.click();
  await expect(view).toContainText("£");
  await select("Euro");
  await expect(view).toContainText("· R");
  await select("Sterling");
  await expect(view).toContainText("€");
  await expect(page.locator("main")).not.toContainText("sample figures are in USD");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("live shell releases an empty account slot", async ({ page }) => {
  db.onboarding();
  db.noAccounts();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(page.locator("header .type-wordmark:visible")).toHaveCount(1);
  await expect(page.locator("[data-slot=account-selector-trigger]")).toHaveCount(0);
  await expect(page.locator("[data-slot=grade-pending-badge]")).toHaveCount(0);
});

test("signed-in navigation retains compact labels, responsive rows and header scope", async ({ page }, info) => {
  await page.goto("/trades/day");
  const header = page.locator('[data-slot="top-bar"]:visible');
  const trigger = header.locator('[data-slot="account-selector-trigger"]');
  const nav = page.getByRole("navigation", { name: "Main", exact: true });
  await expect(trigger).toBeVisible();
  for (const width of [375, 640, 768, 820, 959, 960, 1024, 1279, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 900 });
    await expect(header).toHaveCSS("height", width < 960 ? "56px" : "64px");
    await expect(trigger).toHaveCSS("height", "32px");
    if (width < 768) {
      expect(await trigger.evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return [-21.5, 21.5].every((dy) => button.contains(document.elementFromPoint(x + width / 2, y + height / 2 + dy)));
      })).toBe(true);
    }
    await trigger.click({ trial: true });
    if ([375, 820, 960, 1440].includes(width)) {
      for (const theme of ["midnight", "marble"]) {
        await page.evaluate((name) => { document.documentElement.dataset.theme = name; }, theme);
        await page.screenshot({ path: info.outputPath(`shell-${width}-${theme}.png`), animations: "disabled" });
      }
    }
    if (width < 960) await page.getByRole("button", { name: /Open the menu/ }).click();
    await expect(nav).toHaveCSS("width", width < 960 ? "320px" : width < 1280 ? "68px" : "248px");
    const active = nav.locator('[aria-current="page"]');
    await expect(active).toHaveCSS("font-size", "13px");
    await expect(active).toHaveCSS("font-weight", "500");
    await expect(active).toHaveCSS("height", "44px");
    await expect(nav.getByRole("link", { name: "Today" })).toHaveCSS("font-weight", "400");
    if (width < 960) await page.keyboard.press("Escape");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  for (const route of ["/", "/reports/performance", "/notebook", "/trades/stops"]) {
    await page.goto(route);
    await expect(trigger, route).toBeVisible();
    await expect(page.getByRole("main").locator("[data-slot=account-selector-trigger]"), route).toHaveCount(0);
  }
  await page.goto("/backtest");
  await expect(header.locator("[data-slot=backtest-scope-pill]")).toBeVisible();
  await expect(trigger).toHaveCount(0);
});

for (const theme of ["midnight", "marble"]) {
  test(`signed-in Dashboard renders V4 from live trades in ${theme}`, async ({ page }, info) => {
    await page.addInitScript(value => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const shell = page.locator('[data-dashboard-shell="v4b"]');
    await expect(shell.locator('[data-today-strip="v4a"] a[href="/today"]').first()).toBeVisible();
    await expect(shell.locator('[data-kpi-grid="v4a"]')).toContainText("+1.95R");
    const grid = shell.locator('[data-grid-layout="v4b"]');
    await expect(grid.locator('[data-chart-style="v4b"]').first()).toBeVisible();
    await expect(grid.locator('[data-calendar-compact="true"]')).toBeVisible();
    await expect(grid.locator('section[aria-labelledby="recent"] a').first()).toHaveAttribute("href", `/trades/${trade}`);
    await expect(shell.locator('a[href^="/lab/"]')).toHaveCount(0);

    await page.screenshot({ path: info.outputPath("dashboard.png"), fullPage: true, animations: "disabled" });
    await page.getByRole("button", { name: /Hide amounts|Privacy/i }).click();
    await expect(grid.locator('section[aria-labelledby="balance"] [role="img"]')).toHaveAttribute("aria-label", /•••/);

    for (const [width, columns] of [[3600, 4], [1440, 3], [820, 2], [375, 1]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(columns);
      if (width === 3600) await expect(shell).toHaveCSS("width", "2880px");
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.screenshot({ path: info.outputPath("dashboard-phone.png"), fullPage: true, animations: "disabled" });
  });
}

for (const theme of ["midnight", "marble"]) {
  test(`signed-in premium Trades preserves live IDs and scope in ${theme}`, async ({ page }, info) => {
    await page.addInitScript(value => localStorage.setItem("theme", value), theme);
    const main = page.getByRole("main");
    const tabs = page.getByRole("navigation", { name: "Trades view" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/trades/week?side=long");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const [view, variant] of [["week", "s2a"], ["day", "s2b"], ["table", "s2c"]] as const) {
      const records = main.locator(`[data-trades-${view}-records="${variant}"]`).first();
      await expect(records).toBeVisible();
      await expect(tabs.locator('[aria-current="page"]')).toHaveText(new RegExp(view, "i"));
      expect(new URL(page.url()).searchParams.get("side")).toBe("long");
      await expect(main.locator('a[href^="/lab/"]')).toHaveCount(0);
      for (const width of [1440, 1280, 375]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(records.locator(`a[href="/trades/${trade}"]:visible`)).toHaveCount(1);
        await expect(records).toContainText("+1.95R");
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (view === "table") {
          await expect(records.locator(width === 1440 ? "table" : "ul")).toBeVisible();
          if (width === 1440) {
            const container = records.locator('[data-slot="table-container"]');
            expect(await container.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
          }
        }
        if (width !== 1280) await page.screenshot({ path: info.outputPath(`${view}-${width}.png`), fullPage: true, animations: "disabled" });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      if (view === "week") {
        const jump = main.locator('[data-trades-calendar] a[href$="#day-2026-11-19"]');
        await expect(jump).toHaveAttribute("href", "/trades/day?side=long#day-2026-11-19");
        await jump.click();
      }
      if (view === "day") await tabs.getByRole("link", { name: "Table" }).click();
    }
    await expect(main.locator('a[href="/import"]:visible').first()).toBeVisible();
    await expect(main.locator('a[href="/add-trade"]:visible').first()).toBeVisible();
    await page.getByRole("button", { name: /Privacy/ }).click();
    await expect(main.locator("[data-trades-table-records]")).not.toContainText("$");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      main.getByRole("button", { name: /^Export CSV: 1 trade, without money and size/ }).click(),
    ]);
    // This fixture has a single live trade and no quoted commas.
    const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    const columns = lines[0]!.split(",");
    expect(columns).not.toContain("Size");
    expect(columns).not.toContain("Net");
    const values = lines[1]!.split(",");
    expect(values[columns.indexOf("Trade id")]).toBe(trade);
    expect(values[columns.indexOf("Net R")]).toBe("1.95");
  });
}

test.describe("signed-in Trades touch controls", () => {
  test.use({ hasTouch: true });

  test("filters, actions and live destinations remain reachable", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/trades?side=long");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const main = page.getByRole("main");
    for (const selector of [
      "button[data-chip]",
      'a[href="/import"]',
      'a[href="/add-trade"]',
      'a[href="/trades/stops"]',
      `a[href="/trades/${trade}"]`,
      `a[href="/grade/${trade}"]`,
    ]) {
      const target = main.locator(`${selector}:visible`).first();
      await expect(target).toBeVisible();
      const bounds = await target.boundingBox();
      expect(bounds!.width, selector).toBeGreaterThanOrEqual(44);
      expect(bounds!.height, selector).toBeGreaterThanOrEqual(44);
    }
    await main.locator("button[data-chip]:visible").first().tap();
    await expect(page).not.toHaveURL(/side=long/);
    await main.locator(`a[href="/trades/${trade}"]:visible`).tap();
    await expect(page).toHaveURL(`/trades/${trade}`);
  });
});

// Both read a value that lived in a browser-only file, which the server can't use.
test("signed-in Notebook: a day with trades opens in the Daily Journal", async ({ page }) => {
  await page.goto("/notebook/day/2026-11-19");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: /19 Nov/ }).first()).toBeVisible();
  await expect(main.getByRole("region", { name: "Day summary" })).toContainText("+1.95R");
});

test("signed-in Notebook: the Weekly reviews folder opens", async ({ page }) => {
  await page.goto("/notebook/folder/weekly");
  await expect(page.getByRole("main").getByRole("heading", { name: "Weekly reviews" }).first()).toBeVisible();
});

for (const width of [375, 1440]) {
  test(`live unconfirmed stops are previewed, then confirmed together, at ${width}px`, async ({ page }) => {
    db.importedStops();
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/trades");
    await expect(page.getByRole("main").getByText("1 winning trade has no R")).toContainText("1 with no usable stop");
    await page.getByRole("link", { name: "Show them" }).click();
    await expect(page).toHaveURL(/stop=unconfirmed/);
    const bar = page.getByRole("region", { name: "Unconfirmed stops" });
    // The moved-looking one is never offered.
    await expect(bar).toContainText("Left out: 1 that looks moved.");
    await bar.getByRole("button", { name: "Confirm 1 stop" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await expect(dialog).toContainText("19 Nov 2026");
    expect(db.calls.stops).toEqual([]);
    await dialog.getByRole("button", { name: "Confirm 1 stop" }).click();
    await expect(bar.getByRole("status")).toHaveText("1 stop confirmed.");
    expect(db.calls.stops).toEqual([{ name: "confirm_trade_stops", args: { p_stops: [{ id: trade, rev: 1 }] } }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`live import asks about a moved stop and saves the typed one at ${width}px`, async ({ page }) => {
    db.importedStops();
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/import?account=${weekly.account}`);
    const header = CTRADER_COLUMNS.join(",");
    const line = (id: number, stop: string) => `${id},EURUSD,Buy,3,2026-11-19T10:42:00,1.08425,2026-11-19T11:57:00,1.08625,600,-15,0,585,${stop},1.08625,,,,ctrader`;
    const picker = page.getByLabel("cTrader history export (CSV)");
    if (await page.getByText("Choose account").isVisible()) {
      await page.getByRole("combobox").first().click();
      await page.getByRole("option", { name: "Live" }).click();
    }
    // A file chosen before the page is interactive is lost, so choose it until the preview answers.
    await expect(async () => {
      await picker.setInputFiles({ name: "history.csv", mimeType: "text/csv", buffer: Buffer.from([header, line(901, "1.08420"), line(902, "1.08420"), line(903, "")].join("\n")) });
      await expect(page.getByText("2 stops look moved.")).toBeVisible({ timeout: 2_000 });
    }).toPass();
    await expect(page.getByText("2 stops look moved.")).toContainText("2 not answered");
    const typed = page.getByRole("textbox", { name: /Initial stop for EUR\/USD/ }).first();
    await typed.fill("1.08325");
    await expect(page.getByText(/R \+39\.00R/)).toContainText("+1.95R");
    await page.getByRole("button", { name: /Keep file stop/ }).nth(1).click();
    await expect(page.getByText("2 stops look moved.")).toContainText("You've answered each one.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByRole("main").getByText("1 winning trade has no R")).toBeVisible();
    const saved = db.calls.stops.find((c) => c.name === "import_trades")!.args.p_import as { trades: { positionId: string; stop: number | null }[] };
    expect(saved.trades.map((t) => [t.positionId, t.stop])).toEqual([["901", 1.08325], ["902", 1.0842], ["903", null]]);
    expect(db.calls.stops.at(-1)).toMatchObject({ name: "confirm_trade_stops", args: { p_stops: [{ position_id: "901", stop: 1.08325 }, { position_id: "902", stop: 1.0842 }] } });
  });
}

test("live Check stops types a missing initial stop with its R shown first", async ({ page }) => {
  db.importedStops();
  await page.goto("/trades/stops");
  const none = page.getByRole("region", { name: "1 trade needs its initial stop" });
  await none.getByLabel("The stop you opened with").fill("1.084");
  await expect(none).toContainText("R none → +1.95R");
  await none.getByRole("button", { name: "Save stop" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "initial stop saved" })).toBeFocused();
  expect(db.calls.stops[0]).toMatchObject({ name: "set_trade_stop", args: { p: { tradeId: stopTrades.none, stop: 1.084 } } });
});

test("an expired session locks unsaved trade notes until the same account returns", async ({ page, context, baseURL }) => {
  db.weeklyReview();
  await page.goto(`/trades/${trade}?tab=notes`);
  const editor = page.getByRole("textbox", { name: "Trade note", exact: true });
  await editor.click();
  await page.keyboard.type("unsent draft");
  await expect(editor).toContainText("unsent draft");
  await context.clearCookies({ name: sessionCookie(baseURL!).name });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("heading", { name: "Session locked" })).toBeVisible();
  await expect(editor).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("unsent draft");
  await expect(page.getByRole("button", { name: "Copy my text" })).toHaveCount(0);
  const resume = page.getByRole("button", { name: "Check account and resume" });
  await resume.click();
  await expect(page.getByRole("alert").filter({ hasText: "still locked" })).toBeVisible();
  await context.addCookies([sessionCookie(baseURL!)]);
  await resume.click();
  await expect(editor).toContainText("unsent draft");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("sign-out with a refused note save shows the in-app notice and stays on the trade", async ({ page }) => {
  db.weeklyReview();
  await page.goto(`/trades/${trade}?tab=notes`);
  const editor = page.getByRole("textbox", { name: "Trade note", exact: true });
  await editor.click();
  await page.keyboard.type("unsaved text");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  const notice = page.getByRole("alert").filter({ hasText: "Finish saving before signing out" });
  await expect(notice.getByRole("link", { name: /Open the trade note/ })).toBeVisible();
  await notice.getByRole("button", { name: "Dismiss" }).click();
  await expect(notice).toBeHidden();
  await expect(editor).toContainText("unsaved text");
});

test("session expiry on sidebar navigation preserves the refused draft without a focus event", async ({ page, context, baseURL }) => {
  db.weeklyReview();
  await page.goto(`/trades/${trade}?tab=notes`);
  const editor = page.getByRole("textbox", { name: "Trade note", exact: true });
  await editor.click();
  await page.keyboard.type("redirect draft");
  await expect(page.getByRole("status").filter({ hasText: "didn't save" })).toBeVisible();
  await context.clearCookies({ name: sessionCookie(baseURL!).name });
  await page.getByRole("link", { name: "Add trade" }).first().click();
  await expect(page.getByRole("heading", { name: "Session locked" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("redirect draft");
  await context.addCookies([sessionCookie(baseURL!)]);
  await page.getByRole("button", { name: "Check account and resume" }).click();
  await expect(editor).toContainText("redirect draft");
});

test("session expiry on focus leaves unrelated Add trade input intact", async ({ page, context, baseURL }) => {
  db.weeklyReview();
  await page.goto(`/trades/${trade}?tab=notes`);
  await expect(page.getByRole("textbox", { name: "Trade note", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Add trade" }).first().click();
  const price = page.getByLabel("Fill 1 price");
  await price.fill("1.1234");
  await context.clearCookies({ name: sessionCookie(baseURL!).name });
  const navigation = page.waitForEvent("framenavigated", { timeout: 1500 }).then(() => true, () => false);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(await navigation).toBe(false);
  await expect(price).toHaveValue("1.1234");
});

test("session expiry on autosave locks without focus or navigation", async ({ page, context, baseURL }) => {
  db.weeklyReview();
  await page.goto(`/trades/${trade}?tab=notes`);
  const editor = page.getByRole("textbox", { name: "Trade note", exact: true });
  await editor.click();
  await page.keyboard.type("autosave draft");
  await context.clearCookies({ name: sessionCookie(baseURL!).name });
  await expect(page.getByRole("heading", { name: "Session locked" })).toBeVisible();
  await context.addCookies([sessionCookie(baseURL!)]);
  await page.getByRole("button", { name: "Check account and resume" }).click();
  await expect(editor).toContainText("autosave draft");
});

test("a valid session lets the sidebar navigate with a refused note still recoverable", async ({ page }) => {
  db.weeklyReview();
  await page.goto(`/trades/${trade}?tab=notes`);
  const editor = page.getByRole("textbox", { name: "Trade note", exact: true });
  await editor.click();
  await page.keyboard.type("return draft");
  await expect(editor).toContainText("return draft");
  await expect(page.getByRole("status").filter({ hasText: "didn't save" })).toBeVisible();
  await page.getByRole("link", { name: "Add trade" }).first().click();
  await expect(page.getByLabel("Fill 1 price")).toBeVisible();
  await page.getByRole("link", { name: "Open the trade note" }).click();
  await expect(editor).toContainText("return draft");
});
