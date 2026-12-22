import { gzipSync } from "node:zlib";
import { expect, test, USERS } from "./fixtures";
import { tradeId } from "./seed";

/** What a page may download in compressed script (readiness plan 3.5). */
const LIMIT_KB = 700;

const PAGES = [
  "/", "/today", "/trades", "/trades/day", "/trades/week", `/trades/${tradeId(USERS.trader, 20)}`, "/grade", "/notebook",
  "/reports/performance", "/reports/day-time", "/reports/compare", "/reports/calendar", "/models", "/models/slq", "/progress", "/review",
  "/backtest", "/import", "/add-trade", "/settings/risk", "/settings/accounts",
];

test("no page downloads more than 700 KB of script, and none loads other pages before you point at a link", async ({ signIn }) => {
  test.setTimeout(150_000);
  const page = await signIn("trader");
  const sizes = new Map<string, number>();
  const heavy: string[] = [];
  const early: string[] = [];
  for (const path of PAGES) {
    const scripts = new Set<string>();
    const other = new Set<string>();
    const onRequest = (r: import("@playwright/test").Request) => {
      const url = new URL(r.url());
      if (url.pathname.endsWith(".js")) scripts.add(url.pathname);
      if (url.searchParams.has("_rsc")) other.add(url.pathname);
    };
    page.on("request", onRequest);
    // A pointer left over a link would load its page.
    await page.mouse.move(0, 0);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    page.off("request", onRequest);
    expect(scripts.size, `${path} loads its scripts`).toBeGreaterThan(5);
    for (const s of scripts) if (!sizes.has(s)) sizes.set(s, gzipSync(await (await page.request.get(s)).body()).length);
    const kb = Math.round([...scripts].reduce((sum, s) => sum + sizes.get(s)!, 0) / 1024);
    if (process.env.PAGE_WEIGHT) console.log(`WEIGHT ${path} ${kb}`);
    if (kb > LIMIT_KB) heavy.push(`${path}: ${kb} KB`);
    if (other.size) early.push(`${path}: ${[...other].join(", ")}`);
  }
  expect(heavy).toEqual([]);
  expect(early).toEqual([]);

  // Pointing at a link does load its page, so opening it stays quick.
  await page.goto("/today");
  await page.waitForLoadState("networkidle");
  const asked = page.waitForRequest((r) => new URL(r.url()).pathname === "/progress" && r.url().includes("_rsc"));
  await page.getByRole("link", { name: "Progress", exact: true }).first().hover();
  await asked;
});
