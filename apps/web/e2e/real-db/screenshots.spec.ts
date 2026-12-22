import { writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test, USERS } from "./fixtures";
import { tradeId } from "./seed";
import { ENDPOINT, tokenOf } from "./server";

/** Readiness plan 2.2: a 4K chart goes up small enough for the free plan, at its full size. */
const chart = (page: Page, noise: number) =>
  page.evaluate(async (noise) => {
    const c = document.createElement("canvas");
    c.width = 3840;
    c.height = 2160;
    const g = c.getContext("2d")!;
    g.fillStyle = "white";
    g.fillRect(0, 0, 3840, 2160);
    let y = 1000, seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let x = 20; x < 3500; x += 14) {
      const move = (next() - 0.5) * 120;
      g.fillStyle = move > 0 ? "teal" : "firebrick";
      g.fillRect(x + 4, y - 60 * next(), 2, 120);
      g.fillRect(x, Math.min(y, y + move), 10, Math.abs(move) + 2);
      y = Math.max(200, Math.min(1900, y + move));
    }
    g.fillStyle = "black";
    g.font = "22px sans-serif";
    for (let i = 0; i < 40; i++) g.fillText((1.09 - i * 0.00025).toFixed(5), 3600, 40 + i * 53);
    // A shaded background, as a photo or a gradient theme has: PNG stores it badly.
    const d = g.getImageData(0, 0, 3840, 2160);
    for (let i = 0; i < d.data.length; i += 4) { const n = (next() - 0.5) * noise; d.data[i] = d.data[i]! + n; d.data[i + 1] = d.data[i + 1]! + n; d.data[i + 2] = d.data[i + 2]! + n; }
    g.putImageData(d, 0, 0);
    const url = c.toDataURL("image/png");
    return url.slice(url.indexOf(",") + 1);
  }, noise);

test("a 4K chart uploads at under 1 MB and full width, and Settings counts it", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto(`/trades/${tradeId(USERS.trader, 12)}`);
  const png = Buffer.from(await chart(page, 6), "base64");
  expect(png.length).toBeGreaterThan(1_500_000);
  expect(png.length).toBeLessThan(10 * 1024 * 1024);
  await page.getByRole("tab", { name: /Attachments|Screenshots/ }).click();
  await page.locator("input[type=file]").first().setInputFiles({ name: "chart.png", mimeType: "image/png", buffer: png });
  await expect.poll(async () => (await world.sql("select 1 from attachments where trade_id = $1", [tradeId(USERS.trader, 12)])).length, { timeout: 20_000 }).toBe(1);
  const [row] = await world.sql<{ path: string; mime: string; size_bytes: number }>("select path, mime, size_bytes from attachments where trade_id = $1", [tradeId(USERS.trader, 12)]);
  expect(row!.mime).toBe("image/jpeg");
  expect(row!.size_bytes).toBeLessThan(1_000_000);
  const stored = Buffer.from(await (await fetch(`${ENDPOINT}/storage/v1/object/attachments/${row!.path}`, { headers: { Authorization: `Bearer ${tokenOf(USERS.trader)}` } })).arrayBuffer());
  expect(stored.length).toBe(row!.size_bytes);
  if (process.env.KEEP_SHOT) writeFileSync(process.env.KEEP_SHOT, stored);
  const width = await page.evaluate(async (b64) => (await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob())).width, stored.toString("base64"));
  expect(width).toBe(3840);
  await page.goto("/settings/backup");
  await expect(page.getByRole("main")).toContainText(/\d+ screenshots?, 0\.\d MB of 900 MB used/);
});
