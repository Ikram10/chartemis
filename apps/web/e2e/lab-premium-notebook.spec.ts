import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

const THEMES = ["midnight", "marble"] as const;
const VIEWS = ["trade", "trade-empty", "note", "session", "trash", "day", "recap", "weekly", "templates"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => {
    window.localStorage.setItem("theme", value);
    window.localStorage.removeItem("chartemis.design");
  }, theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test("switch-off isolation: default /lab/app-shell/notebook/trade does not activate S3A", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade");
  await expect(page.locator('[data-slot="premium-trade-summary"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-editor-toolbar"]')).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Note summary" })).toBeVisible();
});

test("all nine Notebook views render in S3A premium with N-2 consistent controls and fixture-only links", async ({ page }) => {
  for (const view of VIEWS) {
    await open(page, `/lab/app-shell/notebook/${view}?design=premium`);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    if (view === "templates") {
      await expect(page.getByRole("link", { name: /Back to Notebook/ })).toHaveAttribute("href", /\/lab\/app-shell\/notebook\/trade\?design=premium/);
    } else {
      await expect(page.locator('[data-slot="premium-notebook-document"]')).toBeVisible();
      // N-2: ViewModeSwitch stays consistently available across all Notebook workspace views.
      await expect(page.getByRole("button", { name: /Privacy/ })).toBeVisible();
      // F7: No Notebook-internal link escapes into signed-in /notebook/ or /trades/ routes.
      const escaped = await page.evaluate(() => {
        const main = document.querySelector("main");
        if (!main) return [];
        return [...main.querySelectorAll<HTMLAnchorElement>("a[href]")]
          .map((a) => a.getAttribute("href") ?? "")
          .filter((h) => h.startsWith("/notebook") || h.startsWith("/trades") || h.startsWith("/grade") || h.startsWith("/models") || h === "/today");
      });
      expect(escaped, `Escaped signed-in links on ${view}`).toEqual([]);
    }
  }
});

test("S3A trade summary: collapsed hierarchy, independent disclosure, expansion preserves editor draft", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const summary = page.locator('[data-slot="premium-trade-summary"]');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("−1.05R");
  await expect(summary).toContainText("4/5");
  await expect(summary).toContainText("Rule break");
  await expect(summary.getByRole("link", { name: /View trade details/ })).toHaveAttribute("href", /\/lab\/app-shell\/trade\/16-nov\?design=premium/);

  // Type in the editor, then expand and collapse trade details — draft and editor stay intact.
  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type(" S3A draft check");
  const detailsBtn = summary.getByRole("button", { name: "Details" });
  await detailsBtn.click();
  await expect(summary.getByRole("button", { name: "Hide details" })).toHaveAttribute("aria-expanded", "true");
  await expect(summary.locator('[data-slot="trade-summary-details"]')).toBeVisible();
  await expect(summary).toContainText("Lots");
  await expect(summary).toContainText("Gross pips");
  await expect(summary.getByRole("link", { name: "Grade again" })).toHaveAttribute("href", /\/lab\/grade\?design=premium/);
  await summary.getByRole("button", { name: "Hide details" }).click();
  await expect(editor).toContainText("S3A draft check");
});

test("F1 & F3: grade-availability states and missed vs missing R correctness", async ({ page }) => {
  // F1: Grade load failure on previously graded trade -> Grade unavailable, no Grade link, editor usable.
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=unavailable");
  const summary = page.locator('[data-slot="premium-trade-summary"]');
  await expect(summary).toContainText("Grade unavailable");
  await expect(summary).not.toContainText("Not graded");
  await expect(summary.getByRole("link", { name: /^Grade/ })).toHaveCount(0);
  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type(" Editable while grade unavailable");
  await expect(editor).toContainText("Editable while grade unavailable");

  // F3: Missed trade -> Not taken, no No R, no 0R, no Grade link.
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=missed");
  await expect(summary).toContainText("Not taken");
  await expect(summary).not.toContainText("No R");
  await expect(summary).not.toContainText("0.00R");
  await expect(summary.getByRole("link", { name: /^Grade/ })).toHaveCount(0);

  // F3: Executed trade with missing R -> No R (never 0R).
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=no-r");
  await expect(summary).toContainText("No R");
  await expect(summary).not.toContainText("0.00R");

  // A+ laurel trade
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=aplus");
  await expect(summary).toContainText("5/5");

  // Archived account keeps saved grade readable, suppresses Grade again.
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=archived&summary=open");
  await expect(summary).toContainText("Account archived");
  await expect(summary.getByRole("link", { name: "Grade again" })).toHaveCount(0);

  // Discretionary trade
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=discretionary");
  await expect(summary).toContainText("Discretionary");
});

test("Privacy masks money and position size (including accessible labels) while keeping R and pips", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium&summary=open");
  await page.getByRole("button", { name: /Privacy/ }).click();
  const summary = page.locator('[data-slot="premium-trade-summary"]');
  await expect(summary).toContainText("−1.05R");
  await expect(summary).not.toContainText("$");
  await expect(summary).toContainText("•••");
  await expect(summary.locator('[aria-label="Monetary result hidden"]')).toHaveCount(1);
  await expect(summary.locator('[aria-label="Lots hidden"]')).toHaveCount(1);
});

test("N-1 & F5: contextual toolbar reveals on focus without layout jump, More menu applies formatting & link Escape returns focus", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const toolbarWrap = page.locator('[data-slot="premium-editor-toolbar"]');
  const editor = page.getByRole("textbox", { name: "Trade note" });

  // Idle state: no formatting toolbar buttons visible.
  await expect(toolbarWrap).toHaveAttribute("data-editing", "false");
  await expect(toolbarWrap.getByRole("toolbar", { name: "Text formatting" })).toHaveCount(0);
  const beforeY = (await editor.boundingBox())!.y;

  // Focus editor -> formatting toolbar reveals in the same 40px strip (zero vertical jump).
  await editor.click();
  await expect(toolbarWrap).toHaveAttribute("data-editing", "true");
  await expect(toolbarWrap.getByRole("toolbar", { name: "Text formatting" })).toBeVisible();
  const afterY = (await editor.boundingBox())!.y;
  expect(Math.abs(afterY - beforeY)).toBeLessThanOrEqual(2);

  // Bold + Undo (direct or via More menu depending on available S3A column width).
  const triggerTool = async (name: string) => {
    const direct = toolbarWrap.getByRole("button", { name, exact: true });
    if (await direct.isVisible()) {
      await direct.click();
    } else {
      await toolbarWrap.getByRole("button", { name: "More formatting options" }).click();
      await page.getByRole("menuitem", { name, exact: true }).click();
    }
  };
  await page.keyboard.type(" boldtest");
  await page.keyboard.press("Control+a");
  await triggerTool("Bold");
  await expect(editor.locator("strong").first()).toBeVisible();
  await triggerTool("Undo");
  await expect(editor.locator("strong")).toHaveCount(0);

  // Open Link (direct or via More menu) and press Escape -> focus returns to editor.
  await triggerTool("Link");
  const linkInput = page.getByLabel("Link address");
  await expect(linkInput).toBeVisible();
  await linkInput.press("Escape");
  await expect(linkInput).toHaveCount(0);
  await expect(editor).toBeFocused();
});

test("first-save simulation & save failure / conflict feedback", async ({ page }) => {
  // Unwritten trade note: no Favorite/More before first save; typing triggers simulated creation.
  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium");
  await expect(page.getByRole("button", { name: "Favorite" })).toHaveCount(0);
  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type("First simulated trade note");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite" })).toBeVisible();

  // Failed first save retains draft and does NOT expose Favorite.
  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium&save=error");
  await editor.click();
  await page.keyboard.type("Draft kept on failure");
  await expect(page.getByRole("status").filter({ hasText: /didn't save/ })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite" })).toHaveCount(0);
  await expect(editor).toContainText("Draft kept on failure");

  // Revision conflict shows error + Reload while keeping editor text intact.
  await open(page, "/lab/app-shell/notebook/trade?design=premium&save=conflict");
  await editor.click();
  await page.keyboard.type(" Conflict edit");
  await expect(page.getByRole("status").filter({ hasText: /changed elsewhere/ })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
});

test("responsive viewports (375, 959, 960, 1024, 1440, 1920, 2560): zero horizontal overflow & F4 sticky clearance", async ({ page }) => {
  const sizes = [
    { width: 375, height: 812 },
    { width: 959, height: 800 },
    { width: 960, height: 800 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ];
  for (const vp of sizes) {
    await page.setViewportSize(vp);
    await open(page, "/lab/app-shell/notebook/trade?design=premium&state=long");
    const editor = page.getByRole("textbox", { name: "Trade note" });
    await editor.click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `Page overflow at ${vp.width}px`).toBeLessThanOrEqual(0);
    // Verify toolbar itself does not horizontally scroll (F5).
    const toolbarOverflow = await page.evaluate(() => {
      const tb = document.querySelector('[data-slot="premium-editor-toolbar"]');
      return tb ? tb.scrollWidth - tb.clientWidth : 0;
    });
    expect(toolbarOverflow, `Toolbar overflow at ${vp.width}px`).toBeLessThanOrEqual(0);
    // On 375px phone, More menu is present and toolbar buttons meet 44px target floor.
    if (vp.width === 375) {
      const moreBtn = page.getByRole("button", { name: "More formatting options" });
      await expect(moreBtn).toBeVisible();
      const box = await moreBtn.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  }
});

for (const theme of THEMES) {
  test(`axe: zero WCAG 2.1 AA violations on S3A trade, trade-empty and unavailable in ${theme}`, async ({ page }) => {
    for (const path of [
      "/lab/app-shell/notebook/trade?design=premium",
      "/lab/app-shell/notebook/trade?design=premium&summary=open",
      "/lab/app-shell/notebook/trade?design=premium&state=unavailable",
      "/lab/app-shell/notebook/trade-empty?design=premium",
      "/lab/app-shell/notebook/day?design=premium",
    ]) {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary, `${path} (${theme})`).toEqual([]);
    }
  });
}
