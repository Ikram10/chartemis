import AxeBuilder from "@axe-core/playwright";
import { day, PAGES, trade } from "./access-pages";
import { expect, test } from "./fixtures";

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
