import { expect, it } from "vitest";
import { fitWidth, shrinkScreenshot } from "./shrink";

it("keeps the shape and never enlarges", () => {
  expect(fitWidth({ width: 3840, height: 2160 }, 2560)).toEqual({ width: 2560, height: 1440 });
  expect(fitWidth({ width: 800, height: 600 }, 2560)).toEqual({ width: 800, height: 600 });
  expect(fitWidth({ width: 9000, height: 1 }, 1920)).toEqual({ width: 1920, height: 1 });
});

it("leaves a small screenshot exactly as it is", async () => {
  const file = new File([new Uint8Array(1000)], "chart.png", { type: "image/png" });
  expect(await shrinkScreenshot(file)).toBe(file);
});
