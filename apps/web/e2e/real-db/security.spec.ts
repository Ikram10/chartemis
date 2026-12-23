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

test("the refused page signs out an account that isn't allowed, and leaves one it can't check signed in", async ({ signIn, world, context }) => {
  const page = await signIn("outsider");
  const signedIn = async () => (await context.cookies()).some((c) => c.name.includes("auth-token") && c.value);
  const answer = async () => new URL((await page.request.get("/auth/refused", { maxRedirects: 0 })).headers().location!).pathname;
  const restore = world.failReads((r) => r.includes("allowlist"));
  expect(await answer()).toBe("/");
  expect(await signedIn()).toBe(true);
  restore();
  // Who it is can't be read: not a reason to sign anyone out either (Codex, #270).
  const working = world.failReads((r) => r.includes("/auth/v1/user"));
  expect(await answer()).toBe("/");
  expect(await signedIn()).toBe(true);
  working();
  world.takeErrors();
  await world.sql("delete from allowlist where email = $1", [USERS.outsider.email]);
  try {
    expect(await answer()).toBe("/sign-in");
    expect(await signedIn()).toBe(false);
  } finally {
    await world.sql("insert into allowlist (email) values ($1)", [USERS.outsider.email]);
  }
});
