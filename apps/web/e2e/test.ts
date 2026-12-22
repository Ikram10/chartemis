import { test as base, type Page } from "@playwright/test";

export * from "@playwright/test";

/**
 * Next streams a page: for a moment a part can be on it twice (the arriving copy is hidden) and its
 * buttons can be drawn before React listens to them. On a busy CI machine that moment is long enough
 * for a test to find two copies, or to type into a field React then resets (22 Dec 2026: a different
 * test each run). Waiting is best effort: a page that never gets there is left to the test to judge.
 */
async function ready(page: Page): Promise<void> {
  // No scripts ran (JavaScript off, or not one of the app's pages): nothing to wait for, and with
  // JavaScript off the frame wait below would never end.
  if (!(await page.evaluate(() => "__next_f" in window).catch(() => false))) return;
  await page
    .waitForFunction(
      () => {
        if (document.querySelector('div[hidden][id^="S:"]')) return false;
        return [...document.querySelectorAll("button, input, textarea, select")].every((el) => Object.keys(el).some((k) => k.startsWith("__reactFiber$")));
      },
      undefined,
      { timeout: 10_000 },
    )
    // Effects (a first focus, a restored draft) run just after.
    .then(() => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
    .catch(() => {});
}

/** Playwright's test, with every full page load waiting until the page is ready. Asking for `waitUntil` opts out. */
export const test = base.extend<object, { readyPages: void }>({
  readyPages: [
    async ({ browser }, provide) => {
      const page = await browser.newPage();
      const pages = Object.getPrototypeOf(page) as Pick<Page, "goto" | "reload">;
      const { goto, reload } = pages;
      pages.goto = async function (this: Page, url, options) {
        const response = await goto.call(this, url, options);
        if (!options?.waitUntil) await ready(this);
        return response;
      };
      pages.reload = async function (this: Page, options) {
        const response = await reload.call(this, options);
        if (!options?.waitUntil) await ready(this);
        return response;
      };
      await page.close();
      await provide();
      Object.assign(pages, { goto, reload });
    },
    { scope: "worker", auto: true },
  ],
});
