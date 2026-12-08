import { describe, expect, it } from "vitest";
import { nextMarketDay, sessionNextDate } from "./market-day";

describe("market days", () => {
  it("skips the weekend", () => {
    expect(nextMarketDay("2026-03-06")).toBe("2026-03-09");
    expect(nextMarketDay("2026-03-07")).toBe("2026-03-09");
    expect(nextMarketDay("2026-03-02")).toBe("2026-03-03");
  });
  it("starts a session's next trade on the market day after its latest, else on its first date", () => {
    expect(sessionNextDate("2026-03-20", "2026-03-02")).toBe("2026-03-23");
    expect(sessionNextDate(null, "2026-03-02")).toBe("2026-03-02");
  });
});
