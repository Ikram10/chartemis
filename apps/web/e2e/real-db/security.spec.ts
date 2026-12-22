import { expect, test, USERS } from "./fixtures";
import { tradeId } from "./seed";

/** Readiness plan 4.6: the app is on the public internet even with one user. */
test("every answer forbids framing, and the app never breaks its own fuller policy", async ({ signIn }) => {
  const page = await signIn("trader");
  const broken: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) broken.push(m.text());
  });
  for (const path of ["/", "/today", "/trades", `/trades/${tradeId(USERS.trader, 20)}`, "/notebook", "/reports/performance", "/import", "/settings/backup"]) {
    const headers = (await page.goto(path))!.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
    await page.waitForLoadState("networkidle");
  }
  expect(broken).toEqual([]);
});

test("a link to the refused page signs out only an account that isn't allowed", async ({ signIn }) => {
  const page = await signIn("trader");
  const answer = await page.request.get("/auth/refused", { maxRedirects: 0 });
  expect(new URL(answer.headers().location!).pathname).toBe("/");
  await page.goto("/trades");
  await expect(page).toHaveURL(/\/trades/);
});
