import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const loadGradingData = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("./data", () => ({ loadGradingData: (...a: unknown[]) => loadGradingData(...a) }));
vi.mock("./preference", () => ({ initialHideResults: async () => true }));

const { openTradeForGrading } = await import("./open-actions");
const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u" });
  loadGradingData.mockReset().mockResolvedValue({ trades: { [ID]: { slug: ID } }, needPipValue: 0 });
});

describe("opening a live trade the queue didn't bring", () => {
  it("opens one of yours, with your results setting", async () => {
    expect(await openTradeForGrading(ID)).toMatchObject({ ok: true, hideResults: true });
    expect(loadGradingData).toHaveBeenCalledWith(ID);
  });

  it("reads nothing for a signed-out caller or a bad id", async () => {
    expect(await openTradeForGrading("nope")).toMatchObject({ ok: false, retry: false });
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(openTradeForGrading(ID)).rejects.toThrow("NEXT_REDIRECT");
    expect(loadGradingData).not.toHaveBeenCalled();
  });

  it("refuses a backtest trade, in a session or not", async () => {
    loadGradingData.mockResolvedValue({ trades: { [ID]: { slug: ID, backtest: true } }, needPipValue: 0 });
    expect(await openTradeForGrading(ID)).toMatchObject({ ok: false, message: expect.stringContaining("Backtesting") });
  });

  it("says why a trade isn't there, and offers a retry only for a failed read", async () => {
    loadGradingData.mockResolvedValue({ trades: {}, needPipValue: 0 });
    expect(await openTradeForGrading(ID)).toMatchObject({ ok: false, retry: false });
    loadGradingData.mockRejectedValue(new Error("down"));
    expect(await openTradeForGrading(ID)).toMatchObject({ ok: false, retry: true });
  });
});
