import { describe, expect, it } from "vitest";
import { decideAccess, isLabEnabled, isLabPath, isPublicPath } from "./access";

/** /lab is open on localhost and Vercel previews, and absent on production (Ikram, 16 Nov 2026). */
describe("design lab access", () => {
  it("is enabled locally and on previews, disabled on production", () => {
    expect(isLabEnabled(undefined)).toBe(true);
    expect(isLabEnabled("development")).toBe(true);
    expect(isLabEnabled("preview")).toBe(true);
    expect(isLabEnabled("production")).toBe(false);
  });

  it("recognises lab paths and nothing that merely looks like one", () => {
    expect(isLabPath("/lab")).toBe(true);
    expect(isLabPath("/lab/system")).toBe(true);
    expect(isLabPath("/labs")).toBe(false);
    expect(isLabPath("/laboratory/x")).toBe(false);
    expect(isLabPath("/trades/lab")).toBe(false);
  });

  it("is public without a session only where the lab is enabled", () => {
    expect(isPublicPath("/lab/system", true)).toBe(true);
    expect(isPublicPath("/lab/system", false)).toBe(false);
    expect(isPublicPath("/lab", false)).toBe(false);
  });

  it("does not open any other path", () => {
    for (const enabled of [true, false]) {
      expect(isPublicPath("/", enabled)).toBe(false);
      expect(isPublicPath("/trades", enabled)).toBe(false);
      expect(isPublicPath("/sign-in", enabled)).toBe(true);
    }
  });

  it("a signed-out visitor reaches the lab in this (non-production) environment", () => {
    expect(decideAccess({ pathname: "/lab/system", signedIn: false })).toEqual({ action: "allow" });
    expect(decideAccess({ pathname: "/trades", signedIn: false })).toEqual({ action: "redirect", to: "/sign-in" });
  });
});
