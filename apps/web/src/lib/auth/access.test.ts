import { describe, expect, it } from "vitest";
import { decideAccess, isPublicPath, safeNextPath } from "./access";

describe("decideAccess — Google sign-in + allowlist (master-plan §1)", () => {
  it("signed out: protected paths go to sign-in", () => {
    expect(decideAccess({ pathname: "/", signedIn: false })).toEqual({ action: "redirect", to: "/sign-in" });
    expect(decideAccess({ pathname: "/trades", signedIn: false })).toEqual({ action: "redirect", to: "/sign-in" });
  });

  it("signed out: sign-in and auth routes stay open", () => {
    expect(decideAccess({ pathname: "/sign-in", signedIn: false })).toEqual({ action: "allow" });
    expect(decideAccess({ pathname: "/auth/callback", signedIn: false })).toEqual({ action: "allow" });
  });

  it("signed in and on the allowlist: allowed, and sent home from sign-in", () => {
    expect(decideAccess({ pathname: "/", signedIn: true, allowlisted: true })).toEqual({ action: "allow" });
    expect(decideAccess({ pathname: "/sign-in", signedIn: true, allowlisted: true })).toEqual({
      action: "redirect",
      to: "/",
    });
  });

  it("signed in but not on the allowlist: signed out and refused, on every path", () => {
    for (const pathname of ["/", "/trades", "/sign-in", "/auth/callback"]) {
      expect(decideAccess({ pathname, signedIn: true, allowlisted: false })).toEqual({
        action: "sign-out",
        to: "/sign-in?error=not-allowed",
      });
    }
  });

  it("signed in, allowlist not checked yet (proxy): allowed through to the server check", () => {
    expect(decideAccess({ pathname: "/", signedIn: true })).toEqual({ action: "allow" });
  });
});

describe("isPublicPath", () => {
  it("does not treat look-alike paths as public", () => {
    expect(isPublicPath("/sign-in")).toBe(true);
    expect(isPublicPath("/sign-in-admin")).toBe(false);
    expect(isPublicPath("/authx")).toBe(false);
    expect(isPublicPath("/auth/callback")).toBe(true);
  });
  it("lets scheduled jobs through without a session (they check CRON_SECRET), and nothing else under /api", () => {
    expect(isPublicPath("/api/cron/economic-events")).toBe(true);
    expect(isPublicPath("/api/cron")).toBe(false);
    expect(isPublicPath("/api/other")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths and drops everything else", () => {
    expect(safeNextPath("/trades")).toBe("/trades");
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    // Browsers drop a tab or line break inside an address (readiness plan 4.6).
    for (const gap of ["\t", "\n", "\r"]) expect(safeNextPath(`/${gap}/evil.example`)).toBe("/");
    expect(safeNextPath("/.//evil.example")).toBe("/");
    expect(safeNextPath("/x/..//evil.example")).toBe("/");
    expect(safeNextPath("/trades?view=day&from=2026-12-01#top")).toBe("/trades?view=day&from=2026-12-01#top");
  });
});
