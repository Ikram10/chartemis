import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { serverMoved } = await import("./bookmark-live");

const base = { bookmark: null, rev: 1, savedAt: "2026-12-16T04:00:00.000Z" };

describe("serverMoved (a refresh after a conflict brings the newer bookmark)", () => {
  it("takes a newer rev or save time from the server", () => {
    expect(serverMoved(base, { ...base, rev: 2 })).toBe(true);
    expect(serverMoved(base, { ...base, savedAt: "2026-12-16T04:05:00.000Z" })).toBe(true);
  });
  it("takes a read that failed, or recovered", () => {
    expect(serverMoved(base, { ...base, failed: true })).toBe(true);
    expect(serverMoved({ ...base, failed: true }, base)).toBe(true);
  });
  it("keeps local state when the server sent the same bookmark again", () => {
    expect(serverMoved(base, { ...base })).toBe(false);
    expect(serverMoved(base, { ...base, failed: false })).toBe(false);
  });
});
