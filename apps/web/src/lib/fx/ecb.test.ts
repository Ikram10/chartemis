import { afterEach, describe, expect, it, vi } from "vitest";
import { ecbDaysFor, ecbFx } from "./ecb";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const recent = new Date("2026-12-10T12:00:00Z");
const older = new Date("2026-06-11T12:00:00Z");
const day = (date: string) => `<Cube time="${date}"><Cube currency="USD" rate="1.25"/></Cube>`;

afterEach(() => vi.unstubAllGlobals());

describe("ECB file coverage", () => {
  it("rejects a mixed import if the recent file succeeds but history is unavailable or truncated", async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(day("2026-12-09"))));
    vi.stubGlobal("fetch", fetch);
    fetch.mockResolvedValueOnce(new Response(day("2026-12-09"))).mockRejectedValueOnce(new Error("offline"));
    expect(await ecbDaysFor([recent, older])).toEqual([]);
    expect(await ecbDaysFor([recent, older])).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("uses full history for older trades and only the recent file for a covered date", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(day("2026-12-09")))
      .mockResolvedValueOnce(new Response(day("2026-06-10") + day("2026-12-09")))
      .mockResolvedValueOnce(new Response(day("2026-12-09")));
    vi.stubGlobal("fetch", fetch);
    expect(await ecbFx("USD", "EUR", older)).toMatchObject({ date: "2026-06-10", rate: 0.8 });
    expect(await ecbFx("USD", "EUR", recent)).toMatchObject({ date: "2026-12-09", rate: 0.8 });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
