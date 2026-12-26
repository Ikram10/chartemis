import { expect, test, USERS } from "./fixtures";

/**
 * A page that sets itself up on first use reads, writes the defaults, then reads again. The second
 * read must reach the database: Next answers a repeated GET in one render from the first, empty reply.
 */

test("a new user's first visit to the Notebook lists its folders", async ({ signIn, world }) => {
  const page = await signIn("newcomer");
  await page.goto("/notebook");
  await expect(page.getByRole("main").getByText("Daily", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect(world.takeErrors()).toEqual([]);
});

test("a new user's first account has types to choose from", async ({ signIn, world }) => {
  const page = await signIn("newcomer");
  await page.goto("/settings/accounts/add");
  await page.getByRole("button", { name: /^Prop challenge/ }).filter({ visible: true }).click();
  await page.getByRole("link", { name: "Continue" }).or(page.getByRole("button", { name: "Continue" })).filter({ visible: true }).click();
  await page.getByLabel("Account type").filter({ visible: true }).click();
  await expect(page.getByRole("option", { name: "Funded" })).toBeVisible();
  expect(world.takeErrors()).toEqual([]);
});

test("a new user's tag library starts with Mistakes and Setups", async ({ signIn, world }) => {
  const page = await signIn("newcomer");
  await page.goto("/settings/tags");
  await expect(page.getByRole("main").getByText("Mistakes").filter({ visible: true }).first()).toBeVisible();
  expect(world.takeErrors()).toEqual([]);
});

test("Progress adds its rules on the first visit, and shows them", async ({ signIn, world }) => {
  await world.sql("delete from progress_rules where user_id = $1", [USERS.trader.id]);
  const page = await signIn("trader");
  await page.goto("/progress");
  await expect(page.getByRole("main").getByText("Day closed").filter({ visible: true }).first()).toBeVisible();
  expect(world.takeErrors()).toEqual([]);
});
