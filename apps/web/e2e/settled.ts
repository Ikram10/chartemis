import { expect, type Page } from "@playwright/test";

/** Each theme's body text colour (`--ct-foreground`, tokens.json). */
const FOREGROUND: Record<string, string> = {
  midnight: "rgb(236, 230, 218)",
  marble: "rgb(23, 32, 74)",
};

/**
 * Wait until the page has loaded and its text is drawn in its theme's colours, before an axe scan.
 * On a starved CI runner axe once read the Midnight text colour on Marble cards (29 Nov 2026,
 * different pages each run), which a settled page never shows.
 */
export async function settled(page: Page): Promise<Page> {
  await page.waitForLoadState("load");
  await expect
    .poll(() =>
      page.evaluate((foreground) => {
        const theme = document.documentElement.getAttribute("data-theme") ?? "";
        return foreground[theme] === getComputedStyle(document.body).color;
      }, FOREGROUND),
    )
    .toBe(true);
  return page;
}
