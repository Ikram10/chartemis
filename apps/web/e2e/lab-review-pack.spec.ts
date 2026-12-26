import { expect, test, type Page } from "./test";
import { settled } from "./settled";

/** The review pack (docs/phases/v2-ai.md, step 1): what Copy puts on the clipboard is what the screen shows. */
test.beforeEach(async ({ context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

async function copied(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Copy summary" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Copied/ })).toBeAttached();
  // Windows gives the clipboard's line ends back as CRLF.
  return (await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n");
}

test("a trade's pack holds the page's figures and its note", async ({ page }) => {
  await page.goto("/lab/app-shell/trade/16-nov");
  await settled(page);
  const text = await copied(page);
  expect(text).toContain("EUR/USD");
  const net = await page.getByRole("region", { name: "Net result" }).innerText();
  const r = /[+−]\d+\.\d\dR/.exec(net)![0];
  expect(text).toContain(`Net result: ${r}`);
  expect(text).toContain("## My note\n>");
});

test("privacy mode leaves money and notes out of the pack", async ({ page }) => {
  await page.goto("/lab/app-shell/trade/16-nov");
  await settled(page);
  expect(await copied(page)).toContain("$");
  await page.reload();
  await settled(page);
  await page.getByRole("button", { name: /Privacy/ }).first().click();
  const text = await copied(page);
  expect(text).toContain("Privacy mode is on");
  await expect(page.locator('[data-slot="tooltip-content"]')).toContainText("Privacy mode leaves out money");
  expect(text).not.toMatch(/\$|## My note/);
});

test("the weekly review's pack takes the review you just saved", async ({ page }) => {
  await page.goto("/lab/review/2026-11-09/new");
  await settled(page);
  expect(await copied(page)).toContain("Nothing saved yet");
  await page.getByLabel(/^Keep/).fill("Wait for the sweep");
  await page.getByRole("button", { name: "Save review" }).click();
  await expect(page.getByText("Review saved.")).toBeAttached();
  const text = await copied(page);
  expect(text).toContain("- Keep: Wait for the sweep");
  expect(text).toMatch(/## Trades \(\d+\)/);
});

test("a recap's pack holds its trades", async ({ page }) => {
  await page.goto("/lab/reports/recaps/monthly-2026-11-01");
  await settled(page);
  const text = await copied(page);
  expect(text).toMatch(/^# Monthly recap/);
  expect(text).toMatch(/### 1\. /);
});

test("a blocked clipboard says so and copies nothing", async ({ page }) => {
  await page.addInitScript(() => {
    const no = () => Promise.reject(new DOMException("no", "NotAllowedError"));
    Object.defineProperty(navigator, "clipboard", { value: { write: no, writeText: no }, configurable: true });
  });
  await page.goto("/lab/review/2026-11-09");
  await settled(page);
  const before = await page.getByRole("button", { name: "Copy summary" }).boundingBox();
  await page.getByRole("button", { name: "Copy summary" }).click();
  const button = page.getByRole("button", { name: "Copy summary" });
  const said = page.locator('[data-slot="tooltip-content"]');
  await expect(said).toContainText("Your browser blocked copying.");
  expect(await button.boundingBox()).toEqual(before);
  await expect(button).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(said).toHaveCount(0);
  // Tab goes on to the next control, not back to the top of the page.
  await button.press("Enter");
  await expect(said).toContainText("blocked");
  await page.keyboard.press("Tab");
  await expect(said).toHaveCount(0);
  await expect(page.locator("main :focus")).toHaveCount(1);
});

test("the button fits a phone without sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/lab/app-shell/trade/16-nov", "/lab/review/2026-11-09", "/lab/reports/recaps/monthly-2026-11-01"]) {
    await page.goto(path);
    await settled(page);
    // Reports folds its toolbar behind View on a phone.
    if (path.includes("/recaps/")) await page.getByRole("button", { name: /^View/ }).click();
    const box = await page.getByRole("button", { name: "Copy summary" }).boundingBox();
    expect(box!.height, path).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width, path).toBeLessThanOrEqual(375);
    await page.getByRole("button", { name: "Copy summary" }).click();
    const said = await page.locator('[data-slot="tooltip-content"]').boundingBox();
    expect(said!.x, path).toBeGreaterThanOrEqual(0);
    expect(said!.x + said!.width, path).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375);
  }
});
