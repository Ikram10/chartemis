import { afterEach, expect, it, vi } from "vitest";
import { databaseState } from "./health";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("./env", () => ({ supabaseEnv: () => ({ url: "http://db.test", key: "k" }) }));
afterEach(() => vi.unstubAllGlobals());

it.each([
  [200, "awake"],
  [401, "awake"],
  [540, "asleep"],
  [503, "unreachable"],
])("reads %i as %s", async (status, state) => {
  vi.stubGlobal("fetch", async () => ({ status }));
  expect(await databaseState()).toBe(state);
});

it("calls no answer unreachable, not asleep", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("fetch failed");
  });
  expect(await databaseState()).toBe("unreachable");
});
