import AxeBuilder from "@axe-core/playwright";
import { day, PAGES, trade } from "./access-pages";
import { expect, test } from "./fixtures";
import { smallTaps, stolenTaps } from "./tap";

/** Readiness plan 4.2: every signed-in page passes the WCAG check at three widths, and is easy to tap on a phone. */
for (const path of PAGES) {
  test(`${path.replace(trade, "<trade>").replace(day, "<day>")} passes the WCAG check`, async ({ signIn }) => {
    const page = await signIn("trader");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const found: string[] = [];
    for (const width of [1440, 720, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      for (const v of violations) found.push(`${width} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")} (${v.nodes.length})`);
    }
    expect(found).toEqual([]);
  });
}

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });
  // 24px is the WCAG 2.2 floor and holds everywhere. Most controls answer a 44px finger; the few that can't sit beside another control.
  for (const path of PAGES) {
    test(`${path.replace(trade, "<trade>").replace(day, "<day>")} has nothing too small to tap`, async ({ signIn }) => {
      const page = await signIn("trader");
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await smallTaps(page, 11)).toEqual([]);
      // A tap on a control's own drawing never answers for its neighbour, on a phone or a tablet.
      expect(await stolenTaps(page)).toEqual([]);
      await page.setViewportSize({ width: 1024, height: 850 });
      // The menu folds to its rail just after the resize, and the page widens with it: measure once it has stopped.
      let last = -1;
      await expect
        .poll(async () => {
          const width = await page.locator("main").first().evaluate((el) => el.getBoundingClientRect().width);
          const still = width === last;
          last = width;
          return still;
        }, { intervals: [150] })
        .toBe(true);
      expect(await stolenTaps(page)).toEqual([]);
    });
  }
});
